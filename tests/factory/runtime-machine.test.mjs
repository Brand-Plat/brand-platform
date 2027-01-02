// T0-095: the factory's runtime on this machine: gates that cannot start, processes, the run lock, stopping and the
// clean-up after a merge (T0-145). They start real git and real processes, which is slow, so they are a file of their own
// beside runtime.test.mjs: node --test runs files at once (FD-018).
import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { parse, stringify } from 'yaml';
import { readGates } from '../../tools/catalogue.mjs';
import { gatesOfJob, pickGates } from '../../tools/factory/gate.mjs';
import { askedOfFounder, titleProblems, loadFactory, pendingSummary, openRecord, prepareWorktree, run, runStart, shell, unansweredQuestion } from '../../tools/factory/run.mjs';
import { INTERRUPTED, STOPPED } from '../../tools/factory/runtime/engine.mjs';
import { runProcess } from '../../tools/factory/runtime/harness.mjs';
import { askToStop, processAlive, readLock, takeLock } from '../../tools/factory/runtime/lock.mjs';
import { resolvePython } from '../../tools/factory/runtime/python.mjs';
import { cannotStart, cleanUpAfterRun, conflictWithMain, localGates, publish, verify, verifyGates } from '../../tools/factory/runtime/stages.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SHA = 'a'.repeat(40);
const OTHER = 'b'.repeat(40);

