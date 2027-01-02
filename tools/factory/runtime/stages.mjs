// The deterministic stages (factory/stages/verify.md, publish.md, merge.md, handoff.md) and the founder gates.
// No agent decides any of these outcomes: each reads exit codes and what GitHub reports for one exact commit.
// `sys` runs commands: sys.run(command, args, {cwd, env}) -> {code, stdout, stderr}; sys.shell(line, {cwd}) for
// gate commands; tests pass a stub.
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parse } from 'yaml';
import { decidePath } from '../../agent-guard/policy.mjs';
import { readGates } from '../../catalogue.mjs';
import { latestRuns } from '../merge-gate.mjs';
import { founderFiles, taskFile } from './codeowners.mjs';
import { endOf, MachineProblem } from './processes.mjs';

export const VERIFY_JOBS = ['tools-gate', 'docs-gate', 'workspace-gate', 'harness-gate'];

/** The gates verify runs: `when` includes pr, status exists, and a CI job that needs no pull request. `catalogue` is { gates }. */
export function verifyGates(catalogue) {
  return catalogue.gates.filter((g) => g.when.includes('pr') && g.status === 'exists' && VERIFY_JOBS.includes(g.ci_job));
}

/** The gate command that runs every test there is; its steps are STEPS in tools/test/run-tests.mjs. */
export const ALL_TESTS = 'pnpm test';

/**
 * Whether `pnpm test` already runs everything a gate's command runs, so verify does not run it a second time (FD-018):
 * a part of the Vitest projects, their coverage floors, or test files under tests/ but the Stryker proof. It is what
 * `in_pnpm_test` in tools/check_gates.py accepts for a CI job (FD-015).
 */
export function inAllTests(command) {
  if (/^pnpm (test:coverage$|test -- )/.test(command)) return true;
  const files = /^node --test ((?:\S+ ?)+)$/.exec(command)?.[1].trim().split(' ') ?? [];
  return files.length > 0 && files.every((f) => /^tests\/\S+\.test\.mjs$/.test(f) && !f.endsWith('/stryker.test.mjs'));
}

// a gate CI runs on a pull request into main only when the change touches what it reads (.github/workflows/ci.yml, FD-014)
const ON_A_CHANGE = { 'pnpm factory:mutate': 'pnpm factory:mutate --since origin/main' };

const NEEDS_MORE = /\b(FILE|TITLE|NAME)\b|--staged|^\.github\//;

/** How a failed gate reads to the implementer: what failed, how to fix its cause (factory/DECISIONS.md FD-007), its output. */
export const failureText = (r) => `${r.id} (${r.command}) exited ${r.code}\n${r.fix ? `fix: ${r.fix}\n` : ''}${r.fullLog ? `all of its output: ${r.fullLog}\n` : ''}${r.log}`;

const LOG_LENGTH = 4000;

/**
 * A gate's output as the run record keeps it: the end of both streams. A test runner names what failed at the end of
 * stdout, and warnings on stderr pushed that out when the two were cut as one text (FD-022, run T0-173).
 */
export function logOf({ stdout = '', stderr = '' }) {
  const errors = Math.min(stderr.length, Math.max(LOG_LENGTH / 2, LOG_LENGTH - stdout.length));
  return stdout.slice(errors - LOG_LENGTH) + stderr.slice(-errors);
}

/** A gate's log, and the file with all it printed when it failed and the log is only a part; a later pass leaves it (FD-022). */
function keepLog(recordDir, id, out) {
  const { code, stdout = '', stderr = '' } = out;
  const log = logOf(out);
  if (code === 0 || stdout.length + stderr.length <= LOG_LENGTH) return { log };
  const fullLog = path.join(recordDir, `failed-${id}.log`);
  writeFileSync(fullLog, `${stdout}\n--- stderr ---\n${stderr}`);
  return { log, fullLog };
}

/** The gates anyone can run on a checkout (tools/factory/gate.mjs): verify's, and the pull-request job's that need no pull request. */
export function localGates(catalogue) {
  const jobs = [...VERIFY_JOBS, 'pr-checks'];
  return catalogue.gates.filter((g) => g.when.includes('pr') && g.status === 'exists' && jobs.includes(g.ci_job) && !NEEDS_MORE.test(g.command));
}

/**
 * Why a failed gate says nothing about the change, or null: the shell could not start its command. Only the shell's own
 * first words count; a tool that a script inside the gate cannot find may be the change's doing.
 */
export function cannotStart({ code, stdout = '', stderr = '', notStarted }) {
  if (notStarted) return stderr.trim() || 'it could not be started';
  if (stdout.trim()) return null;
  const first = stderr.trim().split(/\r?\n/)[0] ?? '';
  const cmd = /^('.*' is not recognized as an internal or external command|The system cannot find the (path|file) specified\.)/;
  return cmd.test(first) || (code === 127 && /^(\/bin\/)?sh: /.test(first)) ? first : null;
}

// the gate whose tests start containers: while Docker is off it fails whatever the change does (FD-019)
const NEEDS_DOCKER = /^pnpm test:int\b/;

/**
 * Whether Docker answers. Some versions of its command exit 0 without an answer when Docker is off, and one that hangs
 * would hold the run, so it takes a version number within 30 seconds (FD-019).
 */
export async function dockerRuns(sys) {
  const out = await sys.run('docker', ['info', '--format', '{{.ServerVersion}}'], { timeoutMs: 30_000 });
  return out.code === 0 && out.stdout.trim() !== '';
}

/** Why a gate that failed in verify says nothing about the change, or null: cannotStart, or Docker is off (FD-019). */
async function notTheChange(sys, command, out) {
  if (out.code === 0) return null;
  const why = cannotStart(out);
  if (why || !NEEDS_DOCKER.test(command)) return why;
  return (await dockerRuns(sys)) ? null : 'Docker is not running (start Docker Desktop)';
}

/** The outcome of a stage this machine, not the change, kept from finishing: the run pauses (runtime/engine.mjs). */
export const machineProblem = (reason, more = {}) => ({ outcome: 'waiting', reason: `machine problem: ${reason}`, ...more });

/** Whether a task's status on main says there is no work left to do on it. */
export const isFinished = (status) => ['done', 'retired'].includes(status);

export const isSha = (text) => /^[0-9a-f]{40}$/.test(text);

/** The pause when a worktree's head cannot be read: it was removed, not changed. */
export const worktreeGone = (more) => machineProblem('the worktree is missing or is not a git worktree', more);

/** A gate command with `python3` replaced by the interpreter that has the tools' dependencies. */
export const withPython = (command, python) => (python && /^python3\s/.test(command) ? `"${python}" ${command.slice(8)}` : command);

const head = async (sys, cwd) => (await sys.run('git', ['rev-parse', 'HEAD'], { cwd })).stdout.trim();

/** What git prints, for a read that decides what the run does next: a failed one is not an empty answer (R-DESIGN-008). */
async function mustRead(sys, cwd, what, args) {
  const out = await sys.run('git', args, { cwd });
  if (out.code !== 0) throw new MachineProblem(`git could not read ${what}: ${endOf(out.stderr)}`);
  return out.stdout;
}

const FETCH = ['-c', 'credential.helper=', '-c', 'credential.helper=!gh auth git-credential', 'fetch', 'origin', 'main'];
const LOCK_RETRIES = 3;
const LOCK_WAIT_MS = 2000;

