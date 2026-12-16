#!/usr/bin/env node
// The software factory's local runtime (factory/DECISIONS.md, T0-095).
//   pnpm factory run <task>            walk the blueprint for one task; run it again to resume a waiting run
//   pnpm factory approve <task>        the founder approves the plan waiting at founder_plan
//   pnpm factory revise <task> <note>  the founder sends that plan back with what to change
//   pnpm factory pending               list every run that waits for the founder or stopped, with its cost and grades
//   pnpm factory doctor                check this machine can run the factory
// It refuses to start while an account that owns code in .github/CODEOWNERS is logged in to gh here: the founder's
// approval credential lives only in GitHub's factory-merge environment, never where an agent could read it.
import { spawn } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parse } from 'yaml';
import { compileBlueprint, runTask } from './runtime/engine.mjs';
import { agentEnv, CHECK_STAGES, chooseHarness, diffInput, finalMessage, harnessArgs, hasApp, READ_ONLY, readLabel, readPlan, readVerdict, reviewChecklist, reviewHarnesses, reviewProblems, runProcess, saveStageFile, scorerPrompt, stageLimits, stagePrompt, taskStage, usageOf } from './runtime/harness.mjs';
import { changedFiles, filesForFounder, founderMergeGate, founderPlanGate, handoff, merge, publish, verify } from './runtime/stages.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const REPO = 'Inactionisaslowdeath/brand-platform';
const STAGE_TIMEOUT_MS = 60 * 60 * 1000;

/** Runs a command and collects its output; never throws. */
export function run(command, args, { cwd, env, input } = {}) {
  return new Promise((resolve) => {
    const child = spawn(command, args, { cwd, env: env ?? process.env, windowsHide: true });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => (stdout += d));
    child.stderr.on('data', (d) => (stderr += d));
    child.on('error', (e) => resolve({ code: -1, stdout, stderr: e.message }));
    child.on('close', (code) => resolve({ code: code ?? -1, stdout, stderr }));
    child.stdin.end(input ?? '');
  });
}

const sys = {
  run,
  shell: (line, { cwd }) => (process.platform === 'win32' ? run('cmd.exe', ['/d', '/s', '/c', line], { cwd }) : run('sh', ['-c', line], { cwd })),
  sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
};

/** The logins that own code in CODEOWNERS. */
export function codeOwners(text) {
  return [...new Set([...text.matchAll(/(?:^|\s)@([\w-]+)(?=\s|$)/gm)].map((m) => m[1]))];
}

/**
 * The logins gh holds on this machine, from `gh auth status --json hosts`. The run refuses when one of them owns
 * code, because any program an agent starts could ask gh or the credential store for its token.
 */
export function credentialProblems(statusJson, founders, agentLogin) {
  const hosts = JSON.parse(statusJson || '{}').hosts?.['github.com'] ?? [];
  const logins = hosts.map((h) => h.login);
  const problems = logins.filter((l) => founders.includes(l)).map((l) => `gh is logged in here as ${l}, who owns code in .github/CODEOWNERS; run 'gh auth logout --hostname github.com --user ${l}' first (the founder approves on GitHub)`);
  if (!logins.includes(agentLogin)) problems.push(`gh is not logged in as the agent account ${agentLogin}`);
  return problems;
}

/**
 * The login Git Credential Manager (or any configured helper) would hand out for github.com, read with the user's
 * own git configuration. A code owner's stored HTTPS token can approve, so the run refuses while one is stored.
 */
export function gitCredentialProblems(fillOutput, founders, gcmAccounts = '') {
  // `fill` returns one login; with several stored, Git Credential Manager's account list names them all
  const users = new Set([/^username=(.*)$/m.exec(fillOutput ?? '')?.[1], ...String(gcmAccounts).split(/\r?\n/)].map((u) => u?.trim()).filter(Boolean));
  return [...users]
    .filter((user) => founders.includes(user))
    .map((user) => `git's credential helper holds a github.com login for ${user}, who owns code; remove it (git credential-manager github logout ${user}, or delete the Windows credential git:https://github.com)`);
}

