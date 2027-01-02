#!/usr/bin/env node
// The software factory's local runtime (factory/DECISIONS.md, T0-095).
//   pnpm factory run <task>            walk the blueprint for one task; run it again to resume a waiting run
//   pnpm factory run <task> --detach   the same in a process of its own, which outlives the terminal or session
//   pnpm factory wait <task>           print each step as the run records it, until the run waits, stops or ends
//   pnpm factory approve <task>        the founder approves the plan waiting at founder_plan
//   pnpm factory revise <task> <note>  the founder sends that plan back with what to change,
//                                      or answers an implementer that ended with NEEDS FOUNDER,
//                                      or lets a run that stopped go on
//   pnpm factory stop <task>           stop a task's run where it is, from any terminal; `run` continues it
//   pnpm factory pending               list every run that waits for the founder or stopped, with its cost and grades
//   pnpm factory doctor                check this machine can run the factory
// It refuses to start while an account that owns code in .github/CODEOWNERS is logged in to gh here: the founder's
// approval credential lives only in GitHub's factory-merge environment, never where an agent could read it.
import { spawn, spawnSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { appendFileSync, closeSync, existsSync, mkdirSync, mkdtempSync, openSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parse } from 'yaml';
import { isLaunched } from '../agent-guard/agent-mark.mjs';
import { readTasksAt } from '../catalogue.mjs';
import { compileBlueprint, INTERRUPTED, runTask, STOPPED } from './runtime/engine.mjs';
import { ANSWER_GATE, makeAgentStage, openAnswers } from './runtime/agent-stage.mjs';
import { dependencyUpdates } from './runtime/dependencies.mjs';
import { withFreshToken } from './runtime/github.mjs';
import { agentEnv, appPorts, chooseHarness, finalMessage, harnessArgs, judgeNotes, ownCosts, pendingLaunch, readPlan, reviewerOf, runProcess, saveStageFile, stageLimits, tokensOf, usageOf } from './runtime/harness.mjs';
import { judgeInstructions } from './runtime/instructions.mjs';
import { hideTracked } from './runtime/hide.mjs';
import { applyVariant, variantOf } from './variants.mjs';
import { askToStop, holdLock, readLock } from './runtime/lock.mjs';
import { run, shell, sleep, stopRequested, withLockHelp } from './runtime/processes.mjs';
import { resolvePython } from './runtime/python.mjs';
import { retrospective } from './runtime/retro.mjs';
import { changedFiles, changeDiff, checkedBefore, cleanUpAfterRun, dockerRuns, editsByHand, filesForFounder, founderMergeGate, founderPlanGate, handoff, isFinished, merge, publish, requirementIds, reviewProviders, taskStatusOnMain, verify, waitForChecks, withReviewers, worktreeDigest, worktreeStatus } from './runtime/stages.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const REPO = 'Brand-Plat/brand-platform';
const STAGE_TIMEOUT_MS = 60 * 60 * 1000;

export { run, shell, REPO };

const sys = {
  run,
  shell: (line, { cwd }) => shell(line, { cwd }),
  sleep,
};

/** The same for a run, whose GitHub commands take the agent account's token as it is when they start (FD-021). */
const signedIn = (login) => ({ ...sys, run: withFreshToken(run, login) });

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
  const users = new Set([/^username=(.*)$/m.exec(fillOutput ?? '')?.[1], ...String(gcmAccounts).split(/\r?\n/)].map((u) => u?.trim()).filter(Boolean));
  return [...users]
    .filter((user) => founders.includes(user))
    .map((user) => `git's credential helper holds a github.com login for ${user}, who owns code; remove it (git credential-manager github logout ${user}, or delete the Windows credential git:https://github.com)`);
}

const ENVIRONMENT = 'factory-merge';

/** gh's answer as an object, empty when GitHub says there is none (HTTP 404), or undefined when no answer came (FD-001). */
function ghAnswer(out) {
  if (out.code !== 0) return /HTTP 404/.test(out.stderr ?? '') ? {} : undefined;
  try {
    const answer = JSON.parse(out.stdout);
    return answer && typeof answer === 'object' && !Array.isArray(answer) ? answer : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Why the factory-merge environment does not keep branches from the founder's token, or nothing. `read` and `list` are
 * gh's answers for the environment and its branch policies. An answer that never came says nothing about the setting,
 * so it is reported as that (FD-001; the first start of run T0-021 blamed a setting that was right).
 */
export function environmentProblems(read, list) {
  const failed = [read, list].find((out) => out && !ghAnswer(out));
  if (failed) return [`the ${ENVIRONMENT} environment could not be read from GitHub, so its setting is not known; try again (${String(failed.stderr ?? '').trim().replace(/\s*\n\s*/g, '; ').slice(0, 300) || `gh exited ${failed.code} without an answer`})`];
  const p = ghAnswer(read).deployment_branch_policy;
  const policies = (list && ghAnswer(list).branch_policies) ?? [];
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
  const list = env.code === 0 ? await run('gh', ['api', `repos/${REPO}/environments/${ENVIRONMENT}/deployment-branch-policies`], { env: ghEnv }) : undefined;
  problems.push(...environmentProblems(env, list));
  return { problems, ghEnv };
}

let home;
function mainCheckout() {
  if (!home) {
    const common = spawnSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], { cwd: ROOT, encoding: 'utf8', windowsHide: true });
    if (common.status !== 0) throw new Error(`cannot find the main checkout: ${common.stderr}`);
    home = path.dirname(common.stdout.trim());
  }
  return home;
}

const runsDir = (factory) => path.join(mainCheckout(), factory['x-local'].runRecords);
const recordsFor = (factory, taskId, variant) => path.join(runsDir(factory), ...(variant ? ['.bench', `${taskId}-${variant}`] : [taskId]));
const lockKey = (taskId, variant) => (variant ? `${taskId}-bench-${variant}` : taskId);

/**
 * A benchmark replay of a task (tools/factory/benchmark.yaml, FD-003): the entry, the task row as `merged` has it with
 * its status set back to planned, and where the replay works. `variant` names what is being compared; it becomes part
 * of a branch and a directory name, so it is lowercase letters, digits and dashes.
 */
export function benchRun(benchmarkText, mergedTasks, taskId, variant) {
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(variant ?? '')) throw new Error(`a benchmark variant is lowercase letters, digits and dashes, such as lean-prompts; got '${variant ?? ''}'`);
  const entry = parse(benchmarkText).tasks.find((t) => t.id === taskId);
  if (!entry) throw new Error(`${taskId} is not in tools/factory/benchmark.yaml`);
  const task = { ...taskFromBacklog(mergedTasks, taskId), status: 'planned' };
  return { entry, task, variant, branch: `bench/${taskId.toLowerCase()}-${variant}`, dirName: `bench-${taskId.toLowerCase()}-${variant}` };
}