/**
 * Fetches main; a failure pauses the run. Every worktree shares origin/main, so another run that fetches at the same
 * moment holds its lock: the fetch waits a moment and tries again (FD-001 item 5). LC_ALL keeps git's words English.
 */
async function fetchMain(sys, { cwd, ghEnv }) {
  for (let retries = 0; ; retries += 1) {
    const out = await sys.run('git', FETCH, { cwd, env: { ...ghEnv, LC_ALL: 'C' } });
    if (out.code === 0) return;
    const why = String(out.stderr ?? '');
    if (retries === LOCK_RETRIES || !/cannot lock ref/.test(why)) throw new MachineProblem(`main could not be fetched from GitHub: ${endOf(why)}`);
    await sys.sleep(LOCK_WAIT_MS);
  }
}

/** The commit the branch and main last shared. Main going on after it is not the change's doing (FD-018). */
const forkPoint = async (sys, cwd) => (await mustRead(sys, cwd, 'where the branch left main', ['merge-base', 'origin/main', 'HEAD'])).trim();

/** The task's status on the newest main: a run can last hours, and the founder may retire its task meanwhile (FD-001 item 5). */
export async function taskStatusOnMain(sys, { cwd, ghEnv, taskId }) {
  await fetchMain(sys, { cwd, ghEnv });
  const row = await mustRead(sys, cwd, `the row of ${taskId} on main`, ['show', `origin/main:${taskFile(taskId)}`]);
  let status;
  try {
    status = parse(row)?.status;
  } catch {
    status = undefined;
  }
  if (typeof status !== 'string') throw new MachineProblem(`the row of ${taskId} on main has no status that can be read`);
  return status;
}

/** The files the task branch changes against main. */
export async function changedFiles(sys, cwd) {
  const out = await mustRead(sys, cwd, 'the changed files', ['diff', '--name-only', '--no-renames', 'origin/main...HEAD']);
  return out.split(/\r?\n/).filter(Boolean);
}

const ONLY_IDS = /^\s*(?:[A-Z]{2,4}-\d{3}[\s,]*)+$/;

/**
 * The requirement ids in the `Req:` trailers of the branch's own commits, oldest first and each once. The squash
 * commit takes its message from the pull request body, so the body must carry them (G-002). They are looked for where
 * tools/check_commit.py looks, in the last paragraph, because git's own trailer rules find none under a line of prose.
 * A list also goes on over the next line after a comma, when that line holds only ids: G-001 does not read that line,
 * so G-002 is the first to refuse an unknown id there.
 */
export async function requirementIds(sys, cwd) {
  const messages = await mustRead(sys, cwd, "the commits' Req trailers", ['log', '--no-merges', '--reverse', '--format=%B%x00', 'origin/main..HEAD']);
  const trailers = messages.split('\0').flatMap((message) => {
    const text = message.split(/\r?\n/).filter((line) => !line.startsWith('#')).join('\n').trim();
    const paragraphs = text.split(/\n\s*\n/);
    let goesOn = false;
    return paragraphs.length < 2 ? [] : paragraphs.at(-1).split('\n').filter((line) => {
      const ofReq = /^\s*Req: /.test(line) || (goesOn && ONLY_IDS.test(line));
      goesOn = ofReq && /,\s*$/.test(line);
      return ofReq;
    });
  });
  return [...new Set(trailers.join('\n').match(/\b[A-Z]{2,4}-\d{3}\b/g) ?? [])];
}

/** The task branch's diff against main, which the reviewers judge. */
export const changeDiff = (sys, cwd) => mustRead(sys, cwd, 'the diff against main', ['diff', 'origin/main...HEAD']);

/** The worktree's uncommitted changes, every untracked file included. */
export const worktreeStatus = (sys, cwd) => mustRead(sys, cwd, 'the uncommitted changes', ['status', '--porcelain', '--untracked-files=all']);

/** A hash of the content of every changed and untracked file. */
export async function worktreeDigest(sys, cwd) {
  const out = await mustRead(sys, cwd, 'the changed and untracked files', ['ls-files', '--modified', '--others', '--exclude-standard', '-z']);
  const hash = createHash('sha256');
  for (const f of out.split('\0').filter(Boolean).sort()) hash.update(`${f}\0${existsSync(path.join(cwd, f)) ? readFileSync(path.join(cwd, f)).toString('base64') : '-'}\0`);
  return hash.digest('hex');
}

async function showFile(sys, cwd, ref, file) {
  const out = await sys.run('git', ['show', `${ref}:${file}`], { cwd });
  return out.code === 0 ? out.stdout : undefined;
}

/** The changed files that need the founder (factory/DECISIONS.md item 8), judged with main's CODEOWNERS. */
export async function filesForFounder(sys, cwd, taskId, changed) {
  const codeowners = await mustRead(sys, cwd, "main's CODEOWNERS", ['show', 'origin/main:.github/CODEOWNERS']);
  const tasks = taskFile(taskId);
  const [tasksBase, tasksHead] = changed.includes(tasks) ? [await showFile(sys, cwd, 'origin/main', tasks), await showFile(sys, cwd, 'HEAD', tasks)] : [];
  return founderFiles({ changed, codeowners, taskId, tasksBase, tasksHead });
}

/**
 * The edits a plan needs that only the founder can make, so founder_plan asks for them before any code is written
 * (FD-001; runs T0-015 and T0-021 each stopped in implement for one): a file the agent guard refuses to an agent, and
 * an owner for a new file G-069 wants owned. The check is the one of `root`, the checkout that runs the factory: the
 * worktree may be older than it.
 */
export async function editsByHand(sys, { root, cwd, python, files }) {
  const out = await sys.run(python, ['-I', path.join(root, 'tools/check_codeowners_gates.py'), '--planned', '--root', cwd], { cwd, input: `${files.join('\n')}\n` });
  if (out.code !== 0) throw new MachineProblem(`tools/check_codeowners_gates.py could not read the planned files: ${endOf(out.stderr)}`);
  const refused = files.filter((f) => decidePath(f)?.decision === 'ask');
  return [...refused.map((f) => `your change to ${f}`), ...out.stdout.split(/\r?\n/).filter(Boolean).map((f) => `an owner for ${f} in .github/CODEOWNERS (G-069)`)];
}

// the checks of CI's pull-request job (.github/workflows/ci.yml pr-checks) that verify runs too (T0-152), by gate id
export const PULL_REQUEST_CHECKS = ['G-002', 'G-001', 'G-065', 'G-063'];

/**
 * CI's pull-request job, run before the push on the title, body and branch publish will send (T0-152): the title,
 * body and branch (G-002), every commit message on the branch (G-001), the money, sign-in and security scope (G-065)
 * and the accepted ADRs (G-063). One result per gate, in the shape verify records. CI checks G-063 on the merge with
 * main; here the branch is compared with the commit it left main at, so an entry main has added to an append-only record
 * since then is not read as one the change removed (FD-018; run T0-030 stopped twice for it).
 */
