#!/usr/bin/env node
// Which skill trigger cases a change must be evaluated on, and whether the committed record covers it (factory/DECISIONS.md FD-008, FD-011).
//   node tools/skill-evals.mjs --since REF    fail when the change needs a trigger eval that tests/skill-triggers/results.json lacks
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const RECORD = 'tests/skill-triggers/results.json';
export const CASES = 'tests/skill-triggers/cases.json';
export const REPEAT = 3;
/** Runs of a failing case on each side when it is compared with the base in the same session (FD-011). */
export const PAIRED = 10;
/** A failing case blocks only when the base does better by more than this chance of it being noise (FD-011). */
export const SIGNIFICANCE = 0.05;

const choose = (n, k) => {
  let c = 1;
  for (let i = 1; i <= k; i += 1) c = (c * (n - k + i)) / i;
  return c;
};

/**
 * The one-sided Fisher exact test: the chance that the base does at least this much better than the branch if both
 * had the same pass rate. Small means the change made the case worse (FD-011).
 */
export function worseByChance(branch, base) {
  const total = branch.runs + base.runs;
  const passed = branch.passes + base.passes;
  const all = choose(total, base.runs);
  let p = 0;
  for (let k = base.passes; k <= Math.min(passed, base.runs); k += 1) p += (choose(passed, k) * choose(total - passed, base.runs - k)) / all;
  return Math.min(1, p);
}
const SKILLS = '.claude/skills';

const sha = (text) => createHash('sha256').update(text.replace(/\r\n/g, '\n')).digest('hex');

/** The `description:` of a skill's front matter: the only text that decides which skill a prompt picks. */
export const descriptionOf = (text) => /^description:[ \t]*(.*)$/m.exec(text)?.[1].trim() ?? '';

/** One hash over every skill's name and description, since a changed description can take a case from another skill. */
export const descriptionsHash = (skills) =>
  sha([...skills].sort(([a], [b]) => (a < b ? -1 : 1)).map(([name, text]) => `${name}\t${descriptionOf(text)}`).join('\n'));

export const caseHash = (c) => sha(JSON.stringify({ prompt: c.prompt, expect: c.expect }));

/** A case passes when most of its repeated runs picked a skill it accepts. */
export const passes = (r) => Boolean(r) && r.passes * 2 > r.runs;

/** The `terminal_reason` of a run that ended by itself: an answer, or the turn cap while still looking (FD-011). */
const VERDICT_ENDS = new Set(['completed', 'max_turns']);

/**
 * What one `claude -p --output-format stream-json` event says about a trigger run: the skill it loaded, that it ended
 * without one, that it failed to run, or nothing yet (null). The CLI says how a run ended in `terminal_reason`
 * (`completed`, `max_turns`, `api_error`); the text of an answer is never read, so an answer that discusses rate
 * limits is still a verdict (FD-011). A CLI without `terminal_reason` falls back to `is_error`.
 */
export function judge(event) {
  if (event.type === 'assistant') {
    const call = (event.message?.content ?? []).find((b) => b.type === 'tool_use' && b.name === 'Skill');
    return call ? { invoked: String(call.input?.skill ?? '').replace(/^.*:/, ''), note: 'skill' } : null;
  }
  if (event.type !== 'result') return null;
  const ended = event.terminal_reason ? VERDICT_ENDS.has(event.terminal_reason) : !event.is_error || event.subtype === 'error_max_turns';
  return ended ? { invoked: 'none', note: 'result' } : { invoked: null, note: 'error' };
}

/** The model and CLI a run used, from its `system` `init` event, or null for any other event (FD-011). */
export const runner = (event) => (event.type === 'system' && event.subtype === 'init' ? { model: event.model ?? null, cli: event.claude_code_version ?? null } : null);

/** A case's runs as the record keeps them: only runs that ran count, and errors, timeouts and crashes are counted apart. */
export function tally(runs, expect) {
  const real = runs.filter((r) => r.note === 'skill' || r.note === 'result');
  return { runs: real.length, passes: real.filter((r) => expect.includes(r.invoked)).length, errors: runs.length - real.length, got: [...new Set(real.map((r) => r.invoked))] };
}

