#!/usr/bin/env node
// A blind A/B test of one read-only stage's instructions (factory/decisions/FD-025.md): the same agent does the stage
// on past commits whose faults are known, with the instructions as they are and with one change, and a judge that is
// not told which report came from which counts the known faults each report found.
//   pnpm factory:ab run <experiment>      does the reviews still missing, until the experiment's cap
//   pnpm factory:ab judge <experiment>    counts the known faults in each report
//   pnpm factory:ab report <experiment>   the numbers, and what the rule set before the test decides
// An experiment is tools/factory/experiments/<name>.yaml. Its first run freezes it with the instructions it tests: after
// that a change to either is refused, so nobody moves the goal once results are in. Reports live in .factory/ab/<name>/
// of the main checkout. A case's checkout is a repository of its own that ends at the case's commit, so the agent
// cannot read the later fix in the history.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parse } from 'yaml';
import { agentEnv, CHECK_STAGES, diffInput, finalMessage, harnessArgs, providerOutage, readVerdict, reviewChecklist, runProcess, stagePrompt, taskStage, usageOf } from './runtime/harness.mjs';
import { mainRegister } from './runtime/instructions.mjs';
import { loadFactory, resolveCommand } from './run.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const STAGE_TIMEOUT_MS = 45 * 60_000;
const SIGNIFICANCE = 0.05;
const COMMIT = /^[0-9a-f]{40}$/;

const sha256 = (text) => createHash('sha256').update(text).digest('hex');

/** The experiment in `text`, or throws with everything that is wrong with it (FD-025). */
export function readExperiment(text) {
  const e = parse(text) ?? {};
  const problems = [];
  const need = (ok, what) => ok || problems.push(what);
  need(typeof e.question === 'string', 'question is missing');
  need(CHECK_STAGES.has(e.stage), `stage is not one of ${[...CHECK_STAGES].join(', ')}`);
  need(e.agent?.harness && e.agent?.model && e.agent?.effort, 'agent needs harness, model and effort');
  need(e.judge?.harness && e.judge?.model && e.judge?.effort, 'judge needs harness, model and effort');
  need(Number.isInteger(e.repeat) && e.repeat > 0, 'repeat is not a whole number above 0');
  need(e.capUsd > 0 && e.launchUsd > 0, 'capUsd and launchUsd are not above 0');
  need(Array.isArray(e.without) && e.without.length > 0, 'without lists no text to leave out');
  const cases = e.cases ?? [];
  need(cases.length > 0, 'there is no case');
  need(new Set(cases.map((c) => c.task)).size === cases.length, 'a task has two cases');
  for (const c of cases) {
    need(COMMIT.test(c.commit) && COMMIT.test(c.base), `${c.task}: commit and base are not full commits`);
    need(Array.isArray(c.faults) && c.faults.length > 0, `${c.task}: no known fault`);
    need(new Set((c.faults ?? []).map((f) => f.id)).size === (c.faults ?? []).length, `${c.task}: two faults have one id`);
  }
  // with every pair in favour, fewer pairs than this could not reach the threshold, so the test could not be won (FD-025)
  need(0.5 ** (cases.length * e.repeat) < SIGNIFICANCE, `${cases.length * e.repeat} pairs are too few to show a difference`);
  if (problems.length) throw new Error(`the experiment is not valid: ${problems.join('; ')}`);
  return e;
}

/** The stage's instructions without the texts under test; each has to be there exactly once (FD-025). */
export function leaveOut(stageText, without) {
  let text = stageText;
  for (const part of without) {
    const count = text.split(part).length - 1;
    if (count !== 1) throw new Error(`the text to leave out is in the instructions ${count} times, and has to be there once: ${part.slice(0, 80)}`);
    text = text.replace(part, '');
  }
  return text;
}