export async function pullRequestChecks(sys, { cwd, recordDir, python, pullRequest }) {
  const py = python ?? 'python3';
  const bodyFile = path.join(recordDir, 'pr-draft-body.md');
  const pathsFile = path.join(recordDir, 'pr-draft-paths.txt');
  writeFileSync(bodyFile, pullRequest.body);
  writeFileSync(pathsFile, `${(await changedFiles(sys, cwd)).join('\n')}\n`);
  const result = (id, args, out) => {
    const why = out.code === 0 ? null : cannotStart(out);
    return { id, command: [py, ...args].join(' '), code: out.code, ...keepLog(recordDir, id, out), ...(why ? { cannotStart: why } : {}) };
  };
  const tool = async (id, args) => result(id, args, await sys.run(py, args, { cwd }));
  const results = [await tool('G-002', ['-I', 'tools/check_commit.py', '--pr-title', pullRequest.title, '--pr-body', bodyFile, '--branch', pullRequest.branch, '--pr-base', 'main', '--paths', pathsFile])];
  const commits = (await mustRead(sys, cwd, "the branch's commits", ['rev-list', '--no-merges', 'origin/main..HEAD'])).split(/\r?\n/).filter(Boolean);
  const each = [];
  for (const [i, commit] of commits.entries()) {
    const message = path.join(recordDir, `pr-draft-commit-${i}.txt`);
    const paths = path.join(recordDir, `pr-draft-commit-${i}-paths.txt`);
    writeFileSync(message, await mustRead(sys, cwd, `the message of ${commit}`, ['log', '-1', '--format=%B', commit]));
    writeFileSync(paths, await mustRead(sys, cwd, `the files of ${commit}`, ['diff-tree', '--no-commit-id', '--name-only', '-r', commit]));
    const args = ['-I', 'tools/check_commit.py', '--message', message, '--paths', paths, '--branch', pullRequest.branch];
    each.push({ commit, args, out: await sys.run(py, args, { cwd }) });
  }
  const worst = each.find((e) => e.out.code !== 0);
  const messages = { code: worst?.out.code ?? 0, stdout: each.map((e) => `commit ${e.commit}\n${e.out.stdout ?? ''}`).join(''), stderr: each.map((e) => e.out.stderr ?? '').join(''), notStarted: each.some((e) => e.out.notStarted) };
  results.push(result('G-001', ['-I', 'tools/check_commit.py', '--message', '<each commit>'], messages));
  results.push(await tool('G-065', ['-I', 'tools/check_pr_scope.py', '--base', 'origin/main', '--pr-body', bodyFile]));
  results.push(await tool('G-063', ['-I', 'tools/check_adr_immutable.py', '--base', await forkPoint(sys, cwd)]));
  return results;
}

/**
 * The commit `gateId` last passed on in this run, from the last verify.json, or undefined (FD-020). A round during which
 * the head moved is no proof: its gates may have run on another commit than the one it names.
 */
function lastPassedOn(recordDir, gateId) {
  try {
    const { sha, results, movedTo } = JSON.parse(readFileSync(path.join(recordDir, 'verify.json'), 'utf8'));
    return isSha(sha) && movedTo === undefined && results.find((r) => r.id === gateId)?.code === 0 ? sha : undefined;
  } catch {
    return undefined;
  }
}

/** The command verify runs for a gate: one that can skip a change it does not read is told what to compare with (FD-020). */
function commandOf(gate, recordDir) {
  const command = ON_A_CHANGE[gate.command];
  if (!command) return gate.command;
  const passedOn = lastPassedOn(recordDir, gate.id);
  return passedOn ? `${command} --since ${passedOn}` : command;
}

/**
 * verify: runs every verify gate on the head commit and records each exit code. A failure counts against the change only
 * if every gate could start and the worktree was still whole afterwards; otherwise the run pauses. With `pullRequest`
 * (count => { title, body, branch }), it also runs CI's pull-request job on what publish will send (T0-152). With `main`
 * ({ ghEnv, identity }), a branch that conflicts with the newest main is dealt with first, before anyone judges a commit
 * that could not be merged (FD-018). Gates whose tests `pnpm test` runs are not run again: their result names it.
 */
export async function verify(sys, { cwd, recordDir, python, pullRequest, main }) {
  let sha = await head(sys, cwd);
  if (!isSha(sha)) return worktreeGone();
  const conflict = main && (await conflictWithMain(sys, { cwd, ...main, sha }));
  if (conflict && conflict.kind !== 'behind') return conflict;
  if (conflict) sha = conflict.sha;
  let gates;
  try {
    gates = verifyGates(readGates(cwd));
  } catch (error) {
    return machineProblem(`the worktree's gate catalogue cannot be read: ${error.message}`);
  }
  const all = gates.find((g) => g.command === ALL_TESTS);
  const results = [];
  for (const g of gates) {
    if (all && inAllTests(g.command)) continue;
    const command = withPython(commandOf(g, recordDir), python);
    const started = Date.now();
    const out = await sys.shell(command, { cwd });
    const why = await notTheChange(sys, command, out);
    results.push({ id: g.id, command, code: out.code, seconds: Math.round((Date.now() - started) / 1000), ...keepLog(recordDir, g.id, out), ...(g.fix ? { fix: g.fix } : {}), ...(why ? { cannotStart: why } : {}) });
  }
  // recorded beside the gate that ran their tests, so the judges see every gate; a failure is that gate's alone (FD-018)
  const tests = results.find((r) => r.id === all?.id);
  if (tests) results.push(...gates.filter((g) => inAllTests(g.command)).map((g) => ({ id: g.id, command: g.command, code: tests.code, ranIn: tests.id })));
  if (pullRequest) results.push(...(await pullRequestChecks(sys, { cwd, recordDir, python, pullRequest: await pullRequest(gates.length + PULL_REQUEST_CHECKS.length) })));
  const after = await head(sys, cwd);
  const moved = after !== sha;
  writeFileSync(path.join(recordDir, 'verify.json'), `${JSON.stringify({ sha, ...(moved ? { movedTo: after || 'unreadable' } : {}), results }, null, 2)}\n`);
  if (moved) return machineProblem(`the worktree changed while verify ran: its head was ${sha} and is now ${after || 'unreadable'}`);
  const failed = results.filter((r) => r.code !== 0 && !r.ranIn);
  if (failed.length) {
    const status = await mustRead(sys, cwd, 'the uncommitted changes', ['status', '--porcelain', '--untracked-files=no']);
    const deleted = status.split(/\r?\n/).filter((l) => /^(.D|D.) /.test(l)).map((l) => l.slice(3));
    if (deleted.length) return machineProblem(`${deleted.length} tracked file(s) disappeared from the worktree while verify ran, ${deleted[0]} first`);
    const broken = results.find((r) => r.cannotStart);
    if (broken) return machineProblem(`gate ${broken.id} could not start (${broken.command}): ${broken.cannotStart}`);
  }
  return failed.length
    ? { outcome: 'fail', sha, reason: `gates failed: ${failed.map((r) => r.id).join(', ')}`, log: failed.map(failureText).join('\n\n') }
    : { outcome: 'pass', sha, gates: results.length };
}

/**
 * verify's result when the implement step that made `sha` already passed verify's checks on it (FD-003), or
 * undefined. The checks are deterministic and verify.json holds their record for that commit, so running them again
 * on the same commit would prove nothing new.
 */
export function checkedBefore(history, sha) {
  const checked = history.findLast((h) => h.stage === 'implement')?.checked;
  return isSha(sha) && checked?.sha === sha ? { outcome: 'pass', sha, gates: checked.gates, reused: 'implement passed these checks on this commit' } : undefined;
}