/** The files of one version of the repository: the working tree (ref null) or a commit. */
export function tree(root, ref) {
  if (!ref) {
    const read = (rel) => (existsSync(path.join(root, rel)) ? readFileSync(path.join(root, rel), 'utf8') : null);
    const dir = path.join(root, SKILLS);
    const names = existsSync(dir) ? readdirSync(dir).filter((n) => existsSync(path.join(dir, n, 'SKILL.md'))) : [];
    return { read, names };
  }
  const git = (...a) => execFileSync('git', a, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26 });
  const read = (rel) => {
    try {
      return git('show', `${ref}:${rel}`);
    } catch {
      return null;
    }
  };
  const names = git('ls-tree', '--name-only', '-r', ref, '--', SKILLS)
    .split('\n')
    .map((p) => /^\.claude\/skills\/([^/]+)\/SKILL\.md$/.exec(p)?.[1])
    .filter(Boolean);
  return { read, names };
}

const skillsOf = (t) => new Map(t.names.map((n) => [n, t.read(`${SKILLS}/${n}/SKILL.md`)]));
const casesOf = (t) => JSON.parse(t.read(CASES) ?? '{"cases":[]}').cases;
const recordOf = (t) => JSON.parse(t.read(RECORD) ?? 'null');

/** What the change from `before` to `after` must be evaluated on: every case when a description changed, else the changed cases. */
export function evalsNeeded(before, after) {
  const descriptions = descriptionsHash(skillsOf(after));
  const cases = casesOf(after);
  if (descriptionsHash(skillsOf(before)) !== descriptions) return { all: true, descriptions, cases };
  const old = new Map(casesOf(before).map((c) => [c.id, caseHash(c)]));
  return { all: false, descriptions, cases: cases.filter((c) => old.get(c.id) !== caseHash(c)) };
}

/** What the record lacks for the change; each line says how to fix it. */
export function checkEvals(before, after) {
  const need = evalsNeeded(before, after);
  if (!need.cases.length) return [];
  const record = recordOf(after);
  const run = `run node tools/run-skill-triggers.mjs --record --for-change <base>, commit ${RECORD}`;
  if (!record) return [`${RECORD} is missing; ${run} (FD-008)`];
  const problems = [];
  if (need.all && record.descriptions !== need.descriptions) problems.push(`a skill description changed, so every trigger case must run again; ${run} (FD-008)`);
  if (!record.runner?.model || !record.runner?.cli) problems.push(`${RECORD} does not say which model and CLI made it; ${run} (FD-011)`);
  const failedBefore = new Set(Object.entries(recordOf(before)?.cases ?? {}).filter(([, r]) => !passes(r)).map(([id]) => id));
  for (const c of need.cases) {
    const r = record.cases?.[c.id];
    if (!r || r.hash !== caseHash(c) || r.runs < REPEAT) problems.push(`${c.id}: no record of ${REPEAT} runs of this case as it is now; ${run} (FD-008)`);
    else if (passes(r)) continue;
    else if (!compared(r)) {
      if (!failedBefore.has(c.id)) problems.push(`${c.id}: fails on the branch, with no run on the base in the same session to compare; ${run} (FD-011)`);
    } else if (regressed(r))
      problems.push(`${c.id}: picked ${r.got.join(', ')} instead of ${c.expect.join(' or ')} in ${r.runs - r.passes} of ${r.runs} runs, where the base passed ${r.base.passes} of ${r.base.runs} in the same session (p = ${worseByChance(r, r.base).toFixed(3)}); reword the descriptions so the prompt reaches its skill, never edit the case to match (FD-008)`);
  }
  return problems;
}

/** A failing case with its paired runs: PAIRED more on the branch and PAIRED on the base, in the same session (FD-011). */
const compared = (r) => r.base?.runs >= PAIRED && r.runs >= REPEAT + PAIRED;

/** A failing case whose base did better in the same session by more than chance: the change made it worse (FD-011). */
const regressed = (r) => passes(r.base) && worseByChance(r, r.base) < SIGNIFICANCE;

/** A failing case the base did no better on: the model is unsure of the prompt either way, so not the change (FD-011). */
const failsOnBoth = (r) => Boolean(r) && !passes(r) && compared(r) && !regressed(r);

const runsOf = (runs, id, phase, onBase) => runs.filter((r) => r.id === id && r.phase === phase && r.onBase === onBase);

/** How many runs of a case an eval session has in a phase ('main' or 'paired') on one side (FD-011). */
export const countRuns = (runs, id, phase, onBase) => runsOf(runs, id, phase, onBase).length;

/**
 * What an eval session still lacks, from the runs that ran (FD-011): `short` cases have fewer than `repeat` main runs,
 * so they are neither passing nor failing yet; `failing` cases have all their main runs and fail; `unpaired` failing
 * cases lack PAIRED paired runs on the branch or on the base.
 */