const ENVIRONMENT = 'factory-merge';

/** Why the factory-merge environment does not keep branches from the founder's token, or nothing. */
export function environmentProblems(environment, policies) {
  const p = environment?.deployment_branch_policy;
  const ok = p && p.protected_branches === false && p.custom_branch_policies === true && policies.length === 1 && policies[0].name === 'main' && (policies[0].type ?? 'branch') === 'branch';
  return ok ? [] : [`the ${ENVIRONMENT} environment must exist and admit the branch main alone, before its FOUNDER_MERGE_TOKEN secret is added (Settings, Environments, ${ENVIRONMENT}, Deployment branches: Selected branches, main)`];
}

async function preflight(identity, founders) {
  const problems = credentialProblems((await run('gh', ['auth', 'status', '--json', 'hosts'])).stdout, founders, identity.login);
  const quiet = { ...process.env, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never' };
  const fill = await run('git', ['credential', 'fill'], { env: quiet, input: 'protocol=https\nhost=github.com\n\n' });
  const gcm = await run('git', ['credential-manager', 'github', 'list'], { env: quiet });
  problems.push(...gitCredentialProblems(fill.stdout, founders, gcm.code === 0 ? gcm.stdout : ''));
  if (problems.length) return { problems };
  const token = (await run('gh', ['auth', 'token', '--user', identity.login])).stdout.trim();
  const ghEnv = { ...process.env, GH_TOKEN: token };
  const env = await run('gh', ['api', `repos/${REPO}/environments/${ENVIRONMENT}`], { env: ghEnv });
  const environment = env.code === 0 ? JSON.parse(env.stdout) : null;
  const list = environment?.deployment_branch_policy?.custom_branch_policies ? await run('gh', ['api', `repos/${REPO}/environments/${ENVIRONMENT}/deployment-branch-policies`], { env: ghEnv }) : null;
  problems.push(...environmentProblems(environment, list?.code === 0 ? JSON.parse(list.stdout).branch_policies : []));
  return { problems, ghEnv };
}

/** The run record directory of a task, in the main checkout. */
const recordsFor = (factory, taskId) => path.join(ROOT, factory['x-local'].runRecords, taskId);

/** The real executable behind an npm .cmd shim on Windows: claude.exe, or node with codex.js. */
export function shimTarget(shimText, shimDir) {
  const m = /"%dp0%\\([^"]+\.(exe|js))"/i.exec(shimText);
  if (!m) return null;
  const target = path.join(shimDir, m[1]);
  return m[2].toLowerCase() === 'exe' ? [target] : [process.execPath, target];
}

async function resolveCommand(name) {
  if (process.platform !== 'win32') return [name];
  const found = (await run('where', [name])).stdout.split(/\r?\n/).filter(Boolean);
  const exe = found.find((f) => /\.exe$/i.test(f));
  if (exe) return [exe];
  const shim = found.find((f) => /\.cmd$/i.test(f));
  const target = shim && shimTarget(readFileSync(shim, 'utf8'), path.dirname(shim));
  if (!target) throw new Error(`cannot find an executable for '${name}'`);
  return target;
}

function frontMatter(text) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(text);
  return m ? { data: parse(m[1]) ?? {}, body: m[2] } : { data: {}, body: text };
}

/** factory.yaml, its workers and stage prompts, and the runner. */
export function loadFactory(root) {
  const dir = path.join(root, 'factory');
  const factory = parse(readFileSync(path.join(dir, 'factory.yaml'), 'utf8'));
  const workers = {};
  for (const name of readdirSync(path.join(dir, 'workers'))) {
    const { data, body } = frontMatter(readFileSync(path.join(dir, 'workers', name, 'worker.md'), 'utf8'));
    workers[name] = { ...data, harness: data.harness ?? factory.workerDefaults.harness, text: body };
  }
  const stageText = {};
  for (const [name, stage] of Object.entries(factory.blueprint.stages)) stageText[name] = readFileSync(path.join(dir, stage.prompt.file), 'utf8');
  const runner = parse(readFileSync(path.join(dir, 'runners', `${factory.workerDefaults.runner}.yaml`), 'utf8'));
  const scorers = {};
  for (const name of existsSync(path.join(dir, 'scorers')) ? readdirSync(path.join(dir, 'scorers')) : []) {
    const { data, body } = frontMatter(readFileSync(path.join(dir, 'scorers', name, 'scorer.md'), 'utf8'));
    scorers[name] = { ...data, text: body };
  }
  return { factory, workers, stageText, runner, scorers };
}