describe('machine problems, the run lock and stopping', () => {
  const temp = (t) => {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'factory-recovery-'));
    t.after(() => {
      // a process whose id a test wrote to <name>.pid ends with the test even when an assertion failed before the
      // runtime stopped it; on Windows ending a child does not end the children it started (factory/DECISIONS.md FD-001)
      for (const name of readdirSync(dir).filter((n) => n.endsWith('.pid'))) {
        const pid = Number(readFileSync(path.join(dir, name), 'utf8'));
        if (pid && processAlive(pid)) process.kill(pid);
      }
      rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    });
    return dir;
  };
  const CATALOGUE = 'gates:\n  - {id: G-901, when: [pr], status: exists, ci_job: docs-gate, command: one}\n  - {id: G-902, when: [pr], status: exists, ci_job: docs-gate, command: two}\n';
  const putGates = (dir, text) => {
    rmSync(path.join(dir, 'docs/testing/gates'), { recursive: true, force: true });
    mkdirSync(path.join(dir, 'docs/testing/gates'), { recursive: true });
    for (const g of parse(text).gates) writeFileSync(path.join(dir, `docs/testing/gates/${g.id}.yaml`), stringify(g));
  };
  async function verifyWith(dir, { heads = [SHA], status = '', statusCode = 0, gates = {} }) {
    mkdirSync(path.join(dir, 'docs/testing'), { recursive: true });
    putGates(dir, CATALOGUE);
    const answers = [...heads];
    const sys = {
      run: async (cmd, args) => (args[0] === 'rev-parse' ? { code: 0, stdout: `${answers.length > 1 ? answers.shift() : answers[0]}\n`, stderr: '' } : { code: statusCode, stdout: status, stderr: statusCode ? 'fatal: index file corrupt\n' : '' }),
      shell: async (line) => ({ code: 0, stdout: '', stderr: '', ...gates[line] }),
    };
    return verify(sys, { cwd: dir, recordDir: path.join(dir, 'record'), python: 'python' });
  }

  it('verify blames the change only when its gates could start and the worktree stayed whole', async (t) => {
    const dir = temp(t);
    mkdirSync(path.join(dir, 'record'));
    const red = { one: { code: 1, stdout: 'ERROR: a broken link' } };
    const real = await verifyWith(dir, { gates: red });
    assert.deepEqual([real.outcome, real.reason.includes('G-901')], ['fail', true], 'a real gate failure still goes to implement');
    assert.equal((await verifyWith(dir, { gates: red, status: ' M docs/a.md\n' })).outcome, 'fail', 'a file a gate rewrote is not a lost file');

    const noCatalogue = path.join(dir, 'empty');
    mkdirSync(noCatalogue);
    const sys = { run: async () => ({ code: 0, stdout: `${SHA}\n`, stderr: '' }) };
    assert.equal((await verify(sys, { cwd: noCatalogue, recordDir: noCatalogue, python: 'p' })).outcome, 'waiting', 'half the worktree is gone');

    const paused = async (input, why) => {
      const result = await verifyWith(dir, input);
      assert.equal(result.outcome, 'waiting', String(why));
      assert.match(result.reason, why);
    };
    await paused({ heads: [''] }, /^machine problem: the worktree is missing or is not a git worktree/);
    await paused({ heads: [SHA, ''], gates: red }, /its head was a{40} and is now unreadable/);
    await paused({ heads: [SHA, OTHER] }, /is now b{40}/);
    await paused({ gates: red, status: ' D .agents/hooks.json\n D factory/factory.yaml\n' }, /2 tracked file\(s\) disappeared .*\.agents\/hooks\.json first/);
    await assert.rejects(verifyWith(dir, { gates: red, statusCode: 128 }), { name: 'MachineProblem', message: /index file corrupt/ }, 'whether files are lost is not known');
    await paused({ gates: { ...red, two: { code: 1, stderr: `'"python"' is not recognized as an internal or external command,\r\noperable program or batch file.` } } }, /gate G-902 could not start \(two\): '"python"' is not recognized/);
  });

  it('integration tests that fail while Docker is off pause the run, and count against the change while it runs (FD-019)', async (t) => {
    const dir = temp(t);
    mkdirSync(path.join(dir, 'record'));
    putGates(dir, 'gates:\n  - {id: G-901, when: [pr], status: exists, ci_job: harness-gate, command: pnpm test:int}\n  - {id: G-902, when: [pr], status: exists, ci_job: harness-gate, command: pnpm test:e2e}\n');
    const on = { code: 0, stdout: '29.10.2\n', stderr: '' };
    const attempt = async ({ docker, failing }) => {
      const asked = [];
      const sys = {
        run: async (cmd, args, options) => {
          asked.push({ cmd, options });
          if (cmd === 'docker') return docker;
          return { code: 0, stdout: `${SHA}\n`, stderr: '' };
        },
        shell: async (line) => ({ code: line === failing ? 1 : 0, stdout: 'a test failed', stderr: '' }),
      };
      return { ...(await verify(sys, { cwd: dir, recordDir: path.join(dir, 'record'), python: 'python' })), askedDocker: asked.find((a) => a.cmd === 'docker') };
    };
    const off = { code: 1, stdout: '\n', stderr: 'error during connect' };
    for (const docker of [off, { ...off, code: 0 }]) {
      const paused = await attempt({ docker, failing: 'pnpm test:int' });
      assert.equal(paused.outcome, 'waiting', `docker info exits ${docker.code}`);
      assert.match(paused.reason, /^machine problem: gate G-901 could not start \(pnpm test:int\): Docker is not running/);
      assert.ok(paused.askedDocker.options.timeoutMs > 0, 'a Docker that hangs does not hold the run');
    }
    assert.equal((await attempt({ docker: on, failing: 'pnpm test:int' })).outcome, 'fail', 'Docker runs, so the failure is the change\'s');
    assert.equal((await attempt({ docker: off, failing: 'pnpm test:e2e' })).outcome, 'fail', 'the browser tests need no Docker');
    assert.deepEqual([(await attempt({ docker: off })).outcome, (await attempt({ docker: off })).askedDocker], ['pass', undefined], 'Docker is asked only after a failure');
  });

  it('a failed gate tells the implementer how to fix its cause (FD-007)', async (t) => {
    const dir = temp(t);
    mkdirSync(path.join(dir, 'record'));
    mkdirSync(path.join(dir, 'docs/testing'), { recursive: true });
    const sys = {
      run: async () => ({ code: 0, stdout: `${SHA}\n`, stderr: '' }),
      shell: async (line) => (line === 'one' ? { code: 1, stdout: 'ERROR: a broken link', stderr: '' } : { code: 0, stdout: '', stderr: '' }),
    };
    putGates(dir, CATALOGUE.replace('command: one}', 'command: one, fix: Fix the link in the document the message names.}'));
    const failed = await verify(sys, { cwd: dir, recordDir: path.join(dir, 'record'), python: 'python' });
    assert.match(failed.log, /^G-901 \(one\) exited 1\nfix: Fix the link in the document the message names\.\nERROR: a broken link/);
    putGates(dir, CATALOGUE);
    assert.doesNotMatch((await verify(sys, { cwd: dir, recordDir: path.join(dir, 'record'), python: 'python' })).log, /fix:/, 'a gate with no fix adds no empty line');
  });

  // T0-152: verify runs CI's pull-request job too, on the body publish will send, before anything is pushed
  async function verifyPullRequest(dir, { fail = {}, notStarted, gitFails } = {}) {
    mkdirSync(path.join(dir, 'docs/testing'), { recursive: true });
    mkdirSync(path.join(dir, 'record'), { recursive: true });
    putGates(dir, CATALOGUE);
    const calls = [];
    const sys = {
      run: async (cmd, args) => {
        calls.push([cmd, ...args]);
        if (cmd === 'git' && args[0] === gitFails) return { code: 128, stdout: '', stderr: 'fatal: bad object\n' };
        if (args[0] === 'rev-parse') return { code: 0, stdout: `${SHA}\n`, stderr: '' };
        if (args[0] === 'rev-list') return { code: 0, stdout: `${SHA}\n${OTHER}\n`, stderr: '' };
        if (args[0] === 'log') return { code: 0, stdout: 'feat(x): y\n\nTask: T0-001\n', stderr: '' };
        if (args[0] === 'diff-tree' || args[0] === 'diff') return { code: 0, stdout: 'a.md\n', stderr: '' };
        const tool = args.find((a) => a.startsWith('tools/'));
        if (tool && notStarted === tool) return { code: -1, stdout: '', stderr: 'spawn python ENOENT', notStarted: true };
        if (tool && fail[tool]) return { code: 1, stdout: fail[tool], stderr: '' };
        return { code: 0, stdout: '', stderr: '' };
      },
      shell: async () => ({ code: 0, stdout: '', stderr: '' }),
    };
    let asked;
    const pullRequest = async (count) => ((asked = count), { title: 'docs(repo): a title', body: `ran ${count} gates\n\nTask: T0-001\n`, branch: 'docs/t0-001-x' });
    const result = await verify(sys, { cwd: dir, recordDir: path.join(dir, 'record'), python: 'py', pullRequest });
    return { result, calls, asked, record: JSON.parse(readFileSync(path.join(dir, 'record', 'verify.json'), 'utf8')) };
  }

  it("verify runs the pull-request job's checks on the body publish sends, and fails naming them", async (t) => {
    const dir = temp(t);
    const green = await verifyPullRequest(dir);
    assert.equal(green.result.outcome, 'pass');
    assert.deepEqual(green.record.results.map((r) => r.id), ['G-901', 'G-902', 'G-002', 'G-001', 'G-065', 'G-063']);
    assert.equal(green.asked, 6, 'the body names the number of checks verify runs');
    assert.equal(green.result.gates, 6, 'and publish reports the same number');
    assert.equal(readFileSync(path.join(dir, 'record', 'pr-draft-body.md'), 'utf8'), 'ran 6 gates\n\nTask: T0-001\n', 'the checked body is the one the builder gave');
    const title = green.calls.find((c) => c.includes('--pr-title'));
    assert.deepEqual(title.slice(0, 5), ['py', '-I', 'tools/check_commit.py', '--pr-title', 'docs(repo): a title']);
    assert.ok(title.includes('--branch') && title.includes('docs/t0-001-x'));
    assert.equal(green.calls.filter((c) => c.includes('--message')).length, 2, 'every commit message on the branch is checked');
    assert.ok(green.calls.some((c) => c.includes('tools/check_pr_scope.py') && c.includes('origin/main')));
    assert.ok(green.calls.some((c) => c.includes('tools/check_adr_immutable.py')));
    const red = await verifyPullRequest(dir, { fail: { 'tools/check_commit.py': 'ERROR subject is 90 characters; the limit is 72' } });
    assert.equal(red.result.outcome, 'fail');
    assert.match(red.result.reason, /gates failed: G-002, G-001/);
    assert.match(red.result.log, /subject is 90 characters/);
    const scope = await verifyPullRequest(dir, { fail: { 'tools/check_pr_scope.py': 'ERROR tests must merge first' } });
    assert.match(scope.result.reason, /gates failed: G-065$/);
    const broken = await verifyPullRequest(dir, { notStarted: 'tools/check_adr_immutable.py' });
    assert.equal(broken.result.outcome, 'waiting');
    assert.match(broken.result.reason, /gate G-063 could not start/);
  });

  it('a commit that git cannot list or read pauses verify, and never passes as a checked one', async (t) => {
    const dir = temp(t);
    for (const gitFails of ['rev-list', 'log', 'diff-tree']) await assert.rejects(verifyPullRequest(dir, { gitFails }), { name: 'MachineProblem', message: /fatal: bad object/ }, gitFails);
  });

  it('the plan title check runs the real commit checker', async () => {
    const python = await resolvePython(run, [ROOT]);
    assert.deepEqual(await titleProblems(run, python, ROOT, 'T0-001', 'docs(repo): a short title'), []);
    const long = await titleProblems(run, python, ROOT, 'T0-001', `docs(adr): ${'x'.repeat(80)}`);
    assert.ok(long.some((p) => /the limit is 72/.test(p)), long.join('\n'));
    assert.ok((await titleProblems(run, python, ROOT, 'T0-001', 'Not a subject.')).length > 0);
  });

  it('only the shell itself not finding a gate counts as a gate that could not start', async () => {
    assert.ok(cannotStart(await shell('no-such-program-t0134 --check', { cwd: ROOT })), 'the real shell on this machine');
    assert.ok(cannotStart(await shell('"./no-such-dir-t0134/python" -I x.py', { cwd: ROOT })), 'an interpreter whose directory is gone');
    assert.ok(cannotStart(await shell('node -e 0', { cwd: path.join(ROOT, 'no-such-dir-t0134') })), 'a missing working directory');
    assert.equal(cannotStart({ code: 1, stderr: 'The system cannot find the path specified.\r\n' }), 'The system cannot find the path specified.');
    assert.equal(cannotStart({ code: 127, stderr: 'sh: 1: python3: not found' }), 'sh: 1: python3: not found');
    for (const out of [
      { code: 1, stdout: '> brand@ lint\n', stderr: "'biome' is not recognized as an internal or external command," },
      { code: 1, stderr: 'ENOENT: no such file or directory' },
      { code: 1, stderr: 'Error: x\nsh: 1: foo: not found' },
      { code: 1, stdout: 'not ok 1' },
      { code: -1, stderr: 'out of memory' },
    ])
      assert.equal(cannotStart(out), null, JSON.stringify(out));
  });

  it('publish pauses when GitHub cannot be reached, and returns a refused push to implement', async (t) => {
    const dir = temp(t);
    const attempt = (over, extra) => {
      const sys = {
        run: async (cmd, args) => {
          const key = cmd === 'git' ? (args.includes('push') ? 'push' : 'git') : args.slice(0, 2).join(' ');
          const normal = { git: { stdout: `${SHA}\n` }, 'pr list': { stdout: '' }, 'pr create': { stdout: 'https://github.com/o/r/pull/7\n' } };
          return { code: 0, stdout: '', stderr: '', ...normal[key], ...over[key] };
        },
        sleep: async () => {},
      };
      return publish(sys, { cwd: dir, recordDir: dir, branch: 'feat/t0-001-x', title: 't', body: 'b', ghEnv: {}, repo: 'o/r', ...extra });
    };
    const offline = await attempt({ push: { code: 128, stderr: "fatal: unable to access 'https://github.com/o/r/': Could not resolve host: github.com" } });
    assert.equal(offline.outcome, 'waiting');
    assert.match(offline.reason, /^machine problem: the push did not reach GitHub/);
    assert.equal((await attempt({ push: { code: 1, stderr: 'pre-push: pnpm typecheck failed' } })).outcome, 'fail');
    // FD-003: a hook that cannot run is the worktree's setup, not the change, and never costs a return
    const noPython = await attempt({ push: { code: 1, stderr: 'pre-push: python3 is not installed; the branch and documentation checks cannot run\nerror: failed to push some refs' } });
    assert.deepEqual([noPython.outcome, noPython.sha], ['waiting', SHA]);
    assert.match(noPython.reason, /^machine problem: the pre-push hook found no Python in the worktree; run the runner's setup/);
    // FD-012: Docker being down is the machine's, so the run pauses instead of going back to implement
    const noDocker = await attempt({ push: { code: 1, stderr: 'pre-push: Docker is not running, so CI cannot run locally (pnpm ci:local); start Docker Desktop, then push again.\nerror: failed to push some refs' } });
    assert.deepEqual([noDocker.outcome, noDocker.sha], ['waiting', SHA]);
    assert.match(noDocker.reason, /^machine problem: the pre-push hook needs Docker/);
    const hook = await attempt({ push: { code: 1, stderr: "not ok 3 - payment client retries when connection refused\nerror: failed to push some refs to 'https://github.com/o/r'" } });
    assert.equal(hook.outcome, 'fail', "a test's words in the pre-push hook's output are not git's");
    const reset = await attempt({ push: { code: 1, stderr: 'error: RPC failed; curl 55 Send failure: Connection was reset\nfatal: the remote end hung up unexpectedly' } });
    assert.equal(reset.outcome, 'waiting');
    const slow = await attempt({ 'run list': { stdout: '1\n' } }, { checksTimeoutMs: -1 });
    assert.deepEqual([slow.outcome, /did not finish in time/.test(slow.reason)], ['waiting', true]);
    const unopened = await attempt({ 'pr create': { code: 1, stdout: '', stderr: 'HTTP 502' } });
    assert.match(unopened.reason, /^machine problem: the pull request could not be opened: HTTP 502/);
    assert.equal((await attempt({ git: { stdout: '' } })).outcome, 'waiting', 'no worktree');
  });

  it('a branch that conflicts with main goes back to implement with the merge started, before the push and while the checks wait (FD-010 item 5)', async (t) => {
    const dir = temp(t);
    const stub = (over = {}) => ({
      calls: [],
      async run(cmd, args) {
        this.calls.push([cmd, ...args].join(' '));
        const key = cmd === 'git' ? args.find((a) => !a.startsWith('-') && !a.startsWith('credential.helper')) : args.slice(0, 2).join(' ');
        const normal = { 'rev-parse': { stdout: `${SHA}\n` }, 'pr list': { stdout: '' }, 'pr create': { stdout: 'https://github.com/o/r/pull/7\n' }, api: { stdout: '{"id":1,"name":"gates","status":"completed","conclusion":"success"}\n' } };
        return { code: 0, stdout: '', stderr: '', ...normal[key], ...normal[cmd === 'gh' ? args[0] : ''], ...over[key] };
      },
      sleep: async () => {},
    });
    const input = { cwd: dir, recordDir: dir, branch: 'feat/t0-001-x', title: 't', body: 'b', ghEnv: {}, repo: 'o/r' };

    const clean = stub();
    assert.equal((await publish(clean, input)).outcome, 'pass');
    assert.ok(clean.calls.some((c) => c.endsWith('fetch origin main')), 'main is fetched first, so the comparison is with the newest main');
    assert.ok(clean.calls.some((c) => c === 'git merge-tree --write-tree --name-only --no-messages origin/main HEAD'));
    assert.ok(!clean.calls.some((c) => c.startsWith('git merge --no-edit')), 'a branch that merges is left alone');

    const conflicting = stub({ 'merge-tree': { code: 1, stdout: 'abc123\nfactory/DECISIONS.md\ndocs/testing/gates/G-061.yaml\n' } });
    const back = await publish(conflicting, input);
    assert.deepEqual([back.outcome, back.kind, back.files], ['fail', 'conflict', ['factory/DECISIONS.md', 'docs/testing/gates/G-061.yaml']]);
    assert.match(back.reason, /conflicts with main in factory\/DECISIONS\.md, docs\/testing\/gates\/G-061\.yaml.*git commit to finish the merge.*Never rebase/s);
    assert.ok(conflicting.calls.includes('git merge --no-edit origin/main'), 'the runtime starts the merge, so the implementer only resolves it');
    assert.ok(!conflicting.calls.some((c) => c.includes(' push ')), 'a conflicting branch is not pushed: GitHub would run no CI on it');

    // GitHub's answer can lag a push: git says the head merges, so the wait goes on and the checks decide (FD-010)
    const lagging = stub({ 'pr view': { stdout: 'CONFLICTING\n' } });
    const passed = await publish(lagging, { ...input, checksTimeoutMs: 60000 });
    assert.deepEqual([passed.outcome, passed.pr], ['pass', 7], 'a stale CONFLICTING is not a conflict');
    assert.ok(!lagging.calls.some((c) => c.startsWith('git merge --no-edit')));

    // git refusing to start the merge (a local change in the way) leaves nothing to resolve: a machine problem (FD-010)
    const refused = stub({ 'merge-tree': { code: 1, stdout: 'abc\nnotes.md\n' }, merge: { code: 1, stderr: 'error: Your local changes to the following files would be overwritten by merge' } });
    const plainRun = refused.run.bind(refused);
    refused.run = async (cmd, args) => (cmd === 'git' && args.includes('MERGE_HEAD') ? { code: 1, stdout: '', stderr: '' } : plainRun(cmd, args));
    const notStarted = await conflictWithMain(refused, input);
    assert.equal(notStarted.outcome, 'waiting');
    assert.match(notStarted.reason, /^machine problem: the branch conflicts with main in notes\.md, and git could not start merging main into the worktree: error: Your local changes/);

    const broken = await conflictWithMain(stub({ 'merge-tree': { code: 128, stderr: 'fatal: not a valid object name origin/main' } }), input);
    assert.deepEqual([broken.outcome, /^machine problem: git merge-tree/.test(broken.reason)], ['waiting', true], 'git failing is not a conflict');
    const offline = await conflictWithMain(stub({ fetch: { code: 128, stderr: "fatal: unable to access 'https://github.com/o/r/': Could not resolve host" } }), input);
    assert.equal(offline.outcome, 'waiting');
    // any failed fetch would compare the branch with an old main; a lock another run held for a moment is tried again (FD-001 item 5)
    const denied = stub({ fetch: { code: 128, stderr: 'remote: Repository not found.' } });
    const stale = await conflictWithMain(denied, input);
    assert.deepEqual([stale.outcome, /^machine problem: main could not be fetched from GitHub: remote: Repository not found/.test(stale.reason)], ['waiting', true]);
    const fetches = (s) => s.calls.filter((c) => c.endsWith('fetch origin main')).length;
    assert.equal(fetches(denied), 1);
    const LOCKED = { code: 1, stdout: '', stderr: "error: cannot lock ref 'refs/remotes/origin/main': is at b but expected a" };
    const held = stub({ fetch: LOCKED });
    // the other run needs a moment to let go, so each new try waits first (FD-001 item 5)
    const waits = [];
    held.sleep = async (ms) => waits.push(ms);
    assert.deepEqual([(await conflictWithMain(held, input)).outcome, fetches(held)], ['waiting', 4]);
    assert.deepEqual(waits, [2000, 2000, 2000]);
    const envs = [];
    const spoken = stub();
    const speak = spoken.run.bind(spoken);
    spoken.run = async (cmd, args, options) => (args.includes('fetch') && envs.push(options.env), speak(cmd, args));
    await conflictWithMain(spoken, { ...input, ghEnv: { GH_TOKEN: 't' } });
    assert.deepEqual(envs, [{ GH_TOKEN: 't', LC_ALL: 'C' }], "git's words are matched, so they must be English");
    assert.equal((await conflictWithMain(stub({ fetch: { code: 1, stderr: undefined } }), input)).outcome, 'waiting', 'a failure with no message still pauses');
    const freed = stub();
    const free = freed.run.bind(freed);
    freed.run = async (cmd, args) => {
      const out = await free(cmd, args);
      return args.includes('fetch') && fetches(freed) === 1 ? LOCKED : out;
    };
    assert.deepEqual([await conflictWithMain(freed, input), fetches(freed)], [undefined, 2]);

    // main moved while the checks ran: GitHub marks the pull request conflicting and starts no CI on it (FD-010 item 5)
    let views = 0;
    const moved = stub({ 'pr view': { stdout: 'CONFLICTING\n' }, 'merge-tree': { code: 1, stdout: 'abc\nfactory/DECISIONS.md\n' } });
    const run = moved.run.bind(moved);
    let trees = 0;
    moved.run = async (cmd, args) => {
      if (cmd === 'gh' && args[1] === 'view') views += 1;
      if (cmd === 'git' && args[0] === 'merge-tree' && trees++ === 0) return { code: 0, stdout: 'abc\n', stderr: '' };
      return run(cmd, args);
    };
    const late = await publish(moved, { ...input, checksTimeoutMs: 60000 });
    assert.deepEqual([late.outcome, late.kind, late.pr, late.files], ['fail', 'conflict', 7, ['factory/DECISIONS.md']]);
    assert.equal(views, 1, 'the conflict ends the wait at once, not after the timeout');
    assert.match(moved.calls.find((c) => c.startsWith('gh pr view')), /^gh pr view 7 --repo o\/r --json mergeable/);
  });

  it('one run at a time holds a task, and a lock whose process is gone is replaced', (t) => {
    const dir = temp(t);
    const first = takeLock(dir, 'T0-001', { pid: 11, alive: () => true });
    assert.equal(first.problem, undefined);
    assert.match(takeLock(dir, 'T0-001', { pid: 12, alive: () => true }).problem, /a run of T0-001 is going already \(process 11, .*pnpm factory stop T0-001/);
    assert.equal(takeLock(dir, 'T0-002', { pid: 12, alive: () => true }).problem, undefined, 'another task is free');
    const second = takeLock(dir, 'T0-001', { pid: 12, alive: () => false });
    assert.equal(second.problem, undefined);
    assert.equal(readLock(dir, 'T0-001', () => true).pid, 12);
    second.release();
    assert.equal(readLock(dir, 'T0-001'), undefined);
    const third = takeLock(dir, 'T0-001', { pid: 13, alive: () => true });
    second.release();
    assert.equal(readLock(dir, 'T0-001', () => true).pid, 13);
    third.release();
    writeFileSync(path.join(dir, '.locks/T0-001.json'), '{half');
    assert.match(takeLock(dir, 'T0-001').problem, /process unknown/, 'an unreadable lock is taken to be live');
    assert.equal(processAlive(process.pid), true);
  });

  it('stop asks the running process and waits until it has let go', async (t) => {
    const dir = temp(t);
    assert.match((await askToStop(dir, 'T0-001')).message, /no run of T0-001 is going/);
    const lock = takeLock(dir, 'T0-001', { pid: 11, alive: () => true });
    let polls = 0;
    const result = await askToStop(dir, 'T0-001', { alive: () => true, sleep: async () => ((polls += 1), lock.stopAsked() && polls === 2 && lock.release()) });
    assert.deepEqual([result.stopped, polls], [true, 2]);
    const stuck = takeLock(dir, 'T0-001', { pid: 11, alive: () => true });
    assert.equal(stuck.stopAsked(), false, 'an earlier stop does not stop a later run');
    const refused = await askToStop(dir, 'T0-001', { alive: () => true, waitMs: 1000, sleep: async () => {} });
    assert.equal(refused.stopped, false);
    assert.match(refused.message, /has not stopped after 1 s; leave its worktree alone/);
    const gone = await askToStop(dir, 'T0-001', { alive: () => false });
    assert.deepEqual([gone.stopped, gone.stale], [true, true]);
  });

  it('stopping a live run from another process ends its agent, lets its work finish and frees the task', async (t) => {
    const dir = temp(t);
    const pidFile = path.join(dir, 'agent.pid');
    const agent = "require('node:fs').writeFileSync(process.argv[1], String(process.pid)); setInterval(() => {}, 1000)";
    const script = `
      import { holdLock } from './tools/factory/runtime/lock.mjs';
      import { run, StopRequested } from './tools/factory/runtime/processes.mjs';
      await holdLock(${JSON.stringify(dir)}, 'T0-001', () => console.log('let go'), () =>
        run(process.execPath, ['-e', ${JSON.stringify(agent)}, ${JSON.stringify(pidFile)}]).catch((e) => console.log(e instanceof StopRequested ? 'paused' : 'failed')));
    `;
    const factoryRun = spawn(process.execPath, ['--input-type=module', '-e', script], { cwd: ROOT });
    t.after(() => factoryRun.kill());
    let said = '';
    factoryRun.stdout.on('data', (d) => (said += d));
    factoryRun.stderr.on('data', (d) => (said += d));
    const ended = new Promise((resolve) => factoryRun.on('close', resolve));
    for (let i = 0; i < 100 && !(existsSync(pidFile) && readFileSync(pidFile, 'utf8')); i += 1) await new Promise((r) => setTimeout(r, 100));
    const pid = Number(readFileSync(pidFile, 'utf8'));
    assert.equal(readLock(dir, 'T0-001').pid, factoryRun.pid);
    assert.match(takeLock(dir, 'T0-001').problem, /going already/);
    assert.equal((await askToStop(dir, 'T0-001', { waitMs: 20000 })).stopped, true, said);
    assert.equal(await ended, 0, said);
    assert.equal(said, 'paused\nlet go\n');
    assert.equal(processAlive(pid), false);
    assert.equal(readLock(dir, 'T0-001'), undefined);
  });

  const script = (t, text) => {
    const child = spawn(process.execPath, ['--input-type=module', '-e', text], { cwd: ROOT });
    t.after(() => child.kill());
    const said = { text: '' };
    for (const out of [child.stdout, child.stderr]) out.on('data', (d) => (said.text += d));
    return { child, said, ended: new Promise((resolve) => child.on('close', resolve)) };
  };
  const until = async (ok) => {
    for (let i = 0; i < 100 && !ok(); i += 1) await new Promise((r) => setTimeout(r, 100));
    return ok();
  };
  const pidIn = async (file) => ((await until(() => existsSync(file) && readFileSync(file, 'utf8') !== '')) ? Number(readFileSync(file, 'utf8')) : assert.fail(`${file} was never written`));
  const parentOf = (after, options = '') => `const c = require('node:child_process').spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: ['ignore', 'inherit', 'inherit']${options} }); require('node:fs').writeFileSync(process.argv[1], String(c.pid)); ${after}`;

  it('a stop ends a command together with the processes it started, and starts nothing more', async (t) => {
    const pidFile = path.join(temp(t), 'grandchild.pid');
    const { said, ended } = script(t, `
      import { existsSync, readFileSync } from 'node:fs';
      import { run, sleep, stopAll } from './tools/factory/runtime/processes.mjs';
      const file = ${JSON.stringify(pidFile)};
      const outcome = (p) => p.then(() => 'finished', (e) => e.name);
      const running = outcome(run(process.execPath, ['-e', ${JSON.stringify(parentOf('setInterval(() => {}, 1000);'))}, file]));
      while (!(existsSync(file) && readFileSync(file, 'utf8'))) await sleep(50);
      stopAll();
      console.log([await running, await outcome(run(process.execPath, ['-e', '0'])), await outcome(sleep(60000))].join(' '));
    `);
    const pid = await pidIn(pidFile);
    assert.equal(await ended, 0, said.text);
    assert.equal(said.text, 'StopRequested StopRequested StopRequested\n');
    assert.ok(await until(() => !processAlive(pid)), 'the grandchild is gone too');
  });

  it('a command that ends but leaves a process holding its output neither hangs the run nor leaves that process', async (t) => {
    const dir = temp(t);
    const leaves = parentOf('c.unref(); process.exit(0);', process.platform === 'win32' ? ', detached: true' : '');
    const viaRun = await run(process.execPath, ['-e', leaves, path.join(dir, 'a.pid')]);
    const viaAgent = await runProcess({ command: [process.execPath], args: ['-e', leaves, path.join(dir, 'b.pid')], cwd: ROOT, env: process.env, input: '', timeoutMs: 60000 });
    assert.deepEqual([viaRun.code, viaAgent.code], [0, 0], "the command's own exit code stands");
    for (const name of ['a.pid', 'b.pid']) {
      const pid = await pidIn(path.join(dir, name));
      assert.ok(await until(() => !processAlive(pid)), name);
    }
  });

  it('a timeout ends a command and says so', async () => {
    const out = await run(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { timeoutMs: 300 });
    assert.equal(out.timedOut, true);
    assert.notEqual(out.code, 0);
  });

  it('a resumed run whose worktree is gone gets it back on its branch with its commits', async (t) => {
    const dir = temp(t);
    const git = (cwd, ...args) => {
      const out = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=', ...args], { cwd, encoding: 'utf8' });
      assert.equal(out.status, 0, `${args.join(' ')}: ${out.stderr}`);
      return out.stdout.trim();
    };
    const root = path.join(dir, 'repo');
    git(dir, 'init', '-q', '-b', 'main', root);
    git(root, 'commit', '-q', '--allow-empty', '-m', 'start');
    git(dir, 'clone', '-q', '--bare', root, path.join(dir, 'origin.git'));
    git(root, 'remote', 'add', 'origin', path.join(dir, 'origin.git'));
    const { runner: real } = loadFactory(ROOT);
    const runner = { ...real, setupCommands: [] };
    const task = { id: 'T0-001', title: 'New title' };
    const branch = 'feat/t0-001-old-title';
    const { dir: worktree } = await prepareWorktree(root, runner, { ...task, title: 'Old title' });
    git(worktree, 'commit', '-q', '--allow-empty', '-m', 'built');
    const built = git(worktree, 'rev-parse', 'HEAD');
    assert.match(git(root, 'worktree', 'list', '--porcelain'), /^locked pnpm factory run T0-001/m, 'git refuses to remove it under a live run');
    rmSync(worktree, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    assert.deepEqual(await prepareWorktree(root, runner, task, branch), { dir: worktree, branch });
    assert.equal(git(worktree, 'rev-parse', 'HEAD'), built);

    const other = { id: 'T0-002', title: 'Setup' };
    const setup = (line) => prepareWorktree(root, { ...runner, setupCommands: [line] }, other);
    await assert.rejects(setup('node -e "process.exit(1)"'), /setup .* failed/);
    await assert.rejects(setup('node -e "process.exit(1)"'), /setup .* failed/, 'the directory alone does not mean it is ready');
    // FD-003: the marker names the setup's hash, so a finished setup does not run again and a changed one does
    const once = 'node -e "require(\'fs\').mkdirSync(\'made-once\')"';
    await setup(once);
    assert.equal((await setup(once)).branch, 'feat/t0-002-setup', 'a finished setup does not run again');
    await assert.rejects(setup('node -e "process.exit(1)"'), /setup .* failed/, 'a changed setup runs in a worktree made before it');
    const plain = path.resolve(root, runner['x-local'].worktreeRoot, 'plain');
    mkdirSync(plain, { recursive: true });
    await assert.rejects(prepareWorktree(root, runner, task, undefined, { dirName: 'plain', branch: 'x' }), /cannot find the git directory of .*plain/, 'the marker is never written outside a git directory');
  });

  it('the commands use the lock: run refuses a task that is running or waits for an answer, and stop works from any checkout', async (t) => {
    const links = [];
    t.after(() => links.forEach((l) => unlinkSync(l)));
    const dir = temp(t);
    const main = path.join(dir, 'repo');
    for (const rel of ['tools', 'factory', '.github', 'package.json']) cpSync(path.join(ROOT, rel), path.join(main, rel), { recursive: true });
    const linkModules = (checkout) => links.push((symlinkSync(path.join(ROOT, 'node_modules'), path.join(checkout, 'node_modules'), 'junction'), path.join(checkout, 'node_modules')));
    const git = (...args) => assert.equal(spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=', ...args], { cwd: main, encoding: 'utf8' }).status, 0, args.join(' '));
    git('init', '-q', '-b', 'main');
    git('add', '.');
    git('commit', '-q', '-m', 'start');
    const linked = path.join(dir, 'linked');
    git('worktree', 'add', '-q', '-b', 'other', linked);
    linkModules(main);
    linkModules(linked);
    const records = path.join(main, '.factory/runs');
    const { FACTORY_AGENT: _, ...session } = process.env;
    const factoryCommand = (checkout, ...args) => spawnSync(process.execPath, ['tools/factory/run.mjs', ...args], { cwd: checkout, encoding: 'utf8', env: session });
    for (const command of ['run', 'approve', 'revise']) {
      const launched = spawnSync(process.execPath, ['tools/factory/run.mjs', command, 'T0-901', 'x'], { cwd: main, encoding: 'utf8', env: { ...session, FACTORY_AGENT: '' } });
      assert.match(launched.stderr, /an agent that a script launched does not/, command);
      assert.equal(launched.status, 1, command);
    }

    const holder = script(t, `
      import { holdLock } from './tools/factory/runtime/lock.mjs';
      import { sleep } from './tools/factory/runtime/processes.mjs';
      await holdLock(${JSON.stringify(records)}, 'T0-901', () => {}, () => sleep(60000).catch((e) => console.log(e.name)));
    `);
    assert.ok(await until(() => readLock(records, 'T0-901')?.pid));
    const second = factoryCommand(main, 'run', 'T0-901');
    assert.match(second.stderr, /a run of T0-901 is going already/);
    assert.notEqual(second.status, 0);
    const stopped = factoryCommand(linked, 'stop', 'T0-901');
    assert.deepEqual([stopped.status, /the run of T0-901 stopped/.test(stopped.stdout)], [0, true], stopped.stdout + stopped.stderr);
    await holder.ended;
    assert.equal(holder.said.text, 'StopRequested\n');

    mkdirSync(path.join(records, 'T0-902'), { recursive: true });
    const resume = { stage: 'implement', gate: 'founder_answer: which limit?', step: 2, returns: 1 };
    writeFileSync(path.join(records, 'T0-902/run.json'), JSON.stringify({ runId: 'r', task: 'T0-902', steps: [{ step: 'final', stage: 'implement', outcome: 'waiting' }], resume }));
    assert.match(factoryCommand(main, 'run', 'T0-902').stderr, /waits for the founder's answer: pnpm factory revise T0-902 .*which limit\?/);

    mkdirSync(path.join(records, 'T0-903'), { recursive: true });
    writeFileSync(path.join(records, 'T0-903/plan.md'), 'the plan');
    writeFileSync(path.join(records, 'T0-903/run.json'), JSON.stringify({ runId: 'r', task: 'T0-903', steps: [{ step: 'final', stage: 'review', outcome: 'stopped', reason: 'return 4 exceeds loopLimit 3', at: '2026-12-30T10:48:00.000Z' }] }));
    assert.match(factoryCommand(main, 'approve', 'T0-903').stderr, /T0-903 waits for an answer, not an approval.*stopped at review: return 4 exceeds loopLimit 3/);
    assert.equal(factoryCommand(main, 'revise', 'T0-903', 'Go', 'on.').status, 0);
    const [decision] = JSON.parse(readFileSync(path.join(records, 'T0-903/founder-answers.json'), 'utf8'));
    assert.deepEqual([decision.note, existsSync(path.join(records, 'T0-903/founder-plan.json'))], ['Go on.', false], 'the decision is about the stop, not the plan');
  });

  it('the run record is on disk from the start and says where a killed run continues', async (t) => {
    const dir = path.join(temp(t), 'T0-001');
    const onDisk = () => readFileSync(path.join(dir, 'run.json'), 'utf8');
    const again = () => runStart({ task: { id: 'T0-001', status: 'planned' }, checkoutCurrent: true, priorRecord: onDisk(), worktreeExists: true, worktreeDir: 'wt', branch: 'b' });
    const { record, checkpoint, setBranch } = openRecord(dir, 'T0-001');
    assert.deepEqual(again(), { problems: [], resuming: true, archivePrior: false }, 'stopped during setup: its worktree is its own');
    setBranch('feat/t0-001-x');
    await record({ step: 'final', stage: 'implement', outcome: 'waiting', resume: { stage: 'implement', gate: 'founder_answer: q?' } });
    await record({ step: 2, stage: 'implement', outcome: 'pass' });
    await checkpoint({ stage: 'verify', gate: INTERRUPTED, step: 2, returns: 0 });
    assert.deepEqual([JSON.parse(onDisk()).resume.stage, JSON.parse(onDisk()).branch], ['verify', 'feat/t0-001-x']);
    assert.match(pendingSummary('T0-001', JSON.parse(onDisk())).line, /interrupted after implement \(to continue/);
    assert.equal(openRecord(dir, 'T0-001').state.steps.length, 2, 'opened again, it keeps its steps');
    await record({ step: 'final', stage: 'verify', outcome: 'stopped', reason: 'x' });
    assert.equal(JSON.parse(onDisk()).resume, undefined);
  });

  it('a question stays open until the founder answers that question', () => {
    const state = { resume: { stage: 'implement', gate: 'founder_answer: is it a false positive?' } };
    assert.equal(askedOfFounder(state), 'is it a false positive?');
    assert.equal(askedOfFounder({ resume: { stage: 'plan', gate: 'founder_plan' } }), undefined);
    const answers = [{ question: 'is it a false positive?', note: 'yes', at: '2026-12-17T10:00:00.000Z' }];
    const asked = (at) => ({ step: 'final', stage: 'implement', outcome: 'waiting', resume: state.resume, at });
    const unanswered = (steps, given = answers) => unansweredQuestion({ ...state, steps }, given);
    assert.equal(unanswered([asked('2026-12-17T09:00:00.000Z')], []), 'is it a false positive?');
    assert.equal(unanswered([asked('2026-12-17T09:00:00.000Z')]), undefined, 'answered after it was asked');
    assert.equal(unanswered([asked('2026-12-17T09:00:00.000Z'), asked('2026-12-17T11:00:00.000Z')]), 'is it a false positive?', 'asked again after the answer');
    assert.equal(unanswered([asked('2026-12-17T09:00:00.000Z'), { step: 2, stage: 'implement', outcome: 'pass', at: '2026-12-17T11:00:00.000Z' }]), 'is it a false positive?', 'an answer a finished step used settles nothing new');
    const paused = { step: 'final', stage: 'implement', outcome: 'waiting', resume: { stage: 'implement', gate: 'machine problem: x' }, at: '2026-12-17T11:00:00.000Z' };
    assert.equal(unanswered([asked('2026-12-17T09:00:00.000Z'), paused]), undefined, 'a pause for the machine uses no answer');
    assert.equal(unansweredQuestion({ resume: { stage: 'verify', gate: STOPPED } }, []), undefined);
  });

  it('a reviewer can run any check that needs only a checkout, by its id', () => {
    const yaml = readGates(ROOT);
    const gates = localGates(yaml);
    const ids = gates.map((g) => g.id);
    for (const g of verifyGates(yaml)) assert.ok(ids.includes(g.id), `${g.id} runs in verify`);
    for (const g of gates) assert.doesNotMatch(g.command, /\b(FILE|TITLE|NAME)\b|--staged/, g.id);
    assert.equal(pickGates(yaml, ['G-026']).gates[0].command, 'python3 -I tools/check_gates.py');
    assert.match(pickGates(yaml, ['G-026', 'rm']).problem, /^rm: not a gate/);
    const gate = (...args) => spawnSync(process.execPath, ['tools/factory/gate.mjs', ...args], { cwd: ROOT, encoding: 'utf8' });
    assert.match(gate().stdout, /^G-026 {2}python3 -I tools\/check_gates\.py$/m);
    const one = gate('G-026');
    assert.equal(one.status, 0, one.stdout + one.stderr);
    assert.match(one.stdout, /^G-026 .* exited 0$/m);
  });

  it('CI takes from the catalogue every gate of its job that asks for it, and can run each (FD-024)', () => {
    const gate = (id, more) => ({ id, when: ['pr'], status: 'exists', ci_job: 'workspace-gate', command: 'node a.mjs', ...more });
    const gates = [gate('G-901', { ci_step: 'catalogue' }), gate('G-902'), gate('G-903', { ci_step: 'catalogue', ci_job: 'docs-gate' }), gate('G-904', { ci_step: 'catalogue', status: 'planned' }), gate('G-905', { ci_step: 'catalogue' })];
    assert.deepEqual(gatesOfJob({ gates }, 'workspace-gate'), ['G-901', 'G-905']);
    assert.throws(() => gatesOfJob({ gates }, 'sql-gate'), /no gate .* ci_job: sql-gate/);
    assert.match(pickGates({ gates: [gate('G-906', { ci_step: 'catalogue', command: 'node a.mjs FILE' })] }, ['G-906']).problem, /not a gate that runs on a checkout/, 'one CI could not run fails the step instead of being left out');

    const real = readGates(ROOT);
    assert.deepEqual(pickGates(real, gatesOfJob(real, 'workspace-gate')).problem, undefined);
    const wrong = spawnSync(process.execPath, ['tools/factory/gate.mjs', '--job', 'nope'], { cwd: ROOT, encoding: 'utf8' });
    assert.equal(wrong.status, 1);
  });
});

describe('after a merged run the runtime removes its worktree and branches (T0-145)', () => {
  const setup = () => {
    const root = mkdtempSync(path.join(os.tmpdir(), 'factory-clean-'));
    const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' });
    git('init', '-q', '-b', 'main');
    git('config', 'user.email', 'agent@example.invalid');
    git('config', 'user.name', 'agent');
    git('config', 'commit.gpgsign', 'false');
    writeFileSync(path.join(root, 'a.md'), 'a\n');
    git('add', 'a.md');
    git('commit', '-q', '-m', 'first');
    const dir = path.join(root, 'wt');
    git('worktree', 'add', '-q', '-b', 'feat/t0-001-x', dir);
    git('worktree', 'lock', dir);
    const gh = [];
    const sys = (remote = { code: 0, stdout: '', stderr: '' }, onGitHub = { code: 0, stdout: git('rev-parse', 'main'), stderr: '' }) => ({
      async run(cmd, args, opts) {
        if (cmd === 'gh' && !args.includes('DELETE')) return onGitHub;
        if (cmd === 'gh') return gh.push({ args, env: opts.env }), remote;
        const out = spawnSync(cmd, args, { cwd: opts.cwd, encoding: 'utf8' });
        return { code: out.status, stdout: out.stdout, stderr: out.stderr };
      },
    });
    const where = { root, dir, branch: 'feat/t0-001-x', repo: 'o/r', ghEnv: { GH_TOKEN: 't' }, landed: [git('rev-parse', 'feat/t0-001-x').trim(), undefined] };
    return { root, dir, git, gh, sys, where, done: () => rmSync(root, { recursive: true, force: true }) };
  };

  it('removes the locked worktree, the local branch and the branch on GitHub', async () => {
    const t = setup();
    try {
      const result = await cleanUpAfterRun(t.sys(), 'end', t.where);
      assert.deepEqual(result, { removed: [`worktree ${t.dir}`, 'local branch feat/t0-001-x', 'remote branch feat/t0-001-x'], problems: [] });
      assert.equal(existsSync(t.dir), false);
      assert.equal(t.git('worktree', 'list', '--porcelain').split('\n').filter((l) => l.startsWith('worktree ')).length, 1, 'only the main checkout is left');
      assert.equal(t.git('branch', '--list', 'feat/t0-001-x'), '');
      assert.deepEqual(t.gh, [{ args: ['api', '-X', 'DELETE', 'repos/o/r/git/refs/heads/feat/t0-001-x'], env: { GH_TOKEN: 't' } }]);
    } finally {
      t.done();
    }
  });

  it('clears the empty folders and links git leaves on Windows, and keeps a folder that still holds a file (FD-020)', async () => {
    for (const file of [undefined, 'late.log']) {
      const t = setup();
      const outside = mkdtempSync(path.join(os.tmpdir(), 'factory-clean-target-'));
      try {
        writeFileSync(path.join(outside, 'kept.md'), 'not the worktree\n');
        const real = t.sys();
        const leaving = { run: async (cmd, args, opts) => {
          const out = await real.run(cmd, args, opts);
          if (args[0] !== 'worktree' || args[1] !== 'remove') return out;
          const modules = path.join(t.dir, 'apps', 'x', 'node_modules');
          mkdirSync(modules, { recursive: true });
          symlinkSync(outside, path.join(modules, 'linked'), 'junction');
          symlinkSync(path.join(outside, 'gone'), path.join(modules, 'dangling'), 'junction');
          if (file) writeFileSync(path.join(modules, file), 'x\n');
          return out;
        } };

        const result = await cleanUpAfterRun(leaving, 'end', t.where);

        assert.deepEqual([existsSync(t.dir), result.problems.length], file ? [true, 1] : [false, 0]);
        if (file) assert.match(result.problems[0], /^git removed the worktree, but .* still holds files; look at them/);
        assert.equal(result.removed.length, 3, 'the branches are removed all the same');
        assert.equal(readFileSync(path.join(outside, 'kept.md'), 'utf8'), 'not the worktree\n', 'what a link points at is left alone');
      } finally {
        t.done();
        rmSync(outside, { recursive: true, force: true });
      }
    }
  });

  it('counts a branch GitHub already deleted as removed, and reports a step that fails without undoing the others', async () => {
    const gone = setup();
    try {
      const result = await cleanUpAfterRun(gone.sys({ code: 1, stdout: '', stderr: 'gh: Reference does not exist (HTTP 422)' }), 'end', gone.where);
      assert.deepEqual(result.problems, []);
    } finally {
      gone.done();
    }
    const t = setup();
    try {
      writeFileSync(path.join(t.dir, 'left.md'), 'not committed\n');
      const result = await cleanUpAfterRun(t.sys({ code: 1, stdout: '', stderr: 'HTTP 403: Resource not accessible' }), 'end', t.where);
      assert.equal(existsSync(path.join(t.dir, 'left.md')), true, 'uncommitted work is kept');
      assert.deepEqual(result.removed, []);
      assert.equal(result.problems.length, 3);
      assert.match(result.problems[0], /^the worktree .* was kept: .*; look at what is left in it, then run git worktree remove --force /);
      assert.match(result.problems[1], /^the local branch feat\/t0-001-x was kept: .*; delete it with git branch -D feat\/t0-001-x$/);
      assert.match(result.problems[2], /^the branch feat\/t0-001-x on GitHub was kept: HTTP 403: Resource not accessible; delete it with git push origin --delete feat\/t0-001-x$/);
    } finally {
      t.done();
    }
  });

  it('keeps the worktree and both branches while they hold a commit the merge did not', async () => {
    const commit = (t) => (execFileSync('git', ['commit', '-q', '--allow-empty', '-m', 'late'], { cwd: t.dir }), execFileSync('git', ['rev-parse', 'HEAD'], { cwd: t.dir, encoding: 'utf8' }).trim());
    const late = {
      'on the branch': commit,
      'on a detached head': (t) => (execFileSync('git', ['checkout', '-q', '--detach'], { cwd: t.dir }), commit(t)),
      'on the branch, with the worktree moved off it': (t) => {
        const sha = commit(t);
        execFileSync('git', ['checkout', '-q', '--detach', 'HEAD~1'], { cwd: t.dir });
        return sha;
      },
    };
    for (const [name, make] of Object.entries(late)) {
      const t = setup();
      try {
        const sha = make(t);
        const result = await cleanUpAfterRun(t.sys(), 'end', t.where);
        assert.deepEqual([result.removed, result.problems.length], [[], 1], name);
        assert.match(result.problems[0], new RegExp(`^nothing was removed: .* is at ${sha}, which holds commits that may not be merged; `), name);
        assert.equal(existsSync(t.dir), true, name);
        assert.match(t.git('branch', '--list', 'feat/t0-001-x'), /feat/, name);
        assert.deepEqual(t.gh, [], name);
        assert.doesNotMatch(t.git('worktree', 'list', '--porcelain'), /^locked/m, 'the founder can remove it by hand');
        // the commit is in what was merged after all (FD-001 item 5)
        assert.deepEqual((await cleanUpAfterRun(t.sys(), 'end', { ...t.where, landed: [t.where.landed[0], sha] })).problems, [], name);
      } finally {
        t.done();
      }
    }
    const t = setup();
    try {
      for (const landed of [undefined, [], [undefined], [SHA]]) assert.deepEqual((await cleanUpAfterRun(t.sys(), 'end', { ...t.where, landed })).removed, [], 'without a merged commit to compare with, nothing is known to be safe');
      const blind = t.sys();
      const plain = blind.run;
      blind.run = async (cmd, args, opts) => (args[0] === 'rev-parse' ? { code: 128, stdout: '', stderr: 'fatal: bad object' } : plain(cmd, args, opts));
      assert.match((await cleanUpAfterRun(blind, 'end', t.where)).problems[0], /^nothing was removed: git could not read where the worktree /);
      assert.equal(existsSync(t.dir), true);
    } finally {
      t.done();
    }
    const runtime = readFileSync(new URL('../../tools/factory/run.mjs', import.meta.url), 'utf8');
    assert.match(runtime, /cleanUpAfterRun\(sys, result\.status, \{[^\n]*landed: \[last\('merge'\)\?\.sha, last\('merge'\)\?\.mergedHead\]/);
  });

  it('keeps the branch on GitHub while it holds a commit the merge did not, and removes the rest', async () => {
    const answer = (stdout, code = 0, stderr = '') => ({ code, stdout, stderr });
    for (const [name, onGitHub, reason] of [
      ['pushed from another clone', answer(`${OTHER}\n`), new RegExp(`^the branch feat/t0-001-x on GitHub was kept: it is at ${OTHER}, which holds commits that may not be merged; `)],
      ['GitHub cannot be reached', answer('', 1, 'error connecting to api.github.com'), /^the branch feat\/t0-001-x on GitHub was kept: GitHub could not say where it is: error connecting/],
      ['no commit in the answer', answer('null\n'), /^the branch feat\/t0-001-x on GitHub was kept: GitHub could not say where it is/],
    ]) {
      const t = setup();
      try {
        const result = await cleanUpAfterRun(t.sys(undefined, onGitHub), 'end', t.where);
        assert.deepEqual(result.removed, [`worktree ${t.dir}`, 'local branch feat/t0-001-x'], name);
        assert.equal(result.problems.length, 1, name);
        assert.match(result.problems[0], reason, name);
        assert.deepEqual(t.gh, [], name);
      } finally {
        t.done();
      }
    }
    for (const [name, onGitHub, landed, deletes] of [
      ['already gone', answer('', 1, 'gh: Not Found (HTTP 404)'), [], 0],
      ['at the merged head, which this machine never fetched', answer(`${OTHER}\n`), [OTHER], 1],
    ]) {
      const t = setup();
      try {
        const result = await cleanUpAfterRun(t.sys(undefined, onGitHub), 'end', { ...t.where, landed: [...t.where.landed, ...landed] });
        assert.deepEqual([result.problems, result.removed.at(-1), t.gh.length], [[], 'remote branch feat/t0-001-x', deletes], name);
      } finally {
        t.done();
      }
    }
  });

  it('removes everything when what is left is an older commit of what was merged', async () => {
    const t = setup();
    try {
      t.git('commit', '-q', '--allow-empty', '-m', 'merged');
      const result = await cleanUpAfterRun(t.sys(undefined, { code: 0, stdout: t.git('rev-parse', 'feat/t0-001-x'), stderr: '' }), 'end', { ...t.where, landed: [t.git('rev-parse', 'main').trim()] });
      assert.deepEqual([result.removed.length, result.problems], [3, []]);
    } finally {
      t.done();
    }
  });

  it('a run that stopped or waits keeps its worktree and branches', async () => {
    for (const status of ['stopped', 'waiting']) {
      const t = setup();
      try {
        assert.equal(await cleanUpAfterRun(t.sys(), status, t.where), undefined);
        assert.equal(existsSync(t.dir), true, status);
        assert.match(t.git('branch', '--list', 'feat/t0-001-x'), /feat\/t0-001-x/);
        assert.deepEqual(t.gh, []);
      } finally {
        t.done();
      }
    }
  });
});