/** The blueprint a replay walks: the same stages, but a pass at verify ends the run, so nothing is pushed or merged. */
export function benchBlueprint(blueprint) {
  const verify = blueprint.stages.verify;
  return { ...blueprint, stages: { ...blueprint.stages, verify: { ...verify, edges: verify.edges.map((e) => (e.outcome === 'pass' ? { ...e, to: 'end' } : e)) } } };
}

/**
 * The real executable behind an npm .cmd shim on Windows: claude.exe, or node with codex.js. A shim for a JavaScript
 * program first tests for a node.exe beside itself ("%dp0%\\node.exe"); that is the interpreter, not the program, so
 * the script wins over it and a bare node.exe is never the target.
 */
export function shimTarget(shimText, shimDir) {
  const found = [...shimText.matchAll(/"%dp0%\\([^"]+\.(exe|js))"/gi)].map((m) => ({ file: m[1], kind: m[2].toLowerCase() }));
  const script = found.find((f) => f.kind === 'js');
  if (script) return [process.execPath, path.join(shimDir, script.file)];
  const exe = found.find((f) => f.kind === 'exe' && !/(^|\\)node\.exe$/i.test(f.file));
  return exe ? [path.join(shimDir, exe.file)] : null;
}

/** The program behind a harness command, as an argument list: on Windows the one its .cmd shim starts. */
export async function resolveCommand(name) {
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

/** Task `id` from the backlog's tasks (docs/product/tasks/). */
export function taskFromBacklog(tasks, id) {
  const task = tasks.find((t) => t.id === id);
  if (!task) throw new Error(`no task ${id} in docs/product/tasks/ on origin/main`);
  return task;
}

/**
 * The task's dependencies that are not finished (done or retired) in the same backlog, as `T0-010 (planned)`, in the
 * order the task lists them. A dependency missing from the backlog counts as unfinished.
 */
export function unfinishedDependencies(tasks, task) {
  const status = new Map(tasks.map((t) => [t.id, t.status]));
  return (task.depends ?? []).filter((id) => !['done', 'retired'].includes(status.get(id))).map((id) => `${id} (${status.get(id) ?? 'not in the backlog'})`);
}

const parseRecord = (text) => {
  try {
    return text ? JSON.parse(text) : undefined;
  } catch {
    return undefined;
  }
};

/**
 * Whether a run record may resume after its task is done or retired: only a run whose own merge may have made it done,
 * so one that reached merge or handoff, whatever it paused for. merge() finishes such a run when its pull request is
 * merged and otherwise waits; it lands nothing and sends nothing back to implement for a finished task. An earlier stage or a finished record may not.
 */
export function resumesAfterDone(runJsonText) {
  const resume = parseRecord(runJsonText)?.resume;
  return ['merge', 'handoff'].includes(resume?.stage);
}

/**
 * What a run that stopped asks the founder, or undefined (FD-001 item 5). Only the last record counts: a run that went on
 * has a later one.
 */
function askedByStop(state) {
  const last = state?.steps?.at(-1);
  return last?.step === 'final' && last.outcome === 'stopped' ? `the run stopped at ${last.stage}: ${last.reason}. How does it go on?` : undefined;
}

/**
 * Whether the founder answered a stopped run after it stopped; an older answer is about something else. A run that
 * already went on has its place saved in `resume` (FD-001 item 5).
 */
const mayGoOn = (state, answers) => !state?.resume && Boolean(askedByStop(state)) && (answers ?? []).some((a) => a.at > state.steps.at(-1).at);

/**
 * Where a stopped run goes on once the founder has said so, with every return to use again, or undefined (FD-001 item 5).
 * It goes where the failure would have sent it; a stage that broke off left no step, so it runs again. A branch that has
 * moved since the last commit a step recorded, other than by implement itself, holds someone else's fix: implement has nothing to
 * do, and the stage after it runs, with every check behind it. `stages` are the blueprint's.
 */
export async function goOnAfterStop({ state, answers, stages, git }) {
  if (!mayGoOn(state, answers)) return undefined;
  const numbered = state.steps.filter((s) => typeof s.step === 'number');
  const latest = numbered.at(-1);
  const next = (from, outcome) => stages[from]?.edges.find((e) => e.outcome === outcome)?.to;
  const stopped = state.steps.at(-1).stage;
  const back = next(latest?.stage, latest?.outcome) ?? stopped;
  const judged = numbered.findLast((s) => s.sha)?.sha;
  const fixed = !['plan', 'implement'].includes(stopped) && (await git.head()) !== judged;
  const stage = fixed ? next('implement', 'pass') : back;
  const changes = stage === 'implement' ? '' : (await git.status()).trimEnd();
  if (changes) throw new Error(`the run would go on at ${stage}, which works on commits, but its worktree holds uncommitted changes; commit or undo them first:\n${changes}`);
  const lastFailure = numbered.findLast((s) => s.outcome !== 'pass');
  return { stage, gate: INTERRUPTED, step: latest?.step ?? 0, returns: 0, ...(lastFailure ? { lastFailure } : {}) };
}

// the stages that judge or send one exact commit; merge compares the head itself, and plan and implement make commits (FD-018)
const ON_THE_COMMIT = ['audit-tests', 'e2e', 'review', 'publish'];

/**
 * Where a paused run goes on when its branch has moved since the last commit a step recorded, or undefined (FD-018):
 * someone committed by hand, so the stage it paused at would judge or push a commit no check has seen. It goes back to
 * verify, and every check runs on the new commit. A stopped run is goOnAfterStop's.
 */
export async function resumeOnMovedHead({ state, git }) {
  const { resume } = state;
  const checked = (state.steps ?? []).findLast((s) => typeof s.step === 'number' && s.sha)?.sha;
  if (!ON_THE_COMMIT.includes(resume?.stage) || !checked || (await git.head()) === checked) return undefined;
  const changes = (await git.status()).trimEnd();
  if (changes) throw new Error(`the branch has moved, so the run would go on at verify, which works on commits, but its worktree holds uncommitted changes; commit or undo them first:\n${changes}`);
  const { pending, ...rest } = resume;
  return { ...rest, stage: 'verify', gate: INTERRUPTED };
}

/**
 * How a run starts. The task row comes from origin/main, never the checkout, so a stale branch cannot start a finished
 * task; and the checkout must contain origin/main, so the factory's own code and rules are current. A waiting run
 * resumes. A run that was interrupted (killed or crashed before its final step) continues in its own worktree with
 * its record, at the stage it had reached, so commits not yet pushed are kept. A finished earlier run of the same task is archived, so a
 * new run gets a new id and none of the old run's stage files; its leftover worktree must be removed first, so the new
 * run starts from origin/main. A stopped run that the founder's `answers` let go on is not finished: it resumes (FD-001
 * item 5). A new run also needs every task it depends on to be done or retired on origin/main.
 * A new run of a spike also needs its branch gone from GitHub (`remoteBranch`: present, absent or unknown): an earlier
 * run's branch holds the draft the founder decides from, and a new run's push onto it would be refused (T0-162).
 */
export function runStart({ task, checkoutCurrent, priorRecord, answers, worktreeExists, worktreeDir, branch, unfinished = [], remoteBranch = 'absent' }) {
  const prior = parseRecord(priorRecord);
  const latest = prior?.steps?.at(-1);
  const finished = Boolean(prior) && !prior.resume && (latest?.step === 'final' || latest?.stage === 'end') && !mayGoOn(prior, answers);
  const waiting = Boolean(prior) && !finished;
  const problems = [];
  if (!checkoutCurrent) problems.push("this checkout does not contain origin/main, so the factory's code and rules would be out of date; update it first (git switch main && git pull --ff-only)");
  if (['done', 'retired'].includes(task.status) && !resumesAfterDone(priorRecord)) problems.push(`${task.id} is ${task.status} on origin/main; there is nothing to run`);
  if (!waiting && unfinished.length) problems.push(`${task.id} depends on unfinished tasks on origin/main: ${unfinished.join(', ')}; finish them first`);
  if (!waiting && task.kind === 'spike' && remoteBranch === 'present') problems.push(`the branch ${branch} is still on GitHub from an earlier run of ${task.id}, with the draft pull request the founder decides from. To run the spike again, close the draft and delete the branch (git push origin --delete ${branch}) first`);
  if (!waiting && task.kind === 'spike' && remoteBranch === 'unknown') problems.push(`could not check whether the branch ${branch} of ${task.id} is still on GitHub; try again when GitHub can be reached`);
  if (!waiting && worktreeExists) problems.push(`a worktree from an earlier run of ${task.id} is still at ${worktreeDir}; remove it and its branch first (git worktree remove ${worktreeDir} && git branch -D ${branch}), so the new run starts from origin/main${askedByStop(prior) ? `; or, to go on with that run instead: pnpm factory revise ${task.id} "<your decision>", then pnpm factory run ${task.id}` : ''}`);
  return { problems, resuming: waiting, archivePrior: priorRecord !== undefined && !waiting };
}

async function loadBench(root, id, variant) {
  const benchmark = readFileSync(path.join(root, 'tools/factory/benchmark.yaml'), 'utf8');
  const entry = parse(benchmark).tasks.find((t) => t.id === id);
  if (!entry) throw new Error(`${id} is not in tools/factory/benchmark.yaml`);
  return benchRun(benchmark, readTasksAt(root, entry.merged), id, variant);
}

async function loadTask(root, id) {
  const fetched = await run('git', ['fetch', '--quiet', 'origin', 'main'], { cwd: root });
  if (fetched.code !== 0) throw new Error(`cannot fetch origin/main, and a run needs GitHub for its task row, publish and merge; check the network and try again (${fetched.stderr.trim()})`);
  const tasks = readTasksAt(root, 'origin/main');
  const contained = await run('git', ['merge-base', '--is-ancestor', 'origin/main', 'HEAD'], { cwd: root });
  const task = taskFromBacklog(tasks, id);
  return { task, checkoutCurrent: contained.code === 0, unfinished: unfinishedDependencies(tasks, task) };
}

const slug = (title) => title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40).replace(/-$/, '');
const sha256 = (text) => createHash('sha256').update(text).digest('hex');
const readIf = (file) => (existsSync(file) ? readFileSync(file, 'utf8') : undefined);