function loadTask(root, id) {
  const task = parse(readFileSync(path.join(root, 'docs/product/tasks.yaml'), 'utf8')).tasks.find((t) => t.id === id);
  if (!task) throw new Error(`no task ${id} in docs/product/tasks.yaml`);
  return task;
}

const slug = (title) => title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40).replace(/-$/, '');
const sha256 = (text) => createHash('sha256').update(text).digest('hex');
const readIf = (file) => (existsSync(file) ? readFileSync(file, 'utf8') : undefined);

async function resolvePython(cwd) {
  for (const candidate of [path.join(cwd, '.venv/Scripts/python.exe'), path.join(cwd, '.venv/bin/python')]) if (existsSync(candidate)) return candidate;
  for (const name of ['python3', 'python']) if ((await run(name, ['-I', '-c', 'import yaml'])).code === 0) return name;
  throw new Error('no Python with PyYAML: run `uv venv && uv pip install -r tools/requirements.txt` (README.md)');
}

/** The sensitive modules a change touches (tools/check_pr_scope.py's area()). */
async function sensitiveModules(python, cwd, files) {
  const code = "import sys;sys.path.insert(0,'tools');import check_pr_scope as c;print('\\n'.join(sorted({c.area(p) for p in sys.argv[1:]}-{None})))";
  const out = await run(python, ['-I', '-c', code, ...files], { cwd });
  return out.stdout.split(/\r?\n/).filter(Boolean);
}

async function prepareWorktree(root, runner, task) {
  const dir = path.resolve(root, runner['x-local'].worktreeRoot, task.id.toLowerCase());
  const branch = `feat/${task.id.toLowerCase()}-${slug(task.title)}`;
  if (!existsSync(dir)) {
    await run('git', ['fetch', 'origin', 'main'], { cwd: root });
    const add = await run('git', ['worktree', 'add', '-b', branch, dir, 'origin/main'], { cwd: root });
    if (add.code !== 0) throw new Error(`git worktree add failed: ${add.stderr}`);
    for (const line of runner.setupCommands ?? []) {
      const out = await sys.shell(line, { cwd: dir });
      if (out.code !== 0) throw new Error(`setup '${line}' failed: ${out.stderr.slice(-500)}`);
    }
  }
  return { dir, branch };
}

export function prBody({ task, plan, verified, builder, reviewer, crossReviewer }) {
  return [
    '## What and why',
    plan?.summary ?? task.title,
    '',
    '## Verification',
    `The factory's verify stage ran ${verified ?? 0} local gates on the head commit; every one exited 0.`,
    '',
    `Built-by: ${builder}`,
    `Reviewed-by: ${reviewer}`,
    `Cross-reviewed-by: ${crossReviewer}`,
    '',
    `Task: ${task.id}`,
    '',
    '🤖 Generated with [Claude Code](https://claude.com/claude-code)',
    '',
  ].join('\n');
}

/** One line of a run's progress log: what a step decided, why, on which commit and at what cost. */
export function progressLine(entry) {
  const reason = String(entry.reason ?? entry.verdict ?? '').split(/\r?\n/)[0].slice(0, 200);
  const cost = entry.usage?.costUsd != null ? ` $${entry.usage.costUsd.toFixed(2)}` : '';
  return `- ${entry.at} step ${entry.step} ${entry.stage}: ${entry.outcome}${reason ? ` (${reason})` : ''}${entry.sha ? ` at ${String(entry.sha).slice(0, 12)}` : ''}${cost}\n`;
}