const UNREACHABLE = /^(fatal|error): (unable to access|RPC failed|the remote end hung up|authentication failed|could not read (username|password))/im;
// GitHub's answer to a token that was replaced after git read it (FD-021)
const LOGIN_REFUSED = /^fatal: authentication failed/im;
// the pre-push hook's own line that it found no Python to run its checks with: the worktree's setup, not the change
// (.githooks/pre-push; runs T0-027 3b0d94ed and S-001, FD-003)
const HOOK_CANNOT_RUN = /^pre-push: python3 is not installed/m;
// the pre-push hook's line that Docker is down, so CI cannot run locally: the machine, not the change (FD-012)
const NO_DOCKER = /^pre-push: Docker is not running/m;

const APPEND_ONLY = 'docs/testing/VERIFICATION_LOG.md';

/**
 * Finishes a started merge of main whose only conflict is the verification log, or returns undefined to leave it to the
 * builder (FD-018). Every change appends an entry to that log, so two of them always conflict there, and the answer is
 * always the same: main's text, then the branch's own entries. Only when both sides purely appended is it that simple.
 * A merge that was cut off after the log was settled is only committed. A commit the hooks refuse is the change's to
 * fix, so it is returned as { refused } for the builder.
 */
async function mergeLog(sys, { cwd, files, identity }) {
  if (!identity || files.length !== 1 || files[0] !== APPEND_ONLY) return undefined;
  const as = [['user.name', identity.name], ['user.email', identity.email], ...(identity.signingKey ? [['user.signingkey', identity.signingKey], ['gpg.format', 'ssh'], ['commit.gpgsign', 'true']] : [])].flatMap(([key, value]) => ['-c', `${key}=${value}`]);
  const commit = async () => {
    const out = await sys.run('git', [...as, 'commit', '--no-edit'], { cwd });
    if (out.code !== 0) return { refused: `${out.stdout}${out.stderr}`.trim().slice(-3000) };
    return { outcome: 'fail', kind: 'behind', sha: await head(sys, cwd), reason: `the runtime merged main into the branch and kept both sides' entries in ${APPEND_ONLY}; the merge is checked again` };
  };
  if (!(await mustRead(sys, cwd, 'the unresolved files of the merge', ['ls-files', '-u'])).trim()) return commit();
  const side = (n) => mustRead(sys, cwd, `the ${n === 1 ? 'shared' : n === 2 ? 'branch' : 'main'} text of ${APPEND_ONLY}`, ['show', `:${n}:${APPEND_ONLY}`]);
  const [shared, ours, theirs] = [await side(1), await side(2), await side(3)];
  if (![shared, ours, theirs].every((text) => text.endsWith('\n')) || ![ours, theirs].every((text) => text.startsWith(shared))) return undefined;
  writeFileSync(path.join(cwd, APPEND_ONLY), theirs + ours.slice(shared.length));
  await mustRead(sys, cwd, `the settled ${APPEND_ONLY}`, ['add', '--', APPEND_ONLY]);
  return commit();
}

/**
 * Whether the head merges into the newest main. When it does not, the runtime starts that merge in the worktree and
 * stops at the conflicts, and the run goes back to implement to resolve them and commit the merge: a pull request
 * that conflicts gets no CI, so waiting for its checks would wait for nothing (factory/decisions/FD-010.md item 5).
 * A main that cannot be fetched pauses the run: an old one would say nothing about the newest. A caller that has just
 * fetched it passes `fetched`, so its other reads and this one see the same main. Returns undefined when
 * it merges, or the stage's result. With the agent account's `identity`, a conflict in the verification log alone is
 * settled here, and the result is a branch that was behind main and is not any more (FD-018).
 */
export async function conflictWithMain(sys, { cwd, ghEnv, sha, identity, fetched = false }) {
  try {
    if (!fetched) await fetchMain(sys, { cwd, ghEnv });
  } catch (e) {
    if (!(e instanceof MachineProblem)) throw e;
    return machineProblem(e.message, { sha });
  }
  const tree = await sys.run('git', ['merge-tree', '--write-tree', '--name-only', '--no-messages', 'origin/main', 'HEAD'], { cwd });
  if (tree.code === 0) return undefined;
  if (tree.code !== 1) return machineProblem(`git merge-tree could not compare the branch with main: ${endOf(tree.stderr)}`, { sha });
  const files = tree.stdout.split(/\r?\n/).slice(1).filter(Boolean);
  const merging = await sys.run('git', ['merge', '--no-edit', 'origin/main'], { cwd });
  // git refuses to start when local changes or untracked files are in the way; then nothing is left to resolve (FD-010)
  if ((await sys.run('git', ['rev-parse', '-q', '--verify', 'MERGE_HEAD'], { cwd })).code !== 0)
    return machineProblem(`the branch conflicts with main in ${files.join(', ')}, and git could not start merging main into the worktree: ${endOf(`${merging.stdout}${merging.stderr}`)}`, { sha });
  const merged = await mergeLog(sys, { cwd, files, identity });
  if (merged?.kind) return merged;
  if (merged) return { outcome: 'fail', kind: 'conflict', sha, files, reason: `the runtime merged main into the branch and settled ${APPEND_ONLY}, but git refused the merge commit. Fix what it names, git add it and git commit to finish the merge: ${merged.refused}` };
  return {
    outcome: 'fail',
    kind: 'conflict',
    sha,
    files,
    reason: `the branch conflicts with main in ${files.join(', ') || 'files git did not name'}. The runtime started merging origin/main into the worktree: resolve the conflict markers in those files, keeping what both sides meant, then git add them and git commit to finish the merge. Never rebase: the branch may already be pushed.`,
  };
}

/**
 * publish: pushes as the agent account, opens or updates the pull request, and waits for CI on the head. GitHub being
 * out of reach, a pull request it does not open, or checks that never finish pause the run; they are not the change's.
 * The pre-push hook's local CI reads the title and body from CI_LOCAL_PR_TEXT: before the first push no pull request
 * has them, and it judged the last commit's message instead (FD-018; run T0-030's first push was refused for it).
 */