async function sensitiveModules(python, cwd, files) {
  const code = "import sys;sys.path.insert(0,'tools');import check_pr_scope as c;print('\\n'.join(sorted({c.area(p) for p in sys.argv[1:]}-{None})))";
  const out = await run(python, ['-I', '-c', code, ...files], { cwd });
  if (out.code !== 0) return ['unknown (tools/check_pr_scope.py failed)'];
  return out.stdout.split(/\r?\n/).filter(Boolean);
}

const worktreeFor = (root, runner, task) => path.resolve(root, runner['x-local'].worktreeRoot, task.id.toLowerCase());

const branchFor = (task) => `feat/${task.id.toLowerCase()}-${slug(task.title)}`;

/**
 * The branch an existing worktree is on, from `git rev-parse --abbrev-ref HEAD`. A task's title can change after its
 * worktree was made, so the name is read from the worktree, never rebuilt from the title. A worktree that is not on a
 * branch (detached, or unreadable), or on a branch that is not this task's (feat/<task id>-...), cannot be published or
 * merged: a worktree switched to main would otherwise push to main.
 */
export function worktreeBranch(revParse, dir, taskId) {
  const name = revParse.code === 0 ? revParse.stdout.trim() : '';
  if (!name || name === 'HEAD') throw new Error(`the worktree at ${dir} is not on a branch; remove it (git worktree remove ${dir}) and start the run again`);
  if (!name.startsWith(`feat/${taskId.toLowerCase()}-`)) throw new Error(`the worktree at ${dir} is on ${name}, not a branch of ${taskId} (feat/${taskId.toLowerCase()}-...); switch it back or remove it (git worktree remove ${dir})`);
  return name;
}