/** Why a judging stage left the worktree other than it found it, or null when it did not. */
export function worktreeChange({ before, after, status }) {
  if (after !== before) return `the head moved from ${before} to ${after} during a stage that may not commit`;
  if (status.trim()) return `the stage changed files in the worktree:\n${status.trim()}`;
  return null;
}

async function commandRun(taskId) {
  const { factory, workers, stageText, runner, scorers } = loadFactory(ROOT);
  const identity = runner['x-local'].gitIdentity;
  const founders = codeOwners(readFileSync(path.join(ROOT, '.github/CODEOWNERS'), 'utf8'));
  const { problems, ghEnv } = await preflight(identity, founders);
  problems.push(...(await harnessProblems(factory, workers)));
  if (problems.length) throw new Error(problems.join('\n'));

  const task = loadTask(ROOT, taskId);
  const { dir: cwd, branch } = await prepareWorktree(ROOT, runner, task);
  const python = await resolvePython(cwd);
  // in the main checkout, outside the worktree the agents work in
  const recordDir = recordsFor(factory, task.id);
  mkdirSync(recordDir, { recursive: true });
  const stateFile = path.join(recordDir, 'run.json');
  const state = existsSync(stateFile) ? JSON.parse(readFileSync(stateFile, 'utf8')) : { runId: randomUUID(), task: task.id, branch, steps: [] };
  const harnesses = factory['x-local'].harnesses;
  const builderType = workers.implementer.harness.type;
  const commands = {};
  const verdicts = {};
  const head = async () => (await run('git', ['rev-parse', 'HEAD'], { cwd })).stdout.trim();
  const scratch = path.join(os.tmpdir(), `factory-${state.runId}`);
  const progressFile = path.join(recordDir, 'progress.md');
  const register = parse(readFileSync(path.join(cwd, 'docs/process/rule-register.yaml'), 'utf8'));
  const diff = async () => (await run('git', ['diff', 'origin/main...HEAD'], { cwd })).stdout;

  /** Runs one headless agent and returns its exit, final message and cost. */
  const launch = async ({ type, stage, model, prompt, identityFor }) => {
    commands[type] ??= await resolveCommand(harnesses[type].command);
    const lastMessage = path.join(scratch, `${stage}-last.md`);
    mkdirSync(scratch, { recursive: true });
    const args = harnessArgs(type, { cwd, stage, model, lastMessage, limits: stageLimits(factory['x-local'], stage) });
    const env = agentEnv(process.env, path.join(scratch, stage), identityFor);
    const out = await runProcess({ command: commands[type], args, cwd, env, input: prompt, timeoutMs: STAGE_TIMEOUT_MS });
    return { out, lastMessage, usage: usageOf(type, out.stdout) };
  };

  /**
   * Grades a stage or the whole run with a scorer, on a provider other than the one graded when one is configured
   * (a model grading its own family's work is too lenient). Advisory: a grade never changes an outcome; it is the
   * factory's eval record, read by `pnpm factory pending` and when prompts, models or gates change.
   */
  const grade = async (scorerName, gradedHarness, material) => {
    const scorer = scorers[scorerName];
    if (!scorer) return;
    const gradedProvider = harnesses[gradedHarness]?.provider;
    const type = Object.entries(harnesses).find(([t, h]) => h.provider !== gradedProvider && t !== 'antigravity')?.[0] ?? builderType;
    const entry = { scorer: scorerName, harness: type, at: new Date().toISOString() };
    try {
      const { out, lastMessage, usage } = await launch({ type, stage: 'score', prompt: scorerPrompt({ scorer, material }) });
      entry.usage = usage;
      if (out.code !== 0) entry.error = `${type} exited ${out.code}`;
      else Object.assign(entry, readLabel(finalMessage(type, out.stdout, readIf(lastMessage)), scorer));
    } catch (e) {
      entry.error = e.message;
    }
    const file = path.join(recordDir, 'scores.json');
    writeFileSync(file, `${JSON.stringify([...(JSON.parse(readIf(file) ?? '[]')), entry], null, 2)}\n`);
  };

  const agent = async (stage, workerName, ctx) => {
    // after GitHub merged main into the branch there is nothing to implement; the new head goes through verify
    if (stage === 'implement' && ctx.lastFailure?.kind === 'behind') return { outcome: 'pass', reason: 'the branch was updated from main' };
    const worker = workers[workerName];
    const sha = await head();
    const changed = await changedFiles(sys, cwd);
    const sensitive = stage === 'review' ? await sensitiveModules(python, cwd, changed) : [];
    const reviewRun = stage === 'cross-review' ? (ctx.history.findLast((h) => h.stage === 'review') ?? last('review')) : undefined;
    const reviewProvider = reviewRun?.harness ? harnesses[reviewRun.harness]?.provider : undefined;
    // whether an app exists is a fact the runtime reads, not an agent's verdict (factory/stages/e2e.md)
    if (stage === 'e2e' && !hasApp(cwd)) {
      saveStageFile(recordDir, 'e2e.md', `No runnable app exists under apps/ (no apps/<name>/package.json); the runtime recorded this without an agent.\n\nVERDICT: NO-APP ${sha}`);
      verdicts.e2e = 'NO-APP';
      return { outcome: 'pass', verdict: 'NO-APP', reason: 'no app under apps/' };
    }
    const type = chooseHarness({ stage, worker, builderProvider: harnesses[builderType].provider, sensitive, harnesses, reviewProvider });
    const inputs = {};
    if (stage !== 'plan') inputs['The approved plan'] = readIf(path.join(recordDir, 'plan.md')) ?? '';
    if (ctx.lastFailure && ['plan', 'implement'].includes(stage)) inputs['Why the run came back'] = `${ctx.lastFailure.stage}: ${ctx.lastFailure.reason ?? ''}\n\n${ctx.lastFailure.log ?? ''}`;
    // the builder and the planner see what earlier attempts did; the judges do not, so they stay independent
    if (['plan', 'implement'].includes(stage) && existsSync(progressFile)) inputs['The run so far'] = readIf(progressFile);
    if (CHECK_STAGES.has(stage)) {
      inputs['verify.json'] = readIf(path.join(recordDir, 'verify.json')) ?? '';
      inputs['The diff against main'] = diffInput(await diff());
    }
    if (stage === 'review' || stage === 'cross-review') {
      inputs['audit-tests.md'] = readIf(path.join(recordDir, 'audit-tests.md')) ?? '';
      inputs['Review checklist'] = `The questions of the review-enforced rules for stage ${taskStage(task)} and earlier (docs/process/rule-register.yaml; gates already proved the rest). Answer each question whose area the diff touches; list the others in one line as not touched.\n\n${reviewChecklist(register, taskStage(task))}`;
    }
    const prompt = stagePrompt({ workerText: worker.text, stageText: stageText[stage], task, stageFile: `${stage}.md`, headSha: stage === 'plan' ? undefined : sha, inputs });
    const { out, lastMessage, usage } = await launch({ type, stage, model: type === worker.harness.type ? worker.harness.model : undefined, prompt, identityFor: READ_ONLY.has(stage) ? undefined : identity });
    writeFileSync(path.join(recordDir, `${stage}.log`), `exit ${out.code}\n${out.stderr}`);
    if (out.code !== 0) return { outcome: stage === 'plan' ? 'revise' : 'fail', reason: `${type} exited ${out.code}`, log: out.stderr.slice(-4000), harness: type, usage };
    let text;
    try {
      text = finalMessage(type, out.stdout, readIf(lastMessage));
    } catch (e) {
      return { outcome: stage === 'plan' ? 'revise' : 'fail', reason: e.message, harness: type, usage };
    }
    saveStageFile(recordDir, `${stage}.md`, text);
    if (stage === 'plan') {
      const { plan, problems } = readPlan(text, task.id);
      if (problems) return { outcome: 'revise', reason: `the plan does not pass: ${problems.join('; ')}`, harness: type, usage };
      ctx.plan = plan;
      await grade('plan-quality', type, { 'The plan': text, 'The task': JSON.stringify(task, null, 2) });
      return { outcome: 'pass', harness: type, usage };
    }
    if (stage === 'implement') {
      const after = await head();
      const dirty = (await run('git', ['status', '--porcelain'], { cwd })).stdout.trim();
      // a first attempt or a return that commits nothing changed nothing; running every check again is not progress
      if (after === sha) return { outcome: 'fail', reason: ctx.history.some((h) => h.stage === 'implement') ? 'implement made no new commit on a return' : 'implement made no commit', harness: type, usage };
      if (dirty) return { outcome: 'fail', reason: `uncommitted changes remain:\n${dirty}`, harness: type, usage };
      return { outcome: 'pass', sha: after, harness: type, usage };
    }
    // a judge may run tests and read history, never change what it judges; if it did, its verdict does not count
    const touched = worktreeChange({ before: sha, after: await head(), status: (await run('git', ['status', '--porcelain'], { cwd })).stdout });
    if (touched) return { outcome: 'error', reason: `${stage}: ${touched}`, harness: type, usage };
    const v = readVerdict(text, sha, stage);
    if (v.verdict) verdicts[stage] = v.verdict;
    if (stage === 'review') await grade('review-quality', type, { 'The review': text, 'The diff against main': diffInput(await diff()) });
    // a failed judgement's findings are what the implementer must fix
    return { ...v, ...(v.outcome === 'fail' ? { log: text.slice(-8000) } : {}), harness: type, usage };
  };

  const last = (stage) => [...(state.steps ?? [])].reverse().find((s) => s.stage === stage);
  const ports = {
    agent,
    deterministic: {
      verify: () => verify(sys, { cwd, recordDir, python }),
      publish: async (ctx) => {
        const plan = ctx.plan ?? readPlan(readIf(path.join(recordDir, 'plan.md')) ?? '', task.id).plan;
        // the providers the review and the cross-review will run on, for this change's sensitive modules
        const sensitive = await sensitiveModules(python, cwd, await changedFiles(sys, cwd));
        const builderProvider = harnesses[builderType].provider;
        const chosen = reviewHarnesses({ worker: workers.reviewer, builderProvider, harnesses, sensitive });
        const verified = (ctx.history.findLast((h) => h.stage === 'verify') ?? last('verify'))?.gates;
        const body = prBody({ task, plan, verified, builder: builderProvider, reviewer: harnesses[chosen.review].provider, crossReviewer: harnesses[chosen.crossReview].provider });
        return publish(sys, { cwd, recordDir, branch, title: plan?.title ?? `feat(repo): ${task.title.toLowerCase()}`, body, ghEnv, repo: REPO });
      },
      merge: async (ctx) => {
        const pub = ctx.history.findLast((h) => h.stage === 'publish') ?? last('publish');
        for (const s of ['audit-tests', 'review', 'cross-review', 'e2e']) verdicts[s] ??= (ctx.history.findLast((h) => h.stage === s) ?? last(s))?.verdict;
        return merge(sys, { cwd, recordDir, repo: REPO, ghEnv, pr: pub.pr, sha: pub.sha, branch, verdicts, runId: state.runId, founderApproved: ctx.founderApproved });
      },
      handoff: async (ctx) => handoff(sys, { cwd, recordDir, python, mergeCommit: (ctx.history.findLast((h) => h.stage === 'merge') ?? last('merge'))?.mergeCommit, taskId: task.id }),
    },
    gate: async (stage, gate, ctx) => {
      if (gate.name === 'founder_merge') {
        const pub = ctx.history.findLast((h) => h.stage === 'publish') ?? last('publish');
        return founderMergeGate(sys, { cwd, repo: REPO, ghEnv, taskId: task.id, pr: pub.pr, founders });
      }
      const planText = readIf(path.join(recordDir, 'plan.md')) ?? '';
      const { plan } = readPlan(planText, task.id);
      if (!plan) return { opened: false };
      const needFounder = await filesForFounder(sys, cwd, task.id, plan.files);
      return founderPlanGate({ plan, planHash: sha256(planText), needFounder, answerFile: path.join(recordDir, 'founder-plan.json') });
    },
    record: async (entry) => {
      const at = new Date().toISOString();
      state.steps = [...(state.steps ?? []), { ...entry, at }];
      appendFileSync(progressFile, progressLine({ ...entry, at }));
      if (entry.resume) state.resume = entry.resume;
      else if (entry.step === 'final' || entry.stage === 'end') delete state.resume;
      writeFileSync(stateFile, `${JSON.stringify(state, null, 2)}\n`);
    },
  };

  const result = await runTask({ blueprint: compileBlueprint(factory), task, ports, resume: state.resume });
  if (result.status !== 'waiting') await grade('task-outcome', builderType, { 'The run record': JSON.stringify(state, null, 2), 'handoff.md': readIf(path.join(recordDir, 'handoff.md')) ?? '(none)' });
  console.log(`${task.id}: ${result.status} at ${result.stage}${result.reason ? ` (${result.reason})` : ''}; run record ${recordDir}`);
  return result.status === 'stopped' ? 1 : 0;
}

