// FD-022: what a run keeps of a failed gate, what it says about a lock file git left, and the experiment a judge may run
// (factory/decisions/FD-022.md).
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { stringify } from 'yaml';
import { compileBlueprint, runTask } from '../../tools/factory/runtime/engine.mjs';
import { MachineProblem, withLockHelp } from '../../tools/factory/runtime/processes.mjs';
import { logOf, pullRequestChecks, verify, worktreeStatus } from '../../tools/factory/runtime/stages.mjs';
import { tryCode } from '../../tools/factory/try.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SHA = 'a'.repeat(40);
const temp = (t) => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'factory-evidence-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
};

describe('the log of a gate (FD-022)', () => {
  const FAILED = 'not ok: the test that failed';

  it('keeps what stdout ends with, however much stderr says', () => {
    const log = logOf({ stdout: `${'o'.repeat(9000)}${FAILED}`, stderr: `${'w'.repeat(9000)}the last warning` });

    assert.ok(log.includes(FAILED));
    assert.ok(log.endsWith('the last warning'));
    assert.equal(log.length, 4000);
  });

  for (const [what, out, expected] of [
    ['all of a short one', { stdout: 'a\n', stderr: 'b\n' }, 'a\nb\n'],
    ['all of a short stdout and more of stderr', { stdout: 'short', stderr: 'e'.repeat(9000) }, `short${'e'.repeat(3995)}`],
    ['all of a short stderr and more of stdout', { stdout: 'o'.repeat(9000), stderr: 'short' }, `${'o'.repeat(3995)}short`],
    ['nothing of a silent one', {}, ''],
  ])
    it(`keeps ${what}`, () => assert.equal(logOf(out), expected));

  async function verifyWith(dir, out) {
    mkdirSync(path.join(dir, 'docs/testing/gates'), { recursive: true });
    writeFileSync(path.join(dir, 'docs/testing/gates/G-901.yaml'), stringify({ id: 'G-901', when: ['pr'], status: 'exists', ci_job: 'docs-gate', command: 'one' }));
    const run = async (_command, args) => ({ code: 0, stdout: args[0] === 'rev-parse' ? `${SHA}\n` : '', stderr: '' });
    return verify({ run, shell: async () => ({ stderr: '', ...out }) }, { cwd: dir, recordDir: dir, python: 'python' });
  }
  const long = `first line\n${'x'.repeat(9000)}${FAILED}`;

  it('of a failed gate is kept whole in a file that the failure names, and a later pass leaves it', async (t) => {
    const dir = temp(t);
    const file = path.join(dir, 'failed-G-901.log');

    const failed = await verifyWith(dir, { code: 1, stdout: long, stderr: 'w'.repeat(9000) });
    await verifyWith(dir, { code: 0, stdout: `another ${long}` });

    assert.ok(failed.log.includes(`all of its output: ${file}\n`));
    assert.ok(failed.log.includes(FAILED), 'the builder reads what failed');
    assert.equal(readFileSync(file, 'utf8'), `${long}\n--- stderr ---\n${'w'.repeat(9000)}`);
  });

  it('of a short failure is whole already, so no file is made', async (t) => {
    const dir = temp(t);

    const failed = await verifyWith(dir, { code: 1, stdout: 'short' });

    assert.equal(failed.log, 'G-901 (one) exited 1\nshort');
    assert.equal(existsSync(path.join(dir, 'failed-G-901.log')), false);
  });
});

describe('the log of a pull-request check (FD-022)', () => {
  it('of a failed one is kept whole in a file too', async (t) => {
    const dir = temp(t);
    const refused = `the first commit is refused\n${'x'.repeat(9000)}`;
    const run = async (command, args) => {
      if (command !== 'git') return args.includes('--message') ? { code: 1, stdout: refused, stderr: '' } : { code: 0, stdout: '', stderr: '' };
      return { code: 0, stdout: `${SHA}\n`, stderr: '' };
    };

    const results = await pullRequestChecks({ run }, { cwd: dir, recordDir: dir, python: 'python', pullRequest: { title: 't', body: 'b', branch: 'feat/x' } });

    const file = path.join(dir, 'failed-G-001.log');
    assert.deepEqual(results.map((r) => [r.id, r.fullLog]), [['G-002', undefined], ['G-001', file], ['G-065', undefined], ['G-063', undefined]]);
    assert.ok(readFileSync(file, 'utf8').includes(refused));
  });
});