export function evalProgress(chosen, runs, repeat = REPEAT) {
  const short = chosen.filter((c) => countRuns(runs, c.id, 'main', false) < repeat);
  const failing = chosen.filter((c) => !short.includes(c) && !passes(tally(runsOf(runs, c.id, 'main', false), c.expect)));
  const unpaired = failing.filter((c) => countRuns(runs, c.id, 'paired', false) < PAIRED || countRuns(runs, c.id, 'paired', true) < PAIRED);
  return { short, failing, unpaired };
}

/**
 * The record an eval session may write, or the problem that stops it (FD-011). `saved` is the committed record,
 * `chosen` the cases this session ran, `need` what the change needs (null without --for-change), `runs` every run that
 * ran with its `phase`, `onBase` and `runner`. The descriptions hash is stamped only when every case in scope ran
 * here, so an `--ids` rerun never passes for a full eval, and runs of two models or CLIs are never mixed.
 */
export function nextRecord({ saved = {}, cases, chosen, need, runs, descriptions, repeat = REPEAT }) {
  const { short, unpaired } = evalProgress(chosen, runs, repeat);
  if (short.length || unpaired.length) return { problem: `${short.length + unpaired.length} case(s) lack runs (${[...short, ...unpaired].map((c) => c.id).join(', ')})` };
  const used = [...new Set(runs.map((r) => JSON.stringify(r.runner ?? null)))];
  if (used.length !== 1 || used[0] === 'null') return { problem: `the runs came from ${used.length === 1 ? 'an unnamed model' : `more than one model or CLI (${used.join(' and ')})`}` };
  const runner = JSON.parse(used[0]);
  const scope = need ? need.cases : cases;
  const stamp = (!need || need.all) && scope.every((c) => chosen.some((x) => x.id === c.id));
  if (!stamp && saved.runner && JSON.stringify(saved.runner) !== used[0])
    return { problem: `the record was made by ${JSON.stringify(saved.runner)} and this session by ${used[0]}; run every case again, without --ids` };
  const entries = { ...(saved.cases ?? {}) };
  for (const c of chosen) {
    const branch = tally(runs.filter((r) => r.id === c.id && !r.onBase), c.expect);
    const onBase = runsOf(runs, c.id, 'paired', true);
    const base = onBase.length ? (({ runs, passes, got }) => ({ base: { runs, passes, got } }))(tally(onBase, c.expect)) : {};
    entries[c.id] = { hash: caseHash(c), runs: branch.runs, passes: branch.passes, got: branch.got, ...base };
  }
  const kept = stamp ? Object.fromEntries(cases.filter((c) => entries[c.id]).map((c) => [c.id, entries[c.id]])) : entries;
  return { record: { descriptions: stamp ? descriptions : saved.descriptions, runner, cases: kept }, stamped: stamp };
}

/** Cases a record shows failing on the branch without the base doing better: the model or CLI moved, not a change (FD-011). */
export const driftIn = (record) => Object.entries(record?.cases ?? {}).filter(([, r]) => failsOnBoth(r)).map(([id]) => id);

/** The needed cases of a change that fail on both sides, so they are not the change's fault (FD-011). */
export function drifted(before, after) {
  const record = recordOf(after);
  return evalsNeeded(before, after).cases.filter((c) => record?.cases?.[c.id]?.hash === caseHash(c) && failsOnBoth(record.cases[c.id])).map((c) => c.id);
}

function main(argv) {
  const at = argv.indexOf('--since');
  const ref = at === -1 ? null : argv[at + 1];
  if (!ref) {
    console.error('usage: node tools/skill-evals.mjs --since REF');
    return 2;
  }
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  let base;
  try {
    base = execFileSync('git', ['merge-base', ref, 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
  } catch {
    console.error(`--since ${ref}: no such commit; fetch it first (FD-008)`);
    return 2;
  }
  const before = tree(root, base);
  const after = tree(root, null);
  const problems = checkEvals(before, after);
  for (const p of problems) console.error(p);
  const drift = drifted(before, after);
  if (drift.length) console.log(`fail on the base too, so not this change (the weekly gardening run reviews them): ${drift.join(', ')}`);
  console.log(problems.length ? `skill evals: ${problems.length} problem(s)` : 'skill evals OK');
  return problems.length ? 1 : 0;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) process.exit(main(process.argv.slice(2)));