export async function publish(sys, { cwd, recordDir, branch, title, body, ghEnv, identity, repo, checksTimeoutMs, draft = false }) {
  const sha = await head(sys, cwd);
  if (!isSha(sha)) return worktreeGone();
  const conflict = await conflictWithMain(sys, { cwd, ghEnv, identity, sha });
  if (conflict) return conflict;
  const bodyFile = path.join(recordDir, 'pr-body.md');
  writeFileSync(bodyFile, body);
  const textFile = path.join(recordDir, 'pr-text.json');
  writeFileSync(textFile, `${JSON.stringify({ title, body }, null, 2)}\n`);
  const found = await sys.run('gh', ['pr', 'list', '--repo', repo, '--head', branch, '--state', 'open', '--json', 'number', '--jq', '.[0].number // empty'], { cwd, env: ghEnv });
  let number = Number(found.stdout.trim()) || 0;
  if (number) await sys.run('gh', ['pr', 'edit', String(number), '--repo', repo, '--title', title, '--body-file', bodyFile], { cwd, env: ghEnv });
  const pushed = () => sys.run('git', ['-c', 'credential.helper=', '-c', 'credential.helper=!gh auth git-credential', 'push', '-u', 'origin', `HEAD:refs/heads/${branch}`], { cwd, env: { ...ghEnv, CI_LOCAL_PR_TEXT: textFile } });
  let push = await pushed();
  // the hook runs for minutes, in which the token can be replaced; a second push takes the new one, and the hook does not
  // repeat local CI on a commit that passed it (FD-021)
  if (push.code !== 0 && LOGIN_REFUSED.test(push.stderr)) push = await pushed();
  if (push.code !== 0 && UNREACHABLE.test(push.stderr)) return machineProblem(`the push did not reach GitHub: ${endOf(push.stderr)}`, { sha });
  if (push.code !== 0 && HOOK_CANNOT_RUN.test(push.stderr)) return machineProblem("the pre-push hook found no Python in the worktree; run the runner's setup (uv venv and uv pip install -r tools/requirements.txt) in it", { sha });
  if (push.code !== 0 && NO_DOCKER.test(push.stderr)) return machineProblem('the pre-push hook needs Docker to run CI locally, and Docker is not running; start Docker Desktop', { sha });
  if (push.code !== 0) return { outcome: 'fail', sha, reason: 'the push was refused', log: push.stderr };
  if (!number) {
    // a spike's pull request is a draft, which GitHub will not merge or queue (factory/DECISIONS.md, FD-001 item 11)
    const made = await sys.run('gh', ['pr', 'create', '--repo', repo, '--base', 'main', '--head', branch, ...(draft ? ['--draft'] : []), '--title', title, '--body-file', bodyFile], { cwd, env: ghEnv });
    if (made.code !== 0) return machineProblem(`the pull request could not be opened: ${endOf(made.stderr)}`, { sha });
    number = Number(/\/pull\/(\d+)/.exec(made.stdout)?.[1]);
  }
  const checks = await waitForChecks(sys, { cwd, env: ghEnv, repo, sha, pr: number, timeoutMs: checksTimeoutMs, conflict: () => conflictWithMain(sys, { cwd, ghEnv, identity, sha }) });
  writeFileSync(path.join(recordDir, 'publish.json'), `${JSON.stringify({ pr: number, sha, checks }, null, 2)}\n`);
  // main moved while the checks ran, and the pull request now conflicts with it (FD-010 item 5)
  const conflicted = checks.find((c) => c.name === 'conflict');
  if (conflicted) return { ...conflicted.result, pr: number };
  if (checks.some((c) => c.name === 'timeout')) return machineProblem(`the checks on ${sha} did not finish in time`, { sha, pr: number });
  const bad = checks.filter((c) => !['success', 'skipped', 'neutral'].includes(c.conclusion));
  if (!checks.some((c) => c.name === 'gates' && c.conclusion === 'success')) bad.push({ name: 'gates', conclusion: 'not success' });
  return bad.length ? { outcome: 'fail', sha, pr: number, reason: `checks not green on ${sha}: ${bad.map((c) => `${c.name} ${c.conclusion}`).join(', ')}` } : { outcome: 'pass', sha, pr: number };
}

/**
 * Waits until no workflow run for `sha` is queued or in progress, a `gates` check run exists, and the newest check run
 * of every name has completed; then returns those newest runs. `gates` needs every other job, so it appears last, and
 * a run cancelled by a later one on the same commit leaves a failed `gates` until the later run's `gates` exists.
 */
export async function waitForChecks(sys, { cwd, env, repo, sha, pr, conflict, pollMs = 20000, timeoutMs = 3600000 }) {
  const until = Date.now() + timeoutMs;
  for (;;) {
    // GitHub runs no CI on a pull request that conflicts with main, so its checks would never come (FD-010 item 5).
    // Its answer can be stale just after a push, so `conflict` confirms it in git; when git says the head merges, the
    // wait goes on.
    if (pr && conflict && (await sys.run('gh', ['pr', 'view', String(pr), '--repo', repo, '--json', 'mergeable', '--jq', '.mergeable'], { cwd, env })).stdout.trim() === 'CONFLICTING') {
      const found = await conflict();
      if (found) return [{ name: 'conflict', status: 'completed', conclusion: 'action_required', result: found }];
    }
    const out = await sys.run('gh', ['api', '--paginate', `repos/${repo}/commits/${sha}/check-runs?per_page=100`, '--jq', '.check_runs[] | {id, name, status, conclusion}'], { cwd, env });
    const runs = latestRuns(out.code === 0 ? out.stdout.split(/\r?\n/).filter(Boolean).map((l) => JSON.parse(l)) : []);
    const active = await sys.run('gh', ['run', 'list', '--repo', repo, '--commit', sha, '--json', 'status', '--jq', '[.[] | select(.status != "completed")] | length'], { cwd, env });
    const busy = active.code !== 0 || Number(active.stdout.trim()) !== 0;
    if (!busy && runs.some((r) => r.name === 'gates') && runs.every((r) => r.status === 'completed')) return runs;
    if (Date.now() > until) return [...runs, { name: 'timeout', status: 'completed', conclusion: 'timed_out' }];
    await sys.sleep(pollMs);
  }
}

/** The verdict comment merge-gate.mjs requires: one line per judgement stage, each for the same commit. */
export function verdictComment(sha, verdicts, runId) {
  return [`Factory verdicts for ${sha} (run ${runId})`, '', ...['audit-tests', 'review', 'e2e'].map((s) => `${s}: VERDICT: ${verdicts[s]} ${sha}`)].join('\n');
}

/**
 * merge: lands the reviewed commit through the factory-merge workflow, or, when the founder approved at
 * founder_merge, confirms the founder merged it. Never merges from this machine. A spike is never merged: its stage
 * only confirms the reviewed commit is the head and its pull request is still open, and records that (T0-162).
 * A pull request that is already merged passes at once, unless the worktree holds commits it may not: the clean-up
 * after the run would delete them. On a task that is done or retired on main by now, nothing else is landed and
 * nothing goes back to implement: the run waits (FD-001 item 5).
 */