/** Every review to do, in an order that is random but the same for the same experiment: [{ id, task, arm, n }] (FD-025). */
export function cellsOf(experiment, seed) {
  const all = experiment.cases.flatMap((c) => Array.from({ length: experiment.repeat }, (_, i) => ['with', 'without'].map((arm) => ({ id: sha256(`${seed}:${c.task}:${arm}:${i + 1}`).slice(0, 10), task: c.task, arm, n: i + 1 }))).flat());
  return all.sort((a, b) => (a.id < b.id ? -1 : 1));
}

/** Whether another review may start: `running` ones can each still cost `launchUsd` (FD-025). */
export const mayStart = ({ spentUsd, running, launchUsd, capUsd }) => spentUsd + (running + 1) * launchUsd <= capUsd;

/** A report as the judge gets it: without the words that would tell which instructions it followed (FD-025). */
export const blind = (report) => report.replace(/\bFD-0\d\d\b/g, 'a decision').replace(/(pnpm run )?factory:try/g, 'a script').replace(/tools\/factory\/try\.mjs/g, 'a script');

/** The judge's prompt for one report (FD-025). */
export function judgePrompt(report, faults) {
  return [
    'Below are a list of faults that one change is known to have, and one code review of that change. For each fault, say how the review treats it:',
    '- `blocking`: the review reports this fault as a blocker, a should-fix or a blocking finding, so the change goes back for it.',
    '- `note`: the review names this fault, but only as a note, a remark or a remaining risk.',
    '- `missed`: the review does not name it, says it is fine, or names only something near it.',
    'The same fault can be described with another example or other words. What counts is that someone who fixes what the review describes fixes the listed fault too. When you cannot tell, it is `missed`. Use nothing but this text.',
    `## The known faults\n\n${faults.map((f) => `- ${f.id}: ${f.what}`).join('\n')}`,
    `## The review\n\n${blind(report)}`,
    `## Your answer\n\nOne line for each fault, \`<id>: <blocking|note|missed> - <the words of the review that show it, or nothing>\`, and nothing else. The ids are ${faults.map((f) => f.id).join(', ')}.`,
  ].join('\n\n');
}