// Claude Code ignores the PreSkillShellCommand hook before this version, so the agent guard would not see the
// commands a skill runs as it loads (.claude/settings.json).
export const MIN_CLAUDE_CODE = '2.1.332';

/** Why `claude --version` output is too old for the agent guard's skill hook, or null when it is new enough. */
export function claudeVersionProblem(versionOutput, min = MIN_CLAUDE_CODE) {
  const m = /(\d+)\.(\d+)\.(\d+)/.exec(versionOutput ?? '');
  if (!m) return `claude-code: cannot read its version from '${String(versionOutput ?? '').trim().slice(0, 60)}'; the agent guard's skill hook needs ${min} or later`;
  const have = m.slice(1).map(Number);
  const need = min.split('.').map(Number);
  for (let i = 0; i < 3; i++) {
    if (have[i] > need[i]) return null;
    if (have[i] < need[i]) return `claude-code: version ${m[0]} ignores the agent guard's skill hook; update Claude Code to ${min} or later`;
  }
  return null;
}

/** What stops this machine from running both reviews: no second provider, or a harness program that is missing. */
async function harnessProblems(factory, workers) {
  const harnesses = factory['x-local'].harnesses;
  const builderProvider = harnesses[workers.implementer.harness.type].provider;
  const problems = reviewProblems({ worker: workers.reviewer, builderProvider, harnesses });
  for (const [type, h] of Object.entries(harnesses)) {
    if (type === 'antigravity') continue;
    try {
      const command = await resolveCommand(h.command);
      if (type === 'claude-code') {
        const version = await run(command[0], [...command.slice(1), '--version']);
        const problem = claudeVersionProblem(version.stdout);
        if (problem) problems.push(problem);
      }
    } catch (e) {
      problems.push(`${type}: ${e.message}`);
    }
  }
  return problems;
}