export async function merge(sys, { cwd, recordDir, repo, ghEnv, identity, pr, sha, branch, verdicts, runId, taskId, founderApproved, queueTimeoutMs, spike = false }) {
  const current = await head(sys, cwd);
  if (!isSha(current)) return worktreeGone();
  if (!spike) {
    const pull = await prState(sys, { cwd, env: ghEnv, repo, pr });
    if (!pull.readable) return machineProblem(`pull request #${pr} could not be read from GitHub`, { sha, pr });
    if (pull.mergeCommit) {
      const held = [sha, pull.head].includes(current) || (await sys.run('git', ['merge-base', '--is-ancestor', current, pull.head], { cwd })).code === 0;
      if (!held) return record(recordDir, { outcome: 'waiting', reason: `pull request #${pr} is merged, but the worktree's head ${current} holds commits it may not, and ending the run would delete them; keep what you need on another branch, move the worktree back to ${sha}, then run it again` });
      return record(recordDir, { outcome: 'pass', sha, mergeCommit: pull.mergeCommit, by: founderApproved ? 'founder' : 'already merged', ...(pull.head && pull.head !== sha ? { mergedHead: pull.head } : {}) });
    }
    const over = await waitIfFinished(sys, { cwd, recordDir, repo, ghEnv, taskId, pr });
    if (over) return over;
  } else if (current !== sha) {
    const taskStatus = await taskStatusOnMain(sys, { cwd, ghEnv, taskId });
    if (isFinished(taskStatus)) return record(recordDir, { outcome: 'waiting', reason: `${taskId} is ${taskStatus} on main, and the worktree's head is ${current}, not the reviewed ${sha}; move it back, then run it again` });
  }
  if (current !== sha) return record(recordDir, { outcome: 'fail', reason: `the head is ${current}, not the reviewed ${sha}` });
  if (spike) {
    const state = await prState(sys, { cwd, env: ghEnv, repo, pr });
    if (!state.readable) return machineProblem(`spike pull request #${pr} could not be read from GitHub`, { sha, pr });
    if (state.mergeCommit) return record(recordDir, { outcome: 'waiting', reason: `spike pull request #${pr} was merged as ${state.mergeCommit}, but a spike must never be merged; the founder decides what to do with it` });
    if (state.state !== 'OPEN') return record(recordDir, { outcome: 'waiting', reason: `spike pull request #${pr} is closed, so the founder has nothing to decide from; reopen it, or close the spike by hand` });
    return record(recordDir, { outcome: 'pass', sha, pr, spike: true });
  }
  if (founderApproved) return record(recordDir, { outcome: 'waiting', reason: 'founder_merge' });
  const ports = { cwd, recordDir, repo, ghEnv, identity, pr, sha, branch, taskId };
  const wait = { cwd, env: ghEnv, repo, pr, ...(queueTimeoutMs !== undefined ? { timeoutMs: queueTimeoutMs } : {}) };
  // a run that resumes while its pull request is already in the merge queue only waits for it (T0-154)
  if ((await queueState(sys, wait)).queued) return queueOutcome(sys, ports, await waitForQueue(sys, wait));
  // main moved after publish: factory-merge could not queue a pull request that conflicts with it (FD-010 item 5)
  const conflict = await conflictWithMain(sys, { cwd, ghEnv, identity, sha, fetched: true });
  if (conflict) return record(recordDir, conflict);
  const comment = verdictComment(sha, verdicts, runId);
  await sys.run('gh', ['pr', 'comment', String(pr), '--repo', repo, '--body', comment], { cwd, env: ghEnv });
  const started = new Date().toISOString();
  const dispatch = await sys.run('gh', ['workflow', 'run', 'factory-merge.yml', '--repo', repo, '--ref', 'main', '-f', `pr=${pr}`, '-f', `sha=${sha}`], { cwd, env: ghEnv });
  if (dispatch.code !== 0) return record(recordDir, { outcome: 'waiting', reason: `factory-merge could not be dispatched: ${dispatch.stderr.trim()}` });
  const run = await waitForWorkflow(sys, { cwd, env: ghEnv, repo, since: started });
  const state = await prState(sys, { cwd, env: ghEnv, repo, pr });
  if (state.mergeCommit) return record(recordDir, { outcome: 'pass', sha, mergeCommit: state.mergeCommit, by: 'factory-merge', run: run.url });
  const { kind, detail } = mergeResult(run.log);
  if (kind === 'queued') return queueOutcome(sys, ports, await waitForQueue(sys, wait), run.url);
  if (kind === 'behind') return updateFromMain(sys, ports, 'the branch was behind main', run.url);
  if (kind === 'commit') return (await waitIfFinished(sys, ports)) ?? record(recordDir, { outcome: 'fail', reason: `factory-merge did not land ${sha}: ${detail}`, log: run.log, run: run.url });
  return record(recordDir, { outcome: 'waiting', reason: `factory-merge did not land ${sha} (${kind ?? run.conclusion}): ${detail ?? 'see the workflow run'}`, run: run.url });
}

/** The wait of a task that is done or retired on main while its pull request is not merged, or undefined to go on (FD-001 item 5). */
async function waitIfFinished(sys, { cwd, recordDir, repo, ghEnv, taskId, pr }) {
  const status = await taskStatusOnMain(sys, { cwd, ghEnv, taskId });
  if (!isFinished(status)) return undefined;
  const { state = 'unknown' } = await prState(sys, { cwd, env: ghEnv, repo, pr });
  return record(recordDir, { outcome: 'waiting', reason: `${taskId} is ${status} on main, but its pull request #${pr} is not merged (${state.toLowerCase()}), so the run dispatches nothing. To keep it unmerged, close it, or take it out of the merge queue if it is there; run it again if the pull request merges, or set the task back to planned to go on` });
}

async function updateFromMain(sys, { cwd, recordDir, repo, ghEnv, identity, pr, sha, branch, taskId }, why, url) {
  // the workflow or the queue may have taken an hour, long enough for the founder to retire the task (FD-001 item 5)
  const over = await waitIfFinished(sys, { cwd, recordDir, repo, ghEnv, taskId, pr });
  if (over) return over;
  const update = await sys.run('gh', ['api', '-X', 'PUT', `repos/${repo}/pulls/${pr}/update-branch`, '-f', `expected_head_sha=${sha}`], { cwd, env: ghEnv });
  // GitHub cannot update a branch that conflicts with main: the run goes back to implement to merge it (FD-010 item 5)
  if (update.code !== 0 && /merge conflict/i.test(update.stderr)) {
    const conflict = await conflictWithMain(sys, { cwd, ghEnv, identity, sha });
    if (conflict) return record(recordDir, { ...conflict, ...(url ? { run: url } : {}) });
  }
  if (update.code !== 0) return record(recordDir, { outcome: 'waiting', reason: `${why}, and the branch could not be updated from main: ${update.stderr.trim()}` });
  const updated = await newHead(sys, { cwd, env: ghEnv, repo, pr, from: sha });
  if (!updated) return record(recordDir, { outcome: 'waiting', reason: `GitHub accepted the branch update, but the head is still ${sha}` });
  const fetch = await sys.run('git', ['-c', 'credential.helper=', '-c', 'credential.helper=!gh auth git-credential', 'fetch', 'origin', branch], { cwd, env: ghEnv });
  const move = fetch.code === 0 ? await sys.run('git', ['merge', '--ff-only', updated], { cwd }) : fetch;
  if (move.code !== 0 || (await head(sys, cwd)) !== updated) return record(recordDir, { outcome: 'waiting', reason: `the worktree could not move to the updated head ${updated}: ${move.stderr.trim()}` });
  return record(recordDir, { outcome: 'fail', kind: 'behind', reason: `${why}; GitHub merged main into it as ${updated}, which is checked again`, ...(url ? { run: url } : {}) });
}

// the pull request's state and its place in main's merge queue (T0-154)
const QUEUE_QUERY = 'query($owner: String!, $name: String!, $number: Int!) { repository(owner: $owner, name: $name) { pullRequest(number: $number) { state mergeCommit { oid } mergeQueueEntry { state position } } } }';

async function queueState(sys, { cwd, env, repo, pr }) {
  const [owner, name] = repo.split('/');
  const out = await sys.run('gh', ['api', 'graphql', '-f', `query=${QUEUE_QUERY}`, '-f', `owner=${owner}`, '-f', `name=${name}`, '-F', `number=${pr}`], { cwd, env });
  let pull;
  try {
    pull = out.code === 0 ? JSON.parse(out.stdout)?.data?.repository?.pullRequest : undefined;
  } catch {
    pull = undefined;
  }
  if (!pull) return { known: false, queued: false };
  return { known: true, queued: Boolean(pull.mergeQueueEntry), mergeCommit: pull.state === 'MERGED' ? pull.mergeCommit?.oid : undefined };
}

