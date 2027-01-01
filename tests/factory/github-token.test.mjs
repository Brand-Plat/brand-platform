// FD-021: a run asks `gh` for the agent account's token each time it needs one (factory/decisions/FD-021.md), proved on
// a stub `gh` and a stub GitHub. Nothing here reads a real token or uses the network.
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { withFreshToken } from '../../tools/factory/runtime/github.mjs';
import { publish } from '../../tools/factory/runtime/stages.mjs';

const SHA = 'a'.repeat(40);
const REFUSED = "remote: Invalid username or token. Password authentication is not supported for Git operations.\nfatal: Authentication failed for 'https://github.com/o/r.git/'";
const ok = (stdout = '') => ({ code: 0, stdout, stderr: '' });
const asksForToken = (command, args) => command === 'gh' && args[0] === 'auth';

/** A machine where `gh` gives the next token each time it is asked, and the last one from then on (FD-021). */
function machineWith(tokens, answer = () => ok()) {
  const asked = [];
  const ran = [];
  const run = async (command, args, options) => {
    if (asksForToken(command, args)) {
      asked.push(args);
      return tokens[Math.min(asked.length, tokens.length) - 1];
    }
    ran.push({ command, args, options });
    return answer(command, args, options);
  };
  return { asked, ran, run: withFreshToken(run, 'agent') };
}

describe('a command that signs in to GitHub (FD-021)', () => {
  it('gets the token gh holds when it starts, not the one the run started with', async () => {
    const machine = machineWith([ok('first\n'), ok('second\n')]);
    const options = { cwd: 'here', env: { GH_TOKEN: 'old', PATH: 'p' } };

    await machine.run('gh', ['pr', 'list'], options);
    await machine.run('git', ['push'], options);

    assert.deepEqual(machine.ran.map((call) => call.options), ['first', 'second'].map((token) => ({ cwd: 'here', env: { GH_TOKEN: token, PATH: 'p' } })));
    assert.deepEqual(machine.asked, Array(2).fill(['auth', 'token', '--user', 'agent']));
    assert.equal(options.env.GH_TOKEN, 'old');
  });

  it('is the only kind that asks for one', async () => {
    const machine = machineWith([ok('first\n')]);

    await machine.run('git', ['rev-parse', 'HEAD'], { cwd: 'here' });
    await machine.run('node', ['x.mjs'], { env: { PATH: 'p' } });
    await machine.run('node', ['y.mjs']);

    assert.deepEqual(machine.asked, []);
    assert.deepEqual(machine.ran.map((call) => call.options), [{ cwd: 'here' }, { env: { PATH: 'p' } }, {}]);
  });

  for (const [why, answer] of [['fails', { code: 1, stdout: 'not a token', stderr: 'no oauth token found' }], ['says nothing', ok('\n')]]) {
    it(`keeps the token it came with when gh ${why}`, async () => {
      const machine = machineWith([answer]);

      await machine.run('gh', ['pr', 'list'], { env: { GH_TOKEN: 'old' } });

      assert.deepEqual(machine.ran.map((call) => call.options.env.GH_TOKEN), ['old']);
    });
  }
});

describe('a push whose token is replaced while the pre-push hook runs (FD-021)', () => {
  const pushWith = async (t, answers) => {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'factory-token-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const pushes = [];
    const github = (_command, args, options) => {
      if (args.includes('push')) return answers[pushes.push(options.env.GH_TOKEN) - 1];
      if (args[0] === 'rev-parse') return ok(`${SHA}\n`);
      if (args[1] === 'create') return ok('https://github.com/o/r/pull/7\n');
      return ok(args[0] === 'api' ? '{"id":1,"name":"gates","status":"completed","conclusion":"success"}\n' : '');
    };
    let token = 0;
    const run = async (command, args, options) => (asksForToken(command, args) ? ok(`t${(token += 1)}\n`) : github(command, args, options));
    const sys = { run: withFreshToken(run, 'agent'), sleep: async () => {} };
    const result = await publish(sys, { cwd: dir, recordDir: dir, branch: 'feat/t0-001-x', title: 't', body: 'b', ghEnv: { GH_TOKEN: 'old' }, repo: 'o/r', checksTimeoutMs: -1 });
    return { result, pushes };
  };

  it('is made once more, with the new token', async (t) => {
    const { result, pushes } = await pushWith(t, [{ code: 128, stdout: '', stderr: REFUSED }, ok()]);

    assert.deepEqual([result.outcome, result.pr], ['pass', 7]);
    assert.equal(new Set(pushes).size, 2);
  });

  it('pauses the run when GitHub refuses the new one too', async (t) => {
    const { result, pushes } = await pushWith(t, [{ code: 128, stdout: '', stderr: REFUSED }, { code: 128, stdout: '', stderr: REFUSED }, ok()]);

    assert.equal(result.outcome, 'waiting');
    assert.match(result.reason, /^machine problem: the push did not reach GitHub: .*Authentication failed/s);
    assert.equal(pushes.length, 2);
  });

  it('is not made again for another failure', async (t) => {
    const { result, pushes } = await pushWith(t, [{ code: 1, stdout: '', stderr: 'pre-push: pnpm typecheck failed' }, ok()]);

    assert.equal(result.outcome, 'fail');
    assert.equal(pushes.length, 1);
  });
});

it('a run gives its stages that command runner, and keeps no other way to GitHub after its first check', () => {
  const runtime = readFileSync(new URL('../../tools/factory/run.mjs', import.meta.url), 'utf8');
  const [, walk] = runtime.split('async function runLocked(');

  assert.match(runtime, /^const signedIn = \(login\) => \(\{ \.\.\.sys, run: withFreshToken\(run, login\) \}\);$/m);
  assert.match(walk, /^ {2}const sys = signedIn\(identity\.login\);$/m);
  assert.doesNotMatch(walk, /(?<!sys\.)\brun\('gh'/);
  assert.doesNotMatch(walk, /(?<!sys\.)\brun\([^;]*\bghEnv\b/);
});