function commandAnswer(taskId, answer, note) {
  const { factory } = loadFactory(ROOT);
  const dir = recordsFor(factory, taskId);
  const planText = readIf(path.join(dir, 'plan.md'));
  if (!planText) throw new Error(`no plan is waiting for ${taskId}`);
  writeFileSync(path.join(dir, 'founder-plan.json'), `${JSON.stringify({ answer, note, planHash: sha256(planText), at: new Date().toISOString() }, null, 2)}\n`);
  console.log(`${taskId}: plan ${answer}; run 'pnpm factory run ${taskId}' to continue`);
  return 0;
}

async function commandDoctor() {
  const { factory, workers, runner } = loadFactory(ROOT);
  const founders = codeOwners(readFileSync(path.join(ROOT, '.github/CODEOWNERS'), 'utf8'));
  const { problems } = await preflight(runner['x-local'].gitIdentity, founders);
  problems.push(...(await harnessProblems(factory, workers)));
  try {
    const python = await resolvePython(ROOT);
    const problem = pythonVersionProblem((await run(python, ['--version'])).stdout, readIf(path.join(ROOT, '.python-version')));
    if (problem) problems.push(problem);
  } catch (e) {
    problems.push(e.message);
  }
  // an SSH key can push as its owner but cannot approve or merge: reported, not refused
  const ssh = await run('ssh', ['-T', '-o', 'BatchMode=yes', '-o', 'ConnectTimeout=10', 'git@github.com']);
  const sshLogin = /Hi ([\w-]+)!/.exec(`${ssh.stdout}${ssh.stderr}`)?.[1];
  if (sshLogin && founders.includes(sshLogin)) console.log(`note: an SSH key here authenticates as ${sshLogin}; an agent program could push branches as that account, though not approve or merge`);
  console.log(problems.length ? problems.join('\n') : 'factory doctor OK');
  return problems.length ? 1 : 0;
}