async function waitForQueue(sys, { cwd, env, repo, pr, pollMs = 15000, timeoutMs = 3600000 }) {
  const until = Date.now() + timeoutMs;
  for (;;) {
    const q = await queueState(sys, { cwd, env, repo, pr });
    if (q.mergeCommit) return { merged: q.mergeCommit };
    if (q.known && !q.queued) return { dropped: true };
    if (Date.now() >= until) return { waiting: true };
    await sys.sleep(pollMs);
  }
}

function queueOutcome(sys, ports, waited, url) {
  const { recordDir, sha } = ports;
  if (waited.merged) return record(recordDir, { outcome: 'pass', sha, mergeCommit: waited.merged, by: 'merge-queue', ...(url ? { run: url } : {}) });
  if (waited.dropped) return updateFromMain(sys, ports, 'it was dropped from the merge queue: the gates failed on it on top of main', url);
  return record(recordDir, { outcome: 'waiting', reason: `${sha} is still in the merge queue; pnpm factory run waits for it again`, ...(url ? { run: url } : {}) });
}

async function newHead(sys, { cwd, env, repo, pr, from, pollMs = 5000, timeoutMs = 300000 }) {
  const until = Date.now() + timeoutMs;
  for (;;) {
    const out = await sys.run('gh', ['api', `repos/${repo}/pulls/${pr}`, '--jq', '.head.sha'], { cwd, env });
    const sha = out.stdout.trim();
    if (out.code === 0 && /^[0-9a-f]{40}$/.test(sha) && sha !== from) return sha;
    if (Date.now() > until) return undefined;
    await sys.sleep(pollMs);
  }
}

/** The last FACTORY-MERGE-RESULT line in a workflow log: its kind and detail. */
export function mergeResult(log) {
  const lines = [...(log ?? '').matchAll(/FACTORY-MERGE-RESULT: (\S+) ?(.*)$/gm)];
  const last = lines.at(-1);
  return last ? { kind: last[1], detail: last[2].trim() } : { kind: undefined, detail: undefined };
}

function record(recordDir, result) {
  writeFileSync(path.join(recordDir, 'merge.json'), `${JSON.stringify(result, null, 2)}\n`);
  return result;
}

async function prState(sys, { cwd, env, repo, pr }) {
  const out = await sys.run('gh', ['pr', 'view', String(pr), '--repo', repo, '--json', 'state,mergeCommit,reviews,headRefOid'], { cwd, env });
  const data = out.code === 0 ? JSON.parse(out.stdout) : {};
  return { readable: out.code === 0, state: data.state, mergeCommit: data.mergeCommit?.oid, reviews: data.reviews ?? [], head: data.headRefOid };
}

async function waitForWorkflow(sys, { cwd, env, repo, since, pollMs = 10000, timeoutMs = 1800000 }) {
  const until = Date.now() + timeoutMs;
  for (;;) {
    const out = await sys.run('gh', ['run', 'list', '--repo', repo, '--workflow', 'factory-merge.yml', '--limit', '5', '--json', 'databaseId,createdAt,status,conclusion,url'], { cwd, env });
    const run = (out.code === 0 ? JSON.parse(out.stdout) : []).find((r) => r.createdAt >= since);
    if (run?.status === 'completed') {
      const log = await sys.run('gh', ['run', 'view', String(run.databaseId), '--repo', repo, '--log'], { cwd, env });
      return { ...run, log: log.stdout.slice(-4000) };
    }
    if (Date.now() > until) return { conclusion: 'timed_out', url: run?.url, log: '' };
    await sys.sleep(pollMs);
  }
}

/**
 * founder_merge: opens when a changed file needs the founder. The founder answers on GitHub: merging the pull
 * request approves, a change request on the head commit asks for a revision; anything else waits.
 */
export async function founderMergeGate(sys, { cwd, repo, ghEnv, identity, taskId, pr, founders, spike = false }) {
  // a spike is never merged, so there is no merge for the founder to approve (T0-162)
  if (spike) return { opened: false };
  const changed = await changedFiles(sys, cwd);
  const files = await filesForFounder(sys, cwd, taskId, changed);
  if (!files.length) return { opened: false };
  const state = await prState(sys, { cwd, env: ghEnv, repo, pr });
  if (state.mergeCommit) return { opened: true, answer: 'approved', files };
  // a done or retired task has no work to go back to; merge() then says why the run waits (FD-001 item 5)
  if (isFinished(await taskStatusOnMain(sys, { cwd, ghEnv, taskId }))) return { opened: false };
  const asked = state.reviews.filter((r) => founders.includes(r.author?.login) && r.state === 'CHANGES_REQUESTED' && r.commit?.oid === state.head);
  if (asked.length) return { opened: true, answer: 'revise', note: asked.at(-1).body, files };
  // the founder cannot merge a pull request that conflicts with main, so the run resolves it first (FD-010 item 5);
  // the note says it is the runtime's, not the founder's
  const conflict = await conflictWithMain(sys, { cwd, ghEnv, identity, sha: state.head, fetched: true });
  if (conflict?.kind) return { opened: true, answer: 'revise', kind: conflict.kind, note: `not the founder's answer: ${conflict.reason}`, files };
  return { opened: true, answer: 'waiting', files };
}

/**
 * The provider that really reviewed a change, from the review step: a review that fell back to another harness
 * during an outage ran on that harness's provider, not the one the pull request body named.
 */
export function reviewProviders(steps, harnesses) {
  const of = (stage) => harnesses[steps.findLast((s) => s.stage === stage && s.outcome === 'pass')?.harness]?.provider;
  return { reviewer: of('review'), fallback: steps.some((s) => s.fallback) };
}

/**
 * The pull request body with its Reviewed-by line set to the provider that really reviewed, the line CI compares
 * with Built-by (tools/check_pr_scope.py). A `human` value, the founder's own review, is never replaced.
 */
export function withReviewers(body, { reviewer }) {
  if (!reviewer) return String(body);
  return String(body).replace(/^Reviewed-by: (?!human\s*$).*$/im, `Reviewed-by: ${reviewer}`);
}

/**
 * founder_plan: opens when the plan will change a file that needs the founder (`needFounder`), has an open question,
 * needs an edit only the founder can make (`byHand`), or has no passing review of exactly this plan (`review`, what
 * plan-review.json holds). The wait names each, and what the review said: a pass helps the founder decide and never
 * decides for them (FD-024). The founder answers with `pnpm factory approve|revise <task>`, which records the plan's
 * hash so an answer cannot carry over to a different plan.
 */
export function founderPlanGate({ plan, planHash, review, needFounder = [], byHand = [], answerFile }) {
  const reviewed = review?.planHash === planHash;
  const passed = reviewed && review.verdict === 'PASS';
  const why = [
    ...(byHand.length ? [`commit these to the branch yourself before you approve, because no agent may: ${byHand.join('; ')}`] : []),
    ...(plan.openQuestions.length ? [`answer its ${plan.openQuestions.length} open question(s)`] : []),
    ...(needFounder.length ? [`it changes ${needFounder.length} file(s) that need your approval`] : []),
    ...(passed ? [] : [(reviewed && review.reason) || 'nobody reviewed this plan']),
  ];
  if (!why.length) return { opened: false };
  const answer = existsSync(answerFile) ? JSON.parse(readFileSync(answerFile, 'utf8')) : null;
  if (answer?.planHash === planHash && ['approved', 'revise'].includes(answer.answer)) return { opened: true, answer: answer.answer, note: answer.note };
  return { opened: true, answer: 'waiting', note: [...why, ...(passed ? ['the plan review found no gap (see plan-review.md)'] : [])].join('; ') };
}