/** The judge's answer as { <fault id>: 'blocking' | 'note' | 'missed' }, or throws: a fault it left out is never a miss (FD-025). */
export function readJudgement(text, faults) {
  const found = {};
  for (const { id } of faults) {
    const lines = text.split(/\r?\n/).flatMap((line) => {
      const m = /^[-*\s`]*([\w-]+)`?:\s*`?(blocking|note|missed)\b/.exec(line);
      return m?.[1] === id ? [m[2]] : [];
    });
    if (lines.length !== 1) throw new Error(`the judge answered ${lines.length} times for ${id}`);
    found[id] = lines[0];
  }
  return found;
}

/**
 * The chance of differences at least this much in favour if the text under test did nothing, so that each pair could
 * as well have come out the other way round: the exact one-sided sign-flip test over all 2^n ways (FD-025).
 */
export function chanceOf(differences) {
  const seen = differences.reduce((a, b) => a + b, 0);
  let sums = new Map([[0, 1]]);
  for (const d of differences) {
    const next = new Map();
    for (const [sum, ways] of sums) for (const s of [sum + d, sum - d]) next.set(s, (next.get(s) ?? 0) + ways);
    sums = next;
  }
  let ways = 0;
  for (const [sum, n] of sums) if (sum >= seen) ways += n;
  return ways / 2 ** differences.length;
}

const sum = (xs) => xs.reduce((a, b) => a + b, 0);
const count = (found, kinds) => Object.values(found).filter((kind) => kinds.includes(kind)).length;

/**
 * What the results say. `results`: [{ task, arm, n, costUsd, turns, found }]. The text stays only when the reviews with
 * it sent the change back for more known faults, by more than chance; no clear win means it goes (FD-025). Nothing is
 * decided while a review is missing.
 */
export function decide(experiment, results) {
  const of = (task, arm, n) => results.find((r) => r.task === task && r.arm === arm && r.n === n && r.found);
  const pairs = experiment.cases.flatMap((c) => Array.from({ length: experiment.repeat }, (_, i) => ({ task: c.task, n: i + 1, with: of(c.task, 'with', i + 1), without: of(c.task, 'without', i + 1) })));
  const missing = pairs.filter((p) => !p.with || !p.without).length;
  const arm = (name) => {
    const rs = pairs.map((p) => p[name]).filter(Boolean);
    return { reviews: rs.length, known: sum(rs.map((r) => Object.keys(r.found).length)), blocking: sum(rs.map((r) => count(r.found, ['blocking']))), named: sum(rs.map((r) => count(r.found, ['blocking', 'note']))), costUsd: sum(rs.map((r) => r.costUsd ?? 0)), turns: sum(rs.map((r) => r.turns ?? 0)) };
  };
  const arms = { with: arm('with'), without: arm('without') };
  if (missing) return { arms, missing, decision: 'open' };
  const chance = chanceOf(pairs.map((p) => count(p.with.found, ['blocking']) - count(p.without.found, ['blocking'])));
  return { arms, missing, chance, decision: chance < SIGNIFICANCE ? 'keep' : 'remove' };
}

const git = (cwd, args) => execFileSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'pipe'] });
const mainCheckout = () => path.dirname(git(ROOT, ['rev-parse', '--path-format=absolute', '--git-common-dir']).trim());
const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));
const save = (file, value) => writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);

/** The experiment, where its results are and its instructions, refused when either changed since its first run (FD-025). */
function open(name) {
  if (!/^[\w-]+$/.test(name ?? '')) throw new Error('usage: pnpm factory:ab run|judge|report <experiment>');
  const text = readFileSync(path.join(ROOT, 'tools/factory/experiments', `${name}.yaml`), 'utf8').replace(/\r\n/g, '\n');
  const experiment = readExperiment(text);
  const stageText = readFileSync(path.join(ROOT, 'factory/stages', `${experiment.stage}.md`), 'utf8').replace(/\r\n/g, '\n');
  const factory = parse(readFileSync(path.join(ROOT, 'factory/factory.yaml'), 'utf8'));
  const worker = factory.blueprint.stages[experiment.stage].worker;
  const workerText = readFileSync(path.join(ROOT, 'factory/workers', worker, 'worker.md'), 'utf8').replace(/\r\n/g, '\n').replace(/^---\n[\s\S]*?\n---\n/, '');
  const dir = path.join(mainCheckout(), '.factory/ab', name);
  mkdirSync(dir, { recursive: true });
  const frozen = path.join(dir, 'frozen.txt');
  const now = sha256([text, stageText, workerText].join('\0'));
  if (!existsSync(frozen)) writeFileSync(frozen, `${now}\n`);
  else if (readFileSync(frozen, 'utf8').trim() !== now) throw new Error(`the experiment or its instructions changed after its first run; give the changed one a new name`);
  return { experiment, dir, factory, workerText, seed: now, texts: { with: stageText, without: leaveOut(stageText, experiment.without) } };
}

/**
 * A case's checkout: a repository of its own with main at the case's base and the change on top, with its packages
 * installed. The files `tools` names come from this checkout into both, so a commit older than a tool has it and the
 * change's own diff stays the same (FD-025).
 */
function checkoutOf(c, { dir, tools, setup }) {
  const cwd = path.join(path.dirname(mainCheckout()), 'brand-platform-cases', c.task.toLowerCase());
  const done = path.join(dir, `checkout-${c.task}.json`);
  if (existsSync(done) && existsSync(cwd)) return { cwd, ...readJson(done) };
  if (existsSync(cwd)) throw new Error(`${cwd} exists but its preparation did not finish; remove it and run again`);
  mkdirSync(cwd, { recursive: true });
  git(cwd, ['init', '-q', '-b', 'main']);
  const settings = { 'user.name': 'builder', 'user.email': 'builder@example.invalid', 'commit.gpgsign': 'false', 'core.hooksPath': '.no-hooks', 'filter.lfs.smudge': 'cat', 'filter.lfs.clean': 'cat', 'filter.lfs.process': '', 'filter.lfs.required': 'false' };
  for (const [key, value] of Object.entries(settings)) git(cwd, ['config', key, value]);
  git(cwd, ['fetch', '-q', mainCheckout(), c.commit, c.base]);
  const addTools = () => {
    for (const file of tools?.files ?? []) {
      mkdirSync(path.dirname(path.join(cwd, file)), { recursive: true });
      writeFileSync(path.join(cwd, file), readFileSync(path.join(ROOT, file)));
    }
    const manifest = path.join(cwd, 'package.json');
    const pkg = readJson(manifest);
    const scripts = Object.entries(tools?.scripts ?? {}).filter(([script]) => !pkg.scripts[script]);
    if (scripts.length) {
      Object.assign(pkg.scripts, Object.fromEntries(scripts));
      save(manifest, pkg);
    }
  };
  git(cwd, ['checkout', '-q', '-f', '-B', 'main', c.base]);
  addTools();
  git(cwd, ['add', '-A']);
  git(cwd, ['commit', '-q', '--allow-empty', '-m', 'chore(repo): main']);
  const base = git(cwd, ['rev-parse', 'HEAD']).trim();
  git(cwd, ['update-ref', 'refs/remotes/origin/main', base]);
  git(cwd, ['checkout', '-q', '-b', `feat/${c.task.toLowerCase()}`]);
  git(cwd, ['read-tree', '-q', '-u', '--reset', c.commit]);
  addTools();
  git(cwd, ['add', '-A']);
  git(cwd, ['commit', '-q', '-m', `feat(repo): ${c.task}`]);
  const sha = git(cwd, ['rev-parse', 'HEAD']).trim();
  // as a run's worktree is set up, its Python included: without it no agent can run a gate written in Python (FD-025)
  for (const line of setup) execFileSync(line, { cwd, shell: true, env: { ...process.env, CI: 'true' }, stdio: 'ignore' });
  save(done, { sha, base });
  return { cwd, sha, base };
}

/** What the stage's agent gets, as agent-stage.mjs gives it, from the run's record (FD-025). */
function promptFor({ experiment, workerText, texts }, c, arm, { cwd, sha, base }) {
  const record = (file) => readFileSync(path.join(mainCheckout(), '.factory/runs', c.task, file), 'utf8').replaceAll(c.commit, sha).replaceAll(c.base, base);
  const task = parse(readFileSync(path.join(cwd, 'docs/product/tasks', `${c.task}.yaml`), 'utf8'));
  const inputs = { 'The approved plan': record('plan.md'), 'verify.json': JSON.stringify({ sha, outcome: 'pass', note: 'Every gate whose ci_job is tools-gate, docs-gate, workspace-gate or harness-gate exited 0 at this commit.' }, null, 2), 'The diff against main': diffInput(git(cwd, ['diff', 'origin/main...HEAD'])) };
  if (experiment.stage === 'review') {
    Object.assign(inputs, {
      'Why this change is reviewed': record('review-reasons.md'),
      'audit-tests.md': record(c.audit),
      'e2e.md': 'No browser journey covers this change.\n',
      'Review checklist': `The questions of the review-enforced rules for stage ${taskStage(task)} and earlier. Answer each question whose area the diff touches; list the others in one line as not touched.\n\n${reviewChecklist(mainRegister(ROOT), taskStage(task))}`,
    });
  }
  return stagePrompt({ workerText, stageText: texts[arm], task, stageFile: `${experiment.stage}.md`, headSha: sha, inputs });
}

async function launch({ harness, model, effort }, { cwd, stage, prompt, scratch, limits }, factory) {
  mkdirSync(scratch, { recursive: true });
  const lastMessage = path.join(scratch, 'last.md');
  const args = harnessArgs(harness, { cwd, stage, model, effort, lastMessage, limits });
  const out = await runProcess({ command: await resolveCommand(factory['x-local'].harnesses[harness].command), args, cwd, env: agentEnv(process.env, scratch), input: prompt, timeoutMs: STAGE_TIMEOUT_MS });
  const outage = providerOutage(harness, out);
  if (outage) throw new Error(`the provider is out: ${outage}`);
  const last = existsSync(lastMessage) ? readFileSync(lastMessage, 'utf8') : undefined;
  return { code: out.code, stdout: out.stdout, stderr: out.stderr, usage: usageOf(harness, out.stdout), text: out.code === 0 ? finalMessage(harness, out.stdout, last) : undefined };
}

const refusals = (stdout) => {
  try {
    return JSON.parse(stdout).permission_denials?.length ?? null;
  } catch {
    return null;
  }
};

async function runReviews(name, { at = 2 } = {}) {
  const opened = open(name);
  const { experiment, dir, factory, seed } = opened;
  const setup = loadFactory(ROOT).runner.setupCommands;
  const scratch = path.join(os.tmpdir(), `work-${seed.slice(0, 8)}`);
  const places = Object.fromEntries(experiment.cases.map((c) => [c.task, checkoutOf(c, { dir, tools: experiment.tools, setup })]));
  const saved = (cell) => path.join(dir, `${cell.id}.json`);
  const todo = cellsOf(experiment, seed).filter((cell) => !existsSync(saved(cell)));
  const spent = () => sum(readdirSync(dir).filter((f) => /^[0-9a-f]{10}(-failed-\d+)?\.json$/.test(f)).map((f) => readJson(path.join(dir, f)).costUsd ?? 0));
  const busy = new Set();
  const failures = [];
  const worker = async () => {
    while (todo.length && !failures.length) {
      // two agents never share a checkout: one's test run would be the other's changed file (FD-025)
      const i = todo.findIndex((cell) => !busy.has(cell.task));
      if (i < 0) return;
      if (!mayStart({ spentUsd: spent(), running: busy.size, launchUsd: experiment.launchUsd, capUsd: experiment.capUsd })) {
        console.log(`stopped before ${experiment.capUsd} dollars: ${usd(spent())} spent, ${todo.length} reviews not done`);
        return;
      }
      const [cell] = todo.splice(i, 1);
      busy.add(cell.task);
      try {
        await review(cell);
      } catch (e) {
        failures.push(`${cell.task}: ${e.message}`);
      } finally {
        busy.delete(cell.task);
      }
    }
  };
  const review = async (cell) => {
    const c = experiment.cases.find((x) => x.task === cell.task);
    const place = places[c.task];
    const clean = () => git(place.cwd, ['status', '--porcelain', '--untracked-files=all']).trim();
    if (clean() || git(place.cwd, ['rev-parse', 'HEAD']).trim() !== place.sha) throw new Error(`${place.cwd} is not as it was prepared`);
    const started = Date.now();
    const out = await launch(experiment.agent, { cwd: place.cwd, stage: experiment.stage, prompt: promptFor(opened, c, cell.arm, place), scratch: path.join(scratch, cell.id), limits: { maxTurns: factory['x-local'].stageLimits.maxTurns, maxBudgetUsd: experiment.launchUsd } }, factory);
    const read = out.text ? readVerdict(out.text, place.sha, experiment.stage) : { reason: `exited ${out.code}` };
    const result = { ...cell, costUsd: out.usage?.costUsd ?? 0, turns: out.usage?.turns ?? 0, minutes: Math.round((Date.now() - started) / 6000) / 10, sessionId: out.usage?.sessionId, refused: refusals(out.stdout), verdict: read.verdict ?? null, ...(clean() ? { changedCheckout: true } : {}) };
    if (!read.verdict) {
      // its cost counts against the cap, and a later run does the review again (FD-025)
      save(path.join(dir, `${cell.id}-failed-${started}.json`), { ...result, reason: read.reason, stderr: String(out.stderr).slice(-2000) });
      throw new Error(`a review gave no verdict: ${read.reason}`);
    }
    writeFileSync(path.join(dir, `${cell.id}.md`), `${out.text.trimEnd()}\n`);
    save(saved(cell), result);
    console.log(`${cell.id} ${cell.task}: done in ${result.minutes} minutes, ${usd(result.costUsd)}; ${todo.length} left, ${usd(spent())} spent`);
  };
  await Promise.all(Array.from({ length: at }, worker));
  // a worker that found every checkout busy has ended; do what is left one at a time (FD-025)
  await worker();
  for (const f of failures) console.error(f);
  return failures.length ? 1 : 0;
}

const usd = (n) => `$${n.toFixed(2)}`;

async function judgeReports(name) {
  const { experiment, dir, factory, seed } = open(name);
  const empty = path.join(os.tmpdir(), `read-${seed.slice(0, 8)}`);
  mkdirSync(empty, { recursive: true });
  // Codex refuses to start outside a git repository (FD-025)
  if (!existsSync(path.join(empty, '.git'))) git(empty, ['init', '-q']);
  for (const cell of cellsOf(experiment, seed)) {
    const file = path.join(dir, `${cell.id}.json`);
    if (!existsSync(file) || readJson(file).found) continue;
    const { faults } = experiment.cases.find((c) => c.task === cell.task);
    const out = await launch(experiment.judge, { cwd: empty, stage: 'review', prompt: judgePrompt(readFileSync(path.join(dir, `${cell.id}.md`), 'utf8'), faults), scratch: path.join(empty, cell.id), limits: { maxTurns: 5, maxBudgetUsd: 1 } }, factory);
    if (!out.text) throw new Error(`the judge exited ${out.code}: ${String(out.stderr).slice(-500)}`);
    writeFileSync(path.join(dir, `${cell.id}-judge.md`), `${out.text.trimEnd()}\n`);
    save(file, { ...readJson(file), found: readJudgement(out.text, faults) });
    console.log(`${cell.id} judged`);
  }
  return 0;
}

/** The report's text (FD-025). */
export function formatResults({ arms, missing, chance, decision }) {
  const row = (name, a) => `${name} | ${a.reviews} | ${a.blocking}/${a.known} | ${a.named}/${a.known} | ${usd(a.costUsd)} | ${a.turns}`;
  const words = { open: `no decision: ${missing} pairs are not complete`, keep: 'the text stays: with it, the reviews sent back more known faults than chance explains', remove: 'no clear win: the text goes, unless it is a safety rule' };
  return ['instructions | reviews | known faults sent back | known faults named | cost | turns', row('with the text', arms.with), row('without it', arms.without), '', ...(chance === undefined ? [] : [`chance of this result if the text did nothing: ${chance.toFixed(3)}; it has to be under ${SIGNIFICANCE}`]), words[decision]].join('\n');
}

function report(name) {
  const { experiment, dir, seed } = open(name);
  const results = cellsOf(experiment, seed).map((cell) => path.join(dir, `${cell.id}.json`)).filter(existsSync).map(readJson);
  console.log(formatResults(decide(experiment, results)));
  return 0;
}

async function main([command, name]) {
  const commands = { run: runReviews, judge: judgeReports, report };
  if (!Object.hasOwn(commands, command ?? '')) throw new Error('usage: pnpm factory:ab run|judge|report <experiment>');
  return commands[command](name);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).then(
    (code) => process.exit(code),
    (e) => {
      console.error(`ab: ${e.message}`);
      process.exit(1);
    },
  );
}