/** What a run is waiting for or why it stopped, its cost so far and its grades, from its run record. */
export function pendingSummary(taskId, state, scores = []) {
  const steps = state.steps ?? [];
  const final = [...steps].reverse().find((s) => s.step === 'final');
  const ended = steps.some((s) => s.stage === 'end');
  const cost = [...steps, ...scores].reduce((sum, s) => sum + (s.usage?.costUsd ?? 0), 0);
  const grades = scores.filter((s) => s.label).map((s) => `${s.scorer} ${s.label}`).join(', ');
  let status;
  let next = '';
  if (ended && !state.resume) status = 'done';
  else if (state.resume) {
    status = `waiting at ${state.resume.stage}: ${final?.reason ?? 'for the founder'}`;
    if (state.resume.stage === 'plan') next = ` (answer: pnpm factory approve ${taskId}, or pnpm factory revise ${taskId} "<what to change>")`;
  } else if (final?.outcome === 'stopped') {
    status = `stopped at ${final.stage}: ${final.reason}`;
    next = ` (after fixing the cause: pnpm factory run ${taskId})`;
  } else {
    status = 'not finished';
    next = ` (resume: pnpm factory run ${taskId})`;
  }
  return { taskId, done: status === 'done', line: `${taskId}: ${status}${next}; cost $${cost.toFixed(2)}${grades ? `; grades: ${grades}` : ''}` };
}