const holdsFile = (dir) => readdirSync(dir, { withFileTypes: true }).some((e) => (e.isDirectory() ? holdsFile(path.join(dir, e.name)) : !e.isSymbolicLink()));

/**
 * Removes the folders and links git leaves on Windows after it removed a worktree, because it does not follow pnpm's
 * links there (FD-020). A folder that still holds a file is kept. Returns why it was kept, or undefined.
 */
function clearLeftovers(dir) {
  try {
    if (!existsSync(dir)) return undefined;
    if (holdsFile(dir)) return `git removed the worktree, but ${dir} still holds files; look at them, then delete the folder`;
    rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    return undefined;
  } catch (error) {
    return `git removed the worktree, but the empty folder ${dir} could not be deleted: ${error.message}; delete it by hand`;
  }
}

/**
 * After a run whose handoff passed, removes what the run left (T0-145): the task's worktree, its local branch and the
 * branch on GitHub, which the runtime pushed. The merge is done, so each step that fails is reported and the others go
 * on; nothing is undone. `git worktree remove` refuses a worktree with uncommitted or untracked work, which is then
 * kept for the founder to look at. Nothing is removed while the worktree or the branch holds a commit that is in none
 * of `landed`, the reviewed and the merged head: a commit made after the merge stage would be lost (FD-001 item 5).
 * The branch on GitHub gets the same check, because a commit may have been pushed to it from another clone.
 * GitHub answers 422 for a branch that is already gone, which counts as removed.
 * Returns { removed: [what went], problems: [what did not, and how to remove it by hand] }.
 */
export async function cleanUp(sys, { root, dir, branch, repo, ghEnv, keepRemote = false, landed }) {
  const removed = [];
  const problems = [];
  const why = (out) => String(out.stderr || out.stdout).trim().split(/\r?\n/)[0];
  await sys.run('git', ['worktree', 'unlock', dir], { cwd: root });
  const held = await notLanded(sys, { root, dir, branch, landed });
  if (held) return { removed, problems: [`nothing was removed: ${held}; keep what you need on another branch, then run git worktree remove ${dir}, git branch -D ${branch}${keepRemote ? '' : ` and git push origin --delete ${branch}`}`] };
  const worktree = await sys.run('git', ['worktree', 'remove', dir], { cwd: root });
  const left = worktree.code === 0 ? clearLeftovers(dir) : undefined;
  if (worktree.code === 0) removed.push(`worktree ${dir}`);
  if (left) problems.push(left);
  if (worktree.code !== 0) problems.push(`the worktree ${dir} was kept: ${why(worktree)}; look at what is left in it, then run git worktree remove --force ${dir}`);
  const local = await sys.run('git', ['branch', '-D', branch], { cwd: root });
  if (local.code === 0) removed.push(`local branch ${branch}`);
  else problems.push(`the local branch ${branch} was kept: ${why(local)}; delete it with git branch -D ${branch}`);
  // a spike's branch on GitHub holds its evidence and its draft pull request, for the founder's decision (T0-162)
  if (keepRemote) return { removed, problems, kept: [`remote branch ${branch}: it holds the spike's evidence and its draft pull request`] };
  const onGitHub = await sys.run('gh', ['api', `repos/${repo}/git/ref/heads/${branch}`, '--jq', '.object.sha'], { cwd: root, env: ghEnv });
  if (onGitHub.code !== 0 && /HTTP 404/.test(`${onGitHub.stderr}${onGitHub.stdout}`)) return { removed: [...removed, `remote branch ${branch}`], problems };
  const at = String(onGitHub.stdout ?? '').trim();
  const unsafe = onGitHub.code !== 0 || !isSha(at) ? `GitHub could not say where it is: ${why(onGitHub)}` : (await isLanded(sys, root, at, landed)) ? undefined : `it is at ${at}, which holds commits that may not be merged`;
  if (unsafe) return { removed, problems: [...problems, `the branch ${branch} on GitHub was kept: ${unsafe}; look at its commits, then delete it with git push origin --delete ${branch}`] };
  const remote = await sys.run('gh', ['api', '-X', 'DELETE', `repos/${repo}/git/refs/heads/${branch}`], { cwd: root, env: ghEnv });
  if (remote.code === 0 || /Reference does not exist|HTTP 422/.test(`${remote.stderr}${remote.stdout}`)) removed.push(`remote branch ${branch}`);
  else problems.push(`the branch ${branch} on GitHub was kept: ${why(remote)}; delete it with git push origin --delete ${branch}`);
  return { removed, problems };
}

/** Whether a commit is one of `landed` or an ancestor of one; a merged head may never have been fetched here (FD-001 item 5). */
async function isLanded(sys, root, at, landed = []) {
  for (const commit of landed.filter(Boolean)) if (at === commit || (await sys.run('git', ['merge-base', '--is-ancestor', at, commit], { cwd: root })).code === 0) return true;
  return false;
}

/** Why the worktree's head or the local branch may hold a commit that is in none of `landed`, or undefined (FD-001 item 5). */
async function notLanded(sys, { root, dir, branch, landed }) {
  for (const [what, cwd, ref] of [
    [`the worktree ${dir}`, dir, 'HEAD'],
    [`the local branch ${branch}`, root, `refs/heads/${branch}`],
  ]) {
    const read = await sys.run('git', ['rev-parse', '--verify', ref], { cwd });
    const at = String(read.stdout ?? '').trim();
    if (read.code !== 0 || !isSha(at)) return `git could not read where ${what} is`;
    if (!(await isLanded(sys, root, at, landed))) return `${what} is at ${at}, which holds commits that may not be merged`;
  }
  return undefined;
}

/** cleanUp() for a run that reached `end`, the only status after a merge; a run that stopped or waits keeps everything. */
export async function cleanUpAfterRun(sys, status, where) {
  return status === 'end' ? cleanUp(sys, where) : undefined;
}

export async function handoff(sys, { cwd, recordDir, python, mergeCommit, sha, mergedHead, taskId, spike }) {
  if (!isSha(await head(sys, cwd))) return worktreeGone();
  const next = await sys.run(python ?? 'python3', ['-I', 'tools/tasks/next.py'], { cwd });
  const outcome = spike
    ? `Spike: draft pull request #${spike.pr} is never merged, and its branch ${spike.branch} is kept on GitHub. The founder decides from its report; a documentation pull request records the decision and marks ${taskId} done (factory/DECISIONS.md, FD-001 item 11).`
    : `Merged as ${mergeCommit}.${mergedHead ? ` The pull request was merged at ${mergedHead}, not at ${sha}, the commit the factory checked: look at the commits between them.` : ''}`;
  const text = [
    `# Handoff: ${taskId}`,
    '',
    outcome,
    '',
    'Definition of Done: `pnpm factory done` does not exist yet (T0-096); the founder checks the task against docs/testing/DEFINITION_OF_DONE.md.',
    '',
    `Next task: ${next.stdout.trim().split(/\r?\n/)[0] ?? 'unknown'}`,
  ].join('\n');
  writeFileSync(path.join(recordDir, 'handoff.md'), `${text}\n`);
  return { outcome: 'pass', ...(spike ? { spike: true } : { mergeCommit }) };
}