const branchOf = async (dir, taskId) => worktreeBranch(await run('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { cwd: dir }), dir, taskId);

/**
 * The task's worktree and its branch. `resumed` is the branch of a run that continues: its worktree, if gone, comes
 * back from that branch, never from main. It is locked in git, which then refuses to remove it under a live run. Its
 * setup runs until it has finished once: a directory that exists may hold only half an install. The marker names the
 * setup's hash, so a worktree made before the runner's setup changed runs the new setup (FD-003).
 */
/** The file in a worktree's git directory that says its setup finished: named by the hash of the setup commands. */
export const setupMarker = (commands = []) => `factory-setup-${createHash('sha256').update(JSON.stringify(commands)).digest('hex').slice(0, 12)}`;

export async function prepareWorktree(root, runner, task, resumed, bench) {
  const dir = bench ? path.resolve(root, runner['x-local'].worktreeRoot, bench.dirName) : worktreeFor(root, runner, task);
  const branch = existsSync(dir) ? (bench ? bench.branch : await branchOf(dir, task.id)) : await addWorktree(root, dir, task, resumed, bench);
  await run('git', ['worktree', 'lock', '--reason', `pnpm factory run ${task.id} is using it (process ${process.pid})`, dir], { cwd: root });
  const gitDir = await run('git', ['rev-parse', '--absolute-git-dir'], { cwd: dir });
  if (gitDir.code !== 0) throw new Error(`cannot find the git directory of ${dir}: ${gitDir.stderr.trim()}`);
  const done = path.join(gitDir.stdout.trim(), setupMarker(runner.setupCommands));
  if (!existsSync(done)) {
    for (const line of runner.setupCommands ?? []) {
      const out = await sys.shell(line, { cwd: dir });
      if (out.code !== 0) throw new Error(`setup '${line}' failed: ${`${out.stdout}${out.stderr}`.slice(-500)}`);
    }
    writeFileSync(done, '');
  }
  return { dir, branch };
}

async function addWorktree(root, dir, task, resumed, bench) {
  const branch = resumed ?? bench?.branch ?? branchFor(task);
  await run('git', ['fetch', 'origin', 'main'], { cwd: root });
  if (resumed) {
    await run('git', ['worktree', 'unlock', dir], { cwd: root });
    await run('git', ['worktree', 'remove', dir], { cwd: root });
  }
  const add = await run('git', ['worktree', 'add', ...(resumed ? [dir, branch] : ['-b', branch, dir, bench?.entry.base ?? 'origin/main'])], { cwd: root });
  if (add.code !== 0) throw new Error(`git worktree add failed: ${add.stderr}`);
  return branch;
}

/**
 * `reportOf` reads a stage's report from the run record, and `sha` is the head commit. The body carries the review's
 * notes (FD-017), or the test audit's when nobody reviews the change (FD-016). `reqs` are the ids of `requirementIds`.
 */
export function prBody({ task, plan, reqs = [], verified, builder, reviewer, reportOf, sha }) {
  const reviewed = reviewer !== 'none';
  const judging = reviewed ? 'review' : 'audit-tests';
  const notes = judgeNotes(reportOf(judging), sha, judging);
  const judge = reviewed ? 'The review approved this change' : 'The test audit passed';
  const why = reviewed ? 'They did not send the work back' : 'No agent reviewed this change';
  return [
    '## What and why',
    plan?.summary ?? task.title,
    '',
    '## Verification',
    `The factory's verify stage ran ${verified ?? 0} local gates on the head commit; every one exited 0.`,
    '',
    ...(notes ? [`${judge} and left these notes. ${why}, so they are for you to judge:`, '', notes, ''] : []),
    ...(notes === '' ? [`${judge}. Its report has no notes section.`, ''] : []),
    `Built-by: ${builder}`,
    `Reviewed-by: ${reviewer}`,
    'Review-context: none',
    '',
    `Task: ${task.id}`,
    ...(reqs.length ? [`Req: ${reqs.join(', ')}`] : []),
    '',
    // a spike's evidence stays on its branch for the founder's decision (factory/DECISIONS.md, FD-001 item 11)
    ...(task.kind === 'spike' ? ['This is a spike: the pull request is a draft and is never merged. A documentation pull request records the founder\'s decision.', ''] : []),
    '🤖 Generated with [Claude Code](https://claude.com/claude-code)',
    '',
  ].join('\n');
}

/** The title, body and branch `publish` sends for the worktree `cwd`, and `verify` checks first. Without `plan`, the run record's is read. */
export async function pullRequestOf({ task, plan: given, cwd, python, recordDir, branch, verified, builder, reviewerProvider }) {
  const plan = given ?? readPlan(readIf(path.join(recordDir, 'plan.md')) ?? '', task.id).plan;
  // only a change that needs a review gets one (factory/DECISIONS.md item 5), so only its body names a reviewer
  const files = await changedFiles(sys, cwd);
  const reviewer = reviewerOf({ sensitive: await sensitiveModules(python, cwd, files), files, dependencies: await dependencyUpdates(sys, cwd, files), provider: reviewerProvider });
  const sha = (await run('git', ['rev-parse', 'HEAD'], { cwd })).stdout.trim();
  const body = prBody({ task, plan, reqs: await requirementIds(sys, cwd), verified, builder, reviewer, reportOf: (stage) => readIf(path.join(recordDir, `${stage}.md`)), sha });
  return { title: plan?.title ?? `feat(repo): ${task.title.toLowerCase()}`, body, branch };
}

/**
 * What tools/check_commit.py says of a plan's title as the subject of a commit for the task, or [] when it passes
 * (T0-152). The pull request title follows the same subject rules, and the planner, not the implementer, can fix it.
 */
export async function titleProblems(runCommand, python, cwd, taskId, title) {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'factory-title-'));
  try {
    const message = path.join(dir, 'message.txt');
    writeFileSync(message, `${title ?? ''}\n\nTask: ${taskId}\n`);
    const out = await runCommand(python, ['-I', 'tools/check_commit.py', '--message', message], { cwd });
    if (out.code === 0) return [];
    const errors = `${out.stdout ?? ''}${out.stderr ?? ''}`.split(/\r?\n/).filter((l) => l.startsWith('ERROR ')).map((l) => l.slice(6));
    return errors.length ? errors : [`tools/check_commit.py exited ${out.code}`];
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** The run record as its grader needs it: what each step decided and why, without the logs and reports behind it (FD-018). */
export const outcomeRecord = ({ steps = [], ...run }) => JSON.stringify({ ...run, steps: steps.map(({ log, usage, resume, panel, session, ...step }) => step) }, null, 2);

/** One line of a run's progress log: what a step decided, why, on which commit and at what cost. */
export function progressLine(entry) {
  const reason = String(entry.reason ?? entry.verdict ?? '').split(/\r?\n/)[0].slice(0, 200);
  const cost = entry.usage?.costUsd != null ? ` $${entry.usage.costUsd.toFixed(2)}` : '';
  return `- ${entry.at} step ${entry.step} ${entry.stage}: ${entry.outcome}${reason ? ` (${reason})` : ''}${entry.sha ? ` at ${String(entry.sha).slice(0, 12)}` : ''}${cost}\n`;
}

const unlockWorktree = (dir) => spawnSync('git', ['worktree', 'unlock', dir], { cwd: mainCheckout(), stdio: 'ignore', windowsHide: true });

async function commandRun(taskId, variant) {
  const loaded = loadFactory(ROOT);
  const prior = (name) => parseRecord(readIf(path.join(recordsFor(loaded.factory, taskId, variant), name)));
  const unanswered = unansweredQuestion(prior('run.json'), prior('founder-answers.json'));
  if (unanswered) throw new Error(`${taskId} waits for the founder's answer: pnpm factory revise ${taskId} "<your decision>". It asks: ${unanswered}`);
  if (variant) return holdLock(runsDir(loaded.factory), lockKey(taskId, variant), () => {}, () => runLocked(taskId, loaded, variant));
  return holdLock(runsDir(loaded.factory), taskId, () => unlockWorktree(worktreeFor(mainCheckout(), loaded.runner, { id: taskId })), () => runLocked(taskId, loaded));
}

const runLog = (dir, taskId) => path.join(dir, '.logs', `${taskId}.log`);

/**
 * Starts the run in a process of its own and returns at once (FD-018). A run takes hours, and one that lives inside a
 * terminal or a session's background command ends with it: run T0-030 was killed at such a command's two-hour limit.
 * Its output goes to a log; `pnpm factory wait` follows it and `pnpm factory stop` pauses it.
 */
function commandDetach(taskId, args) {
  const { factory } = loadFactory(ROOT);
  const dir = runsDir(factory);
  const held = readLock(dir, taskId);
  if (held?.live) throw new Error(`a run of ${taskId} is going already (process ${held.pid ?? 'unknown'})`);
  mkdirSync(path.dirname(runLog(dir, taskId)), { recursive: true });
  const out = openSync(runLog(dir, taskId), 'w');
  const child = spawn(process.execPath, [fileURLToPath(import.meta.url), 'run', taskId, ...args], { cwd: ROOT, detached: true, windowsHide: true, stdio: ['ignore', out, out] });
  child.unref();
  closeSync(out);
  console.log(`${taskId}: running on its own (process ${child.pid}); follow it with 'pnpm factory wait ${taskId}', pause it with 'pnpm factory stop ${taskId}'; its output is in ${runLog(dir, taskId)}`);
  return 0;
}

/**
 * Prints what the run records from now on, until no process runs it, then its last output. A run that has just been
 * started may not hold its lock yet, so an absent one counts only after `graceMs`.
 */
export async function followRun({ lines, live, print, pollMs = 2000, graceMs = 20000, pause = sleep, now = Date.now }) {
  let shown = lines().length;
  let started = false;
  const until = now() + graceMs;
  for (;;) {
    const alive = live();
    started ||= alive;
    const all = lines();
    // a new run of the task starts a new record, so its log is shorter than the one before it (FD-018)
    if (all.length < shown) shown = 0;
    for (const line of all.slice(shown)) print(line);
    shown = all.length;
    if (!alive && (started || now() >= until)) return;
    await pause(pollMs);
  }
}

async function commandWait(taskId) {
  const { factory } = loadFactory(ROOT);
  const dir = runsDir(factory);
  const read = (file) => (readIf(file) ?? '').split(/\r?\n/).filter(Boolean);
  await followRun({ lines: () => read(path.join(dir, taskId, 'progress.md')), live: () => Boolean(readLock(dir, taskId)?.live), print: (line) => console.log(line) });
  // only a run started with --detach writes that log, so an older one than the run's own record is another run's (FD-018)
  const written = (file) => statSync(file, { throwIfNoEntry: false })?.mtimeMs ?? 0;
  if (written(runLog(dir, taskId)) >= written(path.join(dir, taskId, 'progress.md'))) console.log(read(runLog(dir, taskId)).slice(-5).join('\n'));
  return 0;
}

async function commandStop(taskId, variant) {
  const { factory, runner } = loadFactory(ROOT);
  const result = await askToStop(runsDir(factory), lockKey(taskId, variant));
  if (result.stale && !variant) unlockWorktree(worktreeFor(mainCheckout(), runner, { id: taskId }));
  console.log(result.message);
  return result.stopped ? 0 : 1;
}

/**
 * A task's run record, on disk from the moment it is opened: run.json (`state`) and the progress log. `record` adds a
 * step; `checkpoint` saves where the run continues if it is killed before the next one.
 */
export function openRecord(recordDir, taskId) {
  mkdirSync(recordDir, { recursive: true });
  const file = path.join(recordDir, 'run.json');
  const state = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : { runId: randomUUID(), task: taskId, steps: [] };
  const save = () => writeFileSync(file, `${JSON.stringify(state, null, 2)}\n`);
  save();
  return {
    state,
    setBranch: (branch) => {
      state.branch = branch;
      save();
    },
    // a benchmark replay names its variant and commits, which pnpm factory:bench reads (FD-003)
    setBench: (bench) => {
      state.bench = bench;
      save();
    },
    record: async (entry) => {
      const at = new Date().toISOString();
      state.steps = [...(state.steps ?? []), { ...entry, at }];
      appendFileSync(path.join(recordDir, 'progress.md'), progressLine({ ...entry, at }));
      if (entry.resume) state.resume = entry.resume;
      else if (entry.step === 'final' || entry.stage === 'end') delete state.resume;
      save();
    },
    checkpoint: async (resume) => {
      state.resume = resume;
      save();
    },
  };
}

async function runLocked(taskId, loaded, variant) {
  // a replay runs the factory its variant describes (tools/factory/bench-variants.yaml, FD-004)
  const shape = variant ? variantOf(readFileSync(path.join(ROOT, 'tools/factory/bench-variants.yaml'), 'utf8'), variant) : undefined;
  const { factory, workers, stageText } = shape ? applyVariant(loaded, shape, ROOT) : loaded;
  const { runner, scorers } = loaded;
  const identity = runner['x-local'].gitIdentity;
  const founders = codeOwners(readFileSync(path.join(ROOT, '.github/CODEOWNERS'), 'utf8'));
  const sys = signedIn(identity.login);
  const { problems, ghEnv } = await preflight(identity, founders);
  problems.push(...(await harnessProblems(factory, workers)));
  if (problems.length) throw new Error(problems.join('\n'));

  const bench = variant ? await loadBench(ROOT, taskId, variant) : undefined;
  const { task, checkoutCurrent, unfinished } = bench ? { task: bench.task, checkoutCurrent: true, unfinished: [] } : await loadTask(ROOT, taskId);
  const recordDir = recordsFor(factory, task.id, variant);
  const priorRecord = readIf(path.join(recordDir, 'run.json'));
  const answers = parseRecord(readIf(path.join(recordDir, 'founder-answers.json')));
  const worktreeDir = bench ? path.resolve(mainCheckout(), runner['x-local'].worktreeRoot, bench.dirName) : worktreeFor(mainCheckout(), runner, task);
  const worktreeExists = existsSync(worktreeDir);
  const leftoverBranch = bench ? bench.branch : worktreeExists ? await branchOf(worktreeDir, task.id).catch(() => branchFor(task)) : branchFor(task);
  // a spike's branch stays on GitHub after its run (FD-001 item 11): `git ls-remote --exit-code` exits 2 when it is gone
  const remote = task.kind === 'spike' && !bench ? await run('git', ['ls-remote', '--exit-code', '--heads', 'origin', branchFor(task)], { cwd: mainCheckout() }) : { code: 2 };
  const remoteBranch = remote.code === 0 ? 'present' : remote.code === 2 ? 'absent' : 'unknown';
  const start = runStart({ task, checkoutCurrent, priorRecord, answers, worktreeExists, worktreeDir, branch: leftoverBranch, unfinished, remoteBranch });
  if (start.problems.length) throw new Error(start.problems.join('\n'));
  if (start.archivePrior) {
    const archive = path.join(path.dirname(recordDir), '.archive');
    mkdirSync(archive, { recursive: true });
    renameSync(recordDir, path.join(archive, `${task.id}-${parseRecord(priorRecord)?.runId ?? Date.now()}`));
  }
  const saved = openRecord(recordDir, task.id);
  const { state } = saved;
  const { dir: cwd, branch } = await prepareWorktree(mainCheckout(), runner, task, state.branch, bench);
  if (bench) saved.setBench({ variant, base: bench.entry.base, merged: bench.entry.merged });
  saved.setBranch(branch);
  const python = await resolvePython(run, [cwd, mainCheckout()]);
  // a spike runs every stage but is never merged (factory/DECISIONS.md, FD-001 item 11)
  const spike = task.kind === 'spike';
  const harnesses = factory['x-local'].harnesses;
  const builderType = workers.implementer.harness.type;
  const commands = {};
  const git = {
    head: async () => (await run('git', ['rev-parse', 'HEAD'], { cwd })).stdout.trim(),
    status: () => worktreeStatus(sys, cwd),
    digest: () => worktreeDigest(sys, cwd),
    diff: () => changeDiff(sys, cwd),
    changedFiles: () => changedFiles(sys, cwd),
  };
  const scratch = path.join(os.tmpdir(), `factory-${state.runId}`);
  const { register, instructions } = judgeInstructions(cwd);
  const wentOn = await goOnAfterStop({ state, answers, stages: compileBlueprint(factory).stages, git });
  if (wentOn) await saved.checkpoint(wentOn);
  const moved = await resumeOnMovedHead({ state, git });
  if (moved) {
    console.log(`${task.id}: the branch has moved since its last checked commit, so the run goes on at verify`);
    await saved.checkpoint(moved);
  }

  const launch = async ({ type, stage, model, prompt, withIdentity, name, effort, resume }) => {
    commands[type] ??= await resolveCommand(harnesses[type].command);
    const lastMessage = path.join(scratch, `${name ?? stage}-${randomUUID()}-last.md`);
    mkdirSync(scratch, { recursive: true });
    const args = harnessArgs(type, { cwd, stage, model, lastMessage, effort, resume, limits: stageLimits(factory['x-local'], stage) });
    const env = agentEnv(process.env, path.join(scratch, name ?? stage), withIdentity ? identity : undefined);
    const unhide = hideTracked(cwd, shape?.hide);
    let out;
    try {
      out = await runProcess({ command: commands[type], args, cwd, env, input: prompt, timeoutMs: STAGE_TIMEOUT_MS });
    } finally {
      unhide();
    }
    const usage = usageOf(type, out.stdout);
    const tokens = tokensOf(type, out.stdout);
    const result = { code: out.code, stderr: out.stderr, usage: usage && tokens ? { ...usage, tokens } : usage, ...(out.code !== 0 ? { stdout: String(out.stdout ?? '').slice(-20000) } : {}) };
    if (out.code !== 0) return result;
    try {
      return { ...result, text: finalMessage(type, out.stdout, readIf(lastMessage)) };
    } catch (e) {
      return { ...result, error: e.message };
    }
  };

  const last = (stage) => [...(state.steps ?? [])].reverse().find((s) => s.stage === stage);

  // a replay works on an old commit, so main is never merged into it (FD-003)
  const main = bench ? undefined : { ghEnv, identity };
  const pullRequestFor = (ctx, verified) => pullRequestOf({ task, plan: ctx.plan, cwd, python, recordDir, branch, verified, builder: harnesses[builderType].provider, reviewerProvider: harnesses[chooseHarness({ worker: workers.reviewer })].provider });
  const { agent, grade, verdicts } = makeAgentStage({
    task,
    workers,
    stageText,
    scorers,
    harnesses,
    builderType,
    register,
    builderSession: factory['x-local'].builderSession,
    innerChecks: factory['x-local'].innerChecks ?? 0,
    panels: Object.fromEntries(Object.entries(factory.blueprint.stages).flatMap(([name, s]) => (s['x-local']?.panel ? [[name, s['x-local'].panel]] : []))),
    models: { tiers: factory['x-local'].models, stages: Object.fromEntries(Object.entries(factory.blueprint.stages).flatMap(([name, s]) => (s['x-local']?.model ? [[name, s['x-local'].model]] : []))) },
    ports: {
      git,
      launch,
      records: { read: (name) => readIf(path.join(recordDir, name)), save: (name, text) => saveStageFile(recordDir, name, text) },
      ...appPorts(cwd),
      sensitiveModules: (files) => sensitiveModules(python, cwd, files),
      dependencyUpdates: (files) => dependencyUpdates(sys, cwd, files),
      steps: () => state.steps,
      checkTitle: (title) => titleProblems(run, python, cwd, task.id, title),
      // the checks verify runs, run inside implement before it hands off (FD-003)
      check: (ctx) => verify(sys, { cwd, recordDir, python, main, pullRequest: (verified) => pullRequestFor(ctx, verified) }),
      now: () => new Date().toISOString(),
      instructions,
    },
  });

  const ports = {
    agent,
    stopRequested,
    deterministic: {
      // verify checks the title, body and branch publish will send, as CI's pull-request job does (T0-152)
      // implement ran these checks on this very commit before it handed off: verify reuses the result (FD-003)
      verify: async (ctx) => checkedBefore(ctx.history, (await run('git', ['rev-parse', 'HEAD'], { cwd })).stdout.trim()) ?? verify(sys, { cwd, recordDir, python, main, pullRequest: (verified) => pullRequestFor(ctx, verified) }),
      publish: async (ctx) => {
        const verified = (ctx.history.findLast((h) => h.stage === 'verify') ?? last('verify'))?.gates;
        const { title, body } = await pullRequestFor(ctx, verified);
        return publish(sys, { cwd, recordDir, branch, title, body, ghEnv, identity, repo: REPO, draft: spike });
      },
      merge: async (ctx) => {
        const pub = ctx.history.findLast((h) => h.stage === 'publish') ?? last('publish');
        for (const s of ['audit-tests', 'review', 'e2e']) verdicts[s] ??= (ctx.history.findLast((h) => h.stage === s) ?? last(s))?.verdict;
        return merge(sys, { cwd, recordDir, repo: REPO, ghEnv, identity, pr: pub.pr, sha: pub.sha, branch, verdicts, runId: state.runId, taskId: task.id, founderApproved: ctx.founderApproved, spike });
      },
      handoff: async (ctx) => {
        const merged = ctx.history.findLast((h) => h.stage === 'merge') ?? last('merge');
        return handoff(sys, { cwd, recordDir, python, mergeCommit: merged?.mergeCommit, sha: merged?.sha, mergedHead: merged?.mergedHead, taskId: task.id, ...(spike ? { spike: { pr: merged?.pr, branch } } : {}) });
      },
    },
    gate: async (stage, gate, ctx) => {
      if (gate.name === 'founder_merge') {
        if (spike) return founderMergeGate(sys, { spike });
        const pub = ctx.history.findLast((h) => h.stage === 'publish') ?? last('publish');
        // after a fallback the pull request names the providers that really reviewed (factory/DECISIONS.md item 8)
        const providers = reviewProviders([...(state.steps ?? []), ...ctx.history], harnesses);
        if (providers.fallback && !isFinished(await taskStatusOnMain(sys, { cwd, ghEnv, taskId: task.id }))) {
          const view = await sys.run('gh', ['pr', 'view', String(pub.pr), '--repo', REPO, '--json', 'body,state'], { cwd, env: ghEnv });
          const pr = view.code === 0 ? JSON.parse(view.stdout) : undefined;
          const current = String(pr?.body ?? '').replace(/\r?\n$/, '');
          const fixed = withReviewers(current, { ...providers, builder: harnesses[builderType].provider });
          if (pr && pr.state === 'OPEN' && fixed !== current) {
            await sys.run('gh', ['pr', 'edit', String(pub.pr), '--repo', REPO, '--body', fixed], { cwd, env: ghEnv });
            await waitForChecks(sys, { cwd, env: ghEnv, repo: REPO, sha: pub.sha });
          }
        }
        return founderMergeGate(sys, { cwd, repo: REPO, ghEnv, identity, taskId: task.id, pr: pub.pr, founders });
      }
      const planText = readIf(path.join(recordDir, 'plan.md')) ?? '';
      const { plan } = readPlan(planText, task.id);
      if (!plan) return { opened: false };
      const needFounder = await filesForFounder(sys, cwd, task.id, plan.files);
      // a replay's files were settled when its task merged, and its old commit may lack the gate catalogue (FD-003)
      const byHand = bench ? [] : await editsByHand(sys, { root: ROOT, cwd, python, files: plan.files });
      return founderPlanGate({ plan, planHash: sha256(planText), needFounder, byHand, answerFile: path.join(recordDir, 'founder-plan.json') });
    },
    record: saved.record,
    checkpoint: saved.checkpoint,
  };

  // a replay stops after verify and never pushes (FD-003)
  const blueprint = bench ? benchBlueprint(compileBlueprint(factory)) : compileBlueprint(factory);
  const result = await runTask({ blueprint, task, ports, resume: state.resume });
  if (result.status !== 'waiting') {
    writeFileSync(path.join(recordDir, 'retro.md'), retrospective(state, parseRecord(readIf(path.join(recordDir, 'verify.json')))));
    console.log(`${task.id}: what this run cost and what sent it back is in ${path.join(recordDir, 'retro.md')}`);
    await grade('task-outcome', { 'The run record': outcomeRecord(state), 'handoff.md': readIf(path.join(recordDir, 'handoff.md')) ?? '(none)' });
  }
  // only a run that reached the end has merged; one that stops or waits keeps its worktree and branch (T0-145)
  // a replay keeps its worktree, which pnpm factory:bench score checks with the merge's own tests
  const cleaned = bench ? undefined : await cleanUpAfterRun(sys, result.status, { root: mainCheckout(), dir: cwd, branch, repo: REPO, ghEnv, keepRemote: spike, landed: [last('merge')?.sha, last('merge')?.mergedHead] });
  if (cleaned) {
    writeFileSync(path.join(recordDir, 'cleanup.json'), `${JSON.stringify(cleaned, null, 2)}\n`);
    for (const line of cleaned.removed) console.log(`${task.id}: removed ${line}`);
    for (const line of cleaned.kept ?? []) console.log(`${task.id}: kept ${line}`);
    for (const line of cleaned.problems) console.error(`${task.id}: ${line}`);
  }
  console.log(`${task.id}: ${result.status} at ${result.stage}${result.reason ? ` (${result.reason}${result.note ? `: ${result.note}` : ''})` : ''}; run record ${recordDir}`);
  return result.status === 'stopped' ? 1 : 0;
}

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

export const VERSION_TIMEOUT_MS = 30 * 1000;

/** Why the Claude Code at `command` cannot run the agent guard's skill hook, or null. `runFn` is run() (tests stub it). */
export async function claudeVersionCheck(runFn, command, timeoutMs = VERSION_TIMEOUT_MS) {
  const version = await runFn(command[0], [...command.slice(1), '--version'], { timeoutMs });
  if (version.timedOut) return `claude-code: '${command.join(' ')} --version' did not answer within ${Math.round(timeoutMs / 1000)} s; check that Claude Code starts on this machine`;
  return claudeVersionProblem(version.stdout);
}

async function harnessProblems(factory, workers) {
  const harnesses = factory['x-local'].harnesses;
  const panelists = Object.values(factory.blueprint.stages).flatMap((s) => (s['x-local']?.panel ?? []).map((m) => m.harness));
  const used = new Set([...Object.values(workers).map((w) => w.harness?.type ?? 'claude-code'), 'claude-code', ...panelists]);
  const problems = [];
  for (const [type, h] of Object.entries(harnesses)) {
    if (!used.has(type)) continue;
    try {
      const command = await resolveCommand(h.command);
      if (type === 'claude-code') {
        const problem = await claudeVersionCheck(run, command);
        if (problem) problems.push(problem);
      }
    } catch (e) {
      problems.push(`${type}: ${e.message}`);
    }
  }
  return problems;
}

/** What the implementer of a paused run asks the founder, or undefined. */
export function askedOfFounder(state) {
  const gate = state?.resume?.stage === 'implement' ? String(state.resume.gate ?? '') : '';
  return gate.startsWith(ANSWER_GATE) ? gate.slice(ANSWER_GATE.length) : undefined;
}

/** The question a paused run still has no answer to, or undefined: without one the implementer would only ask again. */
export function unansweredQuestion(state, answers) {
  const asked = askedOfFounder(state);
  return asked && !openAnswers(answers, state.steps).some((a) => a.question === asked) ? asked : undefined;
}

function commandAnswer(taskId, answer, note, variant) {
  const { factory } = loadFactory(ROOT);
  const dir = recordsFor(factory, taskId, variant);
  const state = parseRecord(readIf(path.join(dir, 'run.json')));
  const asked = askedOfFounder(state) ?? askedByStop(state);
  if (asked) {
    if (answer !== 'revise' || !note?.trim()) throw new Error(`${taskId} waits for an answer, not an approval; answer with: pnpm factory revise ${taskId} "<your decision>" (the reviewers read it too). It asks: ${asked}`);
    const file = path.join(dir, 'founder-answers.json');
    const earlier = JSON.parse(readIf(file) ?? '[]');
    writeFileSync(file, `${JSON.stringify([...earlier, { question: asked, note: note.trim(), at: new Date().toISOString() }], null, 2)}\n`);
    console.log(`${taskId}: answer saved; run 'pnpm factory run ${taskId}' to continue`);
    return 0;
  }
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
    const python = await resolvePython(run, [ROOT, mainCheckout()]);
    const problem = pythonVersionProblem((await run(python, ['--version'])).stdout, readIf(path.join(ROOT, '.python-version')));
    if (problem) problems.push(problem);
  } catch (e) {
    problems.push(e.message);
  }
  // the runner's setup makes each worktree's Python with uv (FD-003)
  if ((runner.setupCommands ?? []).some((c) => /^uv\s/.test(c)) && (await run('uv', ['--version'])).code !== 0) problems.push("uv: not found; the runner's setup creates each worktree's .venv with it (https://docs.astral.sh/uv/)");
  // every push runs CI locally in Docker, and the pre-push hook refuses one without it (FD-012)
  if (!(await dockerRuns(sys))) problems.push('docker: not running; the pre-push hook runs CI locally in Docker and refuses a push without it (start Docker Desktop)');
  const ssh = await run('ssh', ['-T', '-o', 'BatchMode=yes', '-o', 'ConnectTimeout=10', 'git@github.com']);
  const sshLogin = /Hi ([\w-]+)!/.exec(`${ssh.stdout}${ssh.stderr}`)?.[1];
  if (sshLogin && founders.includes(sshLogin)) console.log(`note: an SSH key here authenticates as ${sshLogin}; an agent program could push branches as that account, though not approve or merge`);
  console.log(problems.length ? problems.join('\n') : 'factory doctor OK');
  return problems.length ? 1 : 0;
}

/**
 * Whether the founder has already answered what a run waits for or stopped at, so only starting it again is left
 * (FD-018). `plan` is founder-plan.json when it answers the plan that waits.
 */
const isAnswered = (state, answers, plan) => (state.resume?.stage === 'plan' ? Boolean(plan) : askedOfFounder(state) ? !unansweredQuestion(state, answers) : mayGoOn(state, answers));

/**
 * What a run is waiting for or why it stopped, its cost so far and its grades, from its run record. `answers` are the
 * founder's in founder-answers.json, and `plan` the answer to the plan that waits.
 */
export function pendingSummary(taskId, state, scores = [], lock = undefined, { answers = [], plan } = {}) {
  const steps = state.steps ?? [];
  const latest = steps.at(-1);
  const waiting = pendingLaunch(state);
  const recorded = waiting && steps.some((s) => s.stage === waiting.stage && JSON.stringify(s.usage) === JSON.stringify(waiting.usage));
  const cost = [...ownCosts([...steps, ...(waiting && !recorded ? [waiting] : [])]), ...ownCosts(scores)].reduce((sum, c) => sum + c, 0);
  const grades = scores.filter((s) => s.label).map((s) => `${s.scorer} ${s.label}`).join(', ');
  let status;
  let next = '';
  const gate = String(state.resume?.gate ?? '');
  if (lock?.live) {
    status = `running since ${lock.startedAt ?? 'unknown'} (process ${lock.pid ?? 'unknown'}), last step ${latest?.stage ?? 'none yet'}`;
    next = ` (to pause it: pnpm factory stop ${taskId})`;
  } else if (latest?.stage === 'end') status = 'done';
  else if (state.resume && latest?.outcome === 'waiting') {
    status = `waiting at ${state.resume.stage}: ${latest.reason ?? 'for the founder'}`;
    if (gate.startsWith('machine problem')) next = ` (after fixing the machine: pnpm factory run ${taskId})`;
    else if (gate === STOPPED) next = ` (to continue: pnpm factory run ${taskId})`;
    else if (askedOfFounder(state)) next = ` (answer: pnpm factory revise ${taskId} "<your decision>", then pnpm factory run ${taskId})`;
    else if (gate.startsWith('provider outage')) next = ` (when the provider is back: pnpm factory run ${taskId})`;
    else if (state.resume.stage === 'plan') next = ` (answer: pnpm factory approve ${taskId}, or pnpm factory revise ${taskId} "<what to change>")`;
  } else if (!state.resume && askedByStop(state)) {
    status = `stopped at ${latest.stage}: ${latest.reason}`;
    next = ` (to go on: pnpm factory revise ${taskId} "<your decision>", then pnpm factory run ${taskId})`;
  } else {
    status = `interrupted after ${latest?.stage ?? 'its start'}`;
    next = ` (to continue: pnpm factory run ${taskId})`;
  }
  if (!lock?.live && status !== 'done' && isAnswered(state, answers, plan)) next = ` (your answer is saved: pnpm factory run ${taskId})`;
  // the founder can open the builder's session and take over, but never while the run itself is using it (T0-151)
  const session = lock?.live || status === 'done' ? undefined : steps.findLast((s) => s.session?.id)?.session.id;
  const takeOver = session ? `; builder session ${session} (to take over, in the task's worktree: claude --resume ${session})` : '';
  // phase and command are the same facts for the watch page (T0-155): the state in one word, the command bare
  const phase = lock?.live ? 'running' : status === 'done' ? 'done' : status.startsWith('waiting') ? 'waiting' : status.startsWith('stopped') ? 'stopped' : 'interrupted';
  const command = /^ \((?:[^:]*: )?(.*)\)$/.exec(next)?.[1] ?? '';
  return { taskId, done: status === 'done', phase, status, command, session, line: `${taskId}: ${status}${next}; cost $${cost.toFixed(2)}${grades ? `; grades: ${grades}` : ''}${takeOver}` };
}

/** The founder's saved answers in a run's record, as pendingSummary takes them; one to an earlier plan is left out. */
export function savedAnswers(recordDir) {
  const plan = parseRecord(readIf(path.join(recordDir, 'founder-plan.json')));
  return { answers: parseRecord(readIf(path.join(recordDir, 'founder-answers.json'))) ?? [], plan: plan?.planHash === sha256(readIf(path.join(recordDir, 'plan.md')) ?? '') ? plan : undefined };
}

function commandPending() {
  const { factory } = loadFactory(ROOT);
  const dir = runsDir(factory);
  const runs = existsSync(dir) ? readdirSync(dir).filter((id) => existsSync(path.join(dir, id, 'run.json'))) : [];
  const open = runs
    .map((id) => pendingSummary(id, JSON.parse(readFileSync(path.join(dir, id, 'run.json'), 'utf8')), JSON.parse(readIf(path.join(dir, id, 'scores.json')) ?? '[]'), readLock(dir, id), savedAnswers(path.join(dir, id))))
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

/** A task or spike id the factory runs, such as T0-027 or S-001; an external action (X-001) is not one (T0-162). */
export const isTaskId = (id) => /^(T[0-9A-Z]+|S)-\d{3}$/.test(id ?? '');

/** `--bench <variant>` among a command's arguments, and the arguments left. */
export function benchFlag(args) {
  const at = args.indexOf('--bench');
  if (at < 0) return { variant: undefined, rest: args };
  if (!args[at + 1]) throw new Error('--bench needs a variant name, such as --bench lean-prompts');
  return { variant: args[at + 1], rest: [...args.slice(0, at), ...args.slice(at + 2)] };
}

async function main([command, taskId, ...all]) {
  const detach = command === 'run' && all.includes('--detach');
  const args = detach ? all.filter((a) => a !== '--detach') : all;
  const { variant, rest } = benchFlag(args);
  if (isLaunched(process.env) && ['run', 'approve', 'revise'].includes(command)) throw new Error(`an agent that a script launched does not ${command} a factory run; the founder does (factory/decisions/FD-001.md, item 9)`);
  if (command === 'doctor') return commandDoctor();
  if (command === 'pending') return commandPending();
  if (!isTaskId(taskId)) throw new Error('usage: pnpm factory run|wait|stop|approve|revise <task-id> [note] [--bench <variant>], pnpm factory pending, or pnpm factory doctor');
  if (detach && variant) throw new Error('--detach is for a task\'s run, not a benchmark replay');
  if (detach) return commandDetach(taskId, args);
  if (command === 'run') return commandRun(taskId, variant);
  if (command === 'wait') return commandWait(taskId);
  if (command === 'stop') return commandStop(taskId, variant);
  if (command === 'approve') return commandAnswer(taskId, 'approved', undefined, variant);
  if (command === 'revise') return commandAnswer(taskId, 'revise', rest.join(' '), variant);
  throw new Error(`unknown command '${command}'`);
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  main(process.argv.slice(2)).then(
    (code) => process.exit(code),
    (e) => {
      console.error(`factory: ${withLockHelp(e.message)}`);
      process.exit(1);
    },
  );
}