describe('a lock file that a stopped git left (FD-022)', () => {
  const LOCK = 'C:/r/.git/worktrees/t0-173/index.lock';
  // what git 2.56.1 says, tried in an empty repository (FD-022)
  const SAID = `fatal: Unable to create '${LOCK}': File exists.\n\nAnother git process seems to be running in this repository, or the lock file may be stale`;

  it('is named in the pause, with what to do about it', async () => {
    const records = [];
    const blueprint = compileBlueprint({ 'x-local': { loopLimit: 3 }, blueprint: { start: { to: 'verify' }, stages: { verify: { 'x-local': { deterministic: true }, to: 'end' } } } });
    const verifies = async () => {
      throw new MachineProblem(`git could not read the head: ${SAID}`);
    };

    const ended = await runTask({ blueprint, task: { id: 'T0-001' }, ports: { deterministic: { verify: verifies }, record: async (entry) => records.push(entry) } });

    assert.equal(ended.status, 'waiting');
    const { reason } = records.at(-1);
    assert.ok(reason.startsWith('paused: machine problem: git could not read the head: fatal: '));
    assert.ok(reason.endsWith(`When no git is at work there, delete it and start the run again: ${LOCK}`));
  });

  it('is named too when git says so much that the reason keeps only its end', async () => {
    // what git 2.43.0 says, tried in an empty repository (FD-022)
    const long = `fatal: Unable to create '${LOCK}': File exists.\n\nAnother git process seems to be running in this repository, e.g.\nan editor opened by 'git commit'. Please make sure all processes\nare terminated then try again. If it still fails, a git process\nmay have crashed in this repository earlier:\nremove the file manually to continue.\n`;

    const error = await worktreeStatus({ run: async () => ({ code: 128, stdout: '', stderr: long }) }, '/r').catch((e) => e);

    assert.ok(error instanceof MachineProblem);
    assert.ok(withLockHelp(error.message).endsWith(`delete it and start the run again: ${LOCK}`), error.message);
    assert.ok(error.message.includes('remove the file manually to continue.'));
  });

  it('is not made up for another failure, which keeps its end', async () => {
    const error = await worktreeStatus({ run: async () => ({ code: 128, stdout: '', stderr: `start${'x'.repeat(400)}end\n` }) }, '/r').catch((e) => e);

    assert.equal(error.message, `git could not read the uncommitted changes: ${'x'.repeat(297)}end`);
  });

  it('is only spoken of when a reason names one', () => {
    for (const reason of ['machine problem: Docker is not running', "fatal: Unable to create '/x/y.txt': File exists", 'cannot lock ref']) assert.equal(withLockHelp(reason), reason);
  });
});

describe('a judge tries its own code (FD-022)', () => {
  const tried = (code, options) => tryCode(Readable.from([code]), { stdio: 'pipe', ...options });
  const FILE = 'tools/factory/runtime/stages.mjs';
  const asks = `const { isFinished } = await import('./${FILE}'); console.log(isFinished('planned'));`;

  it('against the code of this checkout, as it is', async () => {
    assert.deepEqual(await tried(asks), { code: 0, stdout: 'false\n', stderr: '' });
  });

  it('with a fault that only its own run sees', async () => {
    const before = readFileSync(path.join(ROOT, FILE), 'utf8');

    const out = await tried(`plant('${FILE}', "['done', 'retired'].includes(status)", "!['done', 'retired'].includes(status)");\n${asks}`);

    assert.deepEqual(out, { code: 0, stdout: 'true\n', stderr: '' });
    assert.equal(readFileSync(path.join(ROOT, FILE), 'utf8'), before);
  });

  for (const [what, from] of [['not there', 'no such text'], ['there more than once', 'const ']])
    it(`and hears when the text to change is ${what}`, async () => {
      const out = await tried(`plant('${FILE}', '${from}', 'x');`);

      assert.equal(out.code, 1);
      assert.match(out.stderr, /plant: the text is in .* times, and has to be there once/);
    });

  it('with two faults in one file, the second where the first put its text', async () => {
    const out = await tried(`plant('${FILE}', "['done', 'retired'].includes(status)", 'firstFault(status)'); plant('${FILE}', 'firstFault(status)', "'second'");\n${asks}`);

    assert.equal(out.stdout, 'second\n', out.stderr);
  });

  for (const [what, code] of [
    ['the file was imported before', `await import('./${FILE}');\nplant('${FILE}', "['done', 'retired']", "['planned']");\n${asks}`],
    ['nothing imports the file', `plant('${FILE}', "['done', 'retired']", "['planned']"); process.exit(0);`],
    ['only the first of two faults was read', `plant('${FILE}', "['done', 'retired']", "['planned']");\n${asks}\nplant('${FILE}', "['planned'].includes", "['x'].includes");`],
  ])
    it(`and hears that a fault had no effect when ${what}`, async () => {
      const out = await tried(code);

      assert.equal(out.code, 1);
      assert.match(out.stderr, /plant: nothing imported tools\/factory\/runtime\/stages\.mjs after the fault was planted/);
    });

  const inside = path.join(ROOT, 'factory-try-must-not-write.tmp').replaceAll('\\', '/');
  for (const [what, code] of [
    ['writes a file', `(await import('node:fs')).writeFileSync('${inside}', 'x')`],
    ['deletes a file', `(await import('node:fs')).unlinkSync('${inside}')`],
    ['reads outside the checkout', `(await import('node:fs')).readdirSync('${os.homedir().replaceAll('\\', '/')}')`],
    ['starts a program', `(await import('node:child_process')).execFileSync('${process.execPath.replaceAll('\\', '/')}', ['-v'])`],
    ['signals another process', `process.kill(${process.pid}, 0)`],
    ['starts a worker, which the lock would not hold', "new (await import('node:worker_threads')).Worker('0', { eval: true })"],
    ['uses the network', "await fetch('http://127.0.0.1:45999').catch((e) => { throw e.cause })"],
  ])
    it(`and is refused when it ${what}`, async () => {
      const out = await tried(`try { ${code}; console.log('ALLOWED'); } catch (e) { console.log(e.code); }`);

      assert.equal(out.stdout, 'ERR_ACCESS_DENIED\n', out.stderr);
      assert.equal(existsSync(inside), false);
    });

  it('and a crash is not called a stop after the time limit', async () => {
    const out = await tried('process.abort();');

    assert.notEqual(out.code, 0);
    assert.doesNotMatch(out.stopped ?? 'ended by itself', /seconds/);
  });

  it('and is stopped when it does not end', async () => {
    const out = await tried("setTimeout(() => console.log('it ended'), 6000);", { limitMs: 1500 });

    assert.deepEqual(out, { code: 1, stdout: '', stderr: '', stopped: 'stopped after 1.5 seconds' });
  });
});