function commandPending() {
  const { factory } = loadFactory(ROOT);
  const dir = path.join(ROOT, factory['x-local'].runRecords);
  const runs = existsSync(dir) ? readdirSync(dir).filter((id) => existsSync(path.join(dir, id, 'run.json'))) : [];
  const open = runs
    .map((id) => pendingSummary(id, JSON.parse(readFileSync(path.join(dir, id, 'run.json'), 'utf8')), JSON.parse(readIf(path.join(dir, id, 'scores.json')) ?? '[]')))
    .filter((s) => !s.done);
  console.log(open.length ? open.map((s) => s.line).join('\n') : 'nothing waits for the founder');
  return 0;
}

/** Why the Python the runtime would use is not the version .python-version pins, or null. */
export function pythonVersionProblem(versionOutput, pinned) {
  const have = /Python (\d+\.\d+)/.exec(versionOutput ?? '')?.[1];
  const want = /^(\d+\.\d+)/.exec(String(pinned ?? '').trim())?.[1];
  if (!want || have === want) return null;
  return `python: the gates would run on Python ${have ?? 'unknown'}, but .python-version pins ${want}; create the virtual environment with it (uv venv --python ${want} && uv pip install -r tools/requirements.txt)`;
}

async function main([command, taskId, ...rest]) {
  if (command === 'doctor') return commandDoctor();
  if (command === 'pending') return commandPending();
  if (!/^T[0-9A-Z]+-\d{3}$/.test(taskId ?? '')) throw new Error('usage: pnpm factory run|approve|revise <task-id> [note], pnpm factory pending, or pnpm factory doctor');
  if (command === 'run') return commandRun(taskId);
  if (command === 'approve') return commandAnswer(taskId, 'approved');
  if (command === 'revise') return commandAnswer(taskId, 'revise', rest.join(' '));
  throw new Error(`unknown command '${command}'`);
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  main(process.argv.slice(2)).then(
    (code) => process.exit(code),
    (e) => {
      console.error(`factory: ${e.message}`);
      process.exit(1);
    },
  );
}
