// T0-135: G-068 is skipped on a pull request only when nothing it reads changed (tools/factory/mutate.mjs --since).
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { changedSince, INPUTS, inputsChanged, skipReason } from '../../tools/factory/mutate.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

describe('the factory mutation check skips only a change it cannot be affected by', () => {
  it('every input, and every file below an input directory, makes it run', () => {
    for (const input of INPUTS) assert.deepEqual(inputsChanged([input]), [input], input);
    assert.deepEqual(inputsChanged(['factory/stages/review.md', 'docs/a.md']), ['factory/stages/review.md']);
    for (const other of ['docs/product/TASKS.md', 'factory.yaml', 'factory-notes/x.md', 'tools/factory/run.mjs', 'tests/factory/runtime.test.mjs']) assert.deepEqual(inputsChanged([other]), [], other);
  });

  it('reads everything the validator tests read: what they mirror, the packages and this script', () => {
    const mutate = readFileSync(path.join(ROOT, 'tools/factory/mutate.mjs'), 'utf8');
    const mirrored = JSON.parse(/const MIRRORED = (\[[^\]]*\]);/.exec(mutate)[1].replace(/'/g, '"').replace('VALIDATOR', '"tools/factory/validate.mjs"').replace('TESTS', '"tests/factory/validate.test.mjs"'));
    for (const file of [...mirrored, 'tools/factory/mutate.mjs', 'package.json', 'pnpm-lock.yaml']) assert.ok(INPUTS.includes(file), file);
  });

  it('decides from the real change in git, and runs when git cannot say', (t) => {
    const dir = mkdtempSync(path.join(tmpdir(), 'factory-mutate-since-'));
    t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }));
    const git = (...args) => {
      const out = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=', ...args], { cwd: dir, encoding: 'utf8' });
      assert.equal(out.status, 0, `${args.join(' ')}: ${out.stderr}`);
      return out.stdout.trim();
    };
    const commit = (files, remove = []) => {
      for (const [file, text] of Object.entries(files)) {
        mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
        writeFileSync(path.join(dir, file), text);
      }
      for (const file of remove) git('rm', '-q', file);
      git('add', '-A');
      git('commit', '-q', '--allow-empty', '-m', 'x');
      return git('rev-parse', 'HEAD');
    };
    git('init', '-q', '-b', 'main');
    const base = commit({ 'factory/factory.yaml': 'a', 'docs/a.md': 'a' });

    commit({ 'docs/a.md': 'b', 'docs/b.md': 'new' });
    assert.match(skipReason(base, dir), /none of the 2 files changed since .* is read by this check/);
    const docsOnly = git('rev-parse', 'HEAD');
    commit({ 'factory/workers/new/worker.md': 'x' });
    assert.equal(skipReason(base, dir), undefined, 'a file added below an input directory');
    commit({}, ['factory/factory.yaml']);
    assert.deepEqual(changedSince(docsOnly, dir), ['factory/factory.yaml', 'factory/workers/new/worker.md'], 'a deleted input counts');
    assert.equal(skipReason(docsOnly, dir), undefined);
    assert.equal(skipReason('0'.repeat(40), dir), undefined, 'a base git does not have');
  });

  it('a skipped run says so and exits 0; a bad --since is refused', () => {
    const run = (...args) => spawnSync(process.execPath, ['tools/factory/mutate.mjs', ...args], { cwd: ROOT, encoding: 'utf8' });
    const head = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).stdout.trim();
    const skipped = run('--since', head);
    assert.equal(skipped.status, 0, skipped.stderr);
    assert.match(skipped.stdout, /^factory mutation skipped: none of the 0 files changed since [0-9a-f]{40} is read by this check$/m);
    const missing = run('--since');
    assert.equal(missing.status, 2);
    assert.match(missing.stderr, /--since needs a git ref/);
  });
});
