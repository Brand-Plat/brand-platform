// T0-135: G-068 is skipped on a pull request only when nothing it reads changed (tools/factory/mutate.mjs --since).
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { changedSince, defaultJobs, EXISTING, INPUTS, inputsChanged, MIRRORED, PACKAGES, skipReason } from '../../tools/factory/mutate-inputs.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

describe('the factory mutation check skips only a change it cannot be affected by', () => {
  it('every input, and every file below an input directory, makes it run', () => {
    for (const input of INPUTS) assert.deepEqual(inputsChanged([input]), [input], input);
    assert.deepEqual(inputsChanged(['factory/stages/review.md', 'docs/a.md']), ['factory/stages/review.md']);
    for (const other of ['docs/product/TASKS.md', 'factory.yaml', 'factory-notes/x.md', 'tools/factory/run.mjs', 'tests/factory/runtime.test.mjs']) assert.deepEqual(inputsChanged([other]), [], other);
  });

  it('a task file or a skill does not make it run: the validator only checks that their folders exist (FD-014)', () => {
    assert.deepEqual(inputsChanged(['docs/product/tasks/T0-001.yaml', '.claude/skills/naming/SKILL.md']), []);
    assert.match(readFileSync(path.join(ROOT, 'tools/factory/mutate.mjs'), 'utf8'), /for \(const rel of EXISTING\)/);
    assert.deepEqual(EXISTING, ['docs/product/tasks', '.claude/skills']);
  });

  it('reads everything that decides the result: what the tests mirror, the checkout, the packages and the check', () => {
    const decides = ['.github/workflows/ci.yml', 'tools/factory/mutate.mjs', 'tools/factory/mutate-inputs.mjs', '.gitattributes', 'package.json', 'pnpm-lock.yaml', 'pnpm-workspace.yaml', '.npmrc', '.pnpmfile.cjs'];
    for (const file of [...MIRRORED, ...decides]) assert.ok(INPUTS.includes(file), file);
    assert.match(readFileSync(path.join(ROOT, 'tools/factory/mutate.mjs'), 'utf8'), /for \(const rel of MIRRORED\)/);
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
    assert.equal(skipReason('-p', dir), undefined, 'a ref that looks like an option is not one');

    const named = commit({ 'docs/c.md': 'c' });
    commit({ 'factory/stages/\u00e9t\u00e9 \u12a0.md': 'x' });
    assert.deepEqual(changedSince(named, dir), ['factory/stages/\u00e9t\u00e9 \u12a0.md'], 'git does not quote the name');
    assert.equal(skipReason(named, dir), undefined);
    commit({ 'factory/runner.yaml': 'runner: a long enough text that git sees the move as a rename\n'.repeat(5) });
    const before = git('rev-parse', 'HEAD');
    git('mv', 'factory/runner.yaml', 'docs/runner.yaml');
    git('commit', '-q', '-m', 'move');
    assert.deepEqual(changedSince(before, dir).sort(), ['docs/runner.yaml', 'factory/runner.yaml'], 'a move lists the input it took away');
    assert.equal(skipReason(before, dir), undefined);
  });

  it('knows every package that the files it runs import (FD-023)', () => {
    const files = [...MIRRORED.filter((file) => file.endsWith('.mjs')), 'tools/factory/mutate.mjs', 'tools/factory/mutate-inputs.mjs'];
    const imported = files.flatMap((file) => [...readFileSync(path.join(ROOT, file), 'utf8').matchAll(/^import [^;]*?from '([^'.][^']*)';$/gm)].map((m) => m[1]));
    assert.deepEqual([...new Set(imported.filter((name) => !name.startsWith('node:')).map((name) => name.split('/')[0]))].sort(), PACKAGES);
  });

  describe('a package or a script it does not use is no reason to run (FD-023)', () => {
    const manifest = JSON.parse(readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
    const lock = readFileSync(path.join(ROOT, 'pnpm-lock.yaml'), 'utf8');
    const needed = /\n {2}ajv@8[^\n]*\n {4}dependencies:\n(?: {6}[^\n]*\n)*? {6}(fast-uri): (\S+)\n/.exec(lock);
    const edited = (from, to) => {
      assert.ok(lock.includes(from), `the lock file has ${from}`);
      return lock.replaceAll(from, () => to);
    };
    const lastSnapshots = (extra) => `${lock.trimEnd()}\n\n  ${extra}: {}\n`;
    const other = { ...manifest, scripts: { ...manifest.scripts, 'db:lint': 'x' }, devDependencies: { ...manifest.devDependencies, dbmate: '2.39.0' } };

    let dir;
    let base;
    const git = (...args) => {
      const out = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=', '-c', 'core.autocrlf=false', ...args], { cwd: dir, encoding: 'utf8' });
      assert.equal(out.status, 0, `${args.join(' ')}: ${out.stderr}`);
      return out.stdout.trim();
    };
    const commit = (files) => {
      for (const [file, text] of Object.entries(files)) text === undefined ? rmSync(path.join(dir, file)) : writeFileSync(path.join(dir, file), text);
      git('add', '-A');
      git('commit', '-q', '-m', 'x');
      return git('rev-parse', 'HEAD');
    };
    before(() => {
      dir = mkdtempSync(path.join(tmpdir(), 'factory-mutate-packages-'));
      git('init', '-q');
      base = commit({ 'package.json': JSON.stringify(manifest), 'pnpm-lock.yaml': lock });
    });
    after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }));

    for (const { name, files, skips } of [
      { name: 'another package and another script', files: { 'package.json': JSON.stringify(other), 'pnpm-lock.yaml': lastSnapshots('zz@1.0.0') }, skips: true },
      { name: 'the lock file alone', files: { 'pnpm-lock.yaml': lastSnapshots('zz@1.0.0') }, skips: true },
      { name: 'another package, and a file it reads', files: { 'package.json': JSON.stringify(other), '.gitattributes': 'x' } },
      { name: 'the wanted version of a package it uses', files: { 'package.json': JSON.stringify({ ...manifest, devDependencies: { ...manifest.devDependencies, ajv: '9.0.0' } }) } },
      { name: 'its own command', files: { 'package.json': JSON.stringify({ ...manifest, scripts: { ...manifest.scripts, 'factory:mutate': 'true' } }) } },
      { name: 'a script that an install runs', files: { 'package.json': JSON.stringify({ ...manifest, scripts: { ...manifest.scripts, postinstall: 'x' } }) } },
      { name: 'the Node version', files: { 'package.json': JSON.stringify({ ...manifest, devEngines: {} }) } },
      { name: 'the locked files of a package it uses', files: { 'pnpm-lock.yaml': lock.replace(/(\n {2}yaml@[^\n]*\n {4}resolution: \{integrity: sha512-)/, '$1x') } },
      { name: 'a package that one of them needs', files: { 'pnpm-lock.yaml': edited(`${needed[1]}@${needed[2]}:\n    resolution: {integrity: sha512-`, `${needed[1]}@${needed[2]}:\n    resolution: {integrity: sha512-x`) } },
      { name: 'a setting of the lock file', files: { 'pnpm-lock.yaml': edited('autoInstallPeers: true', 'autoInstallPeers: false') } },
      { name: 'pnpm itself', files: { 'pnpm-lock.yaml': edited(`version: ${manifest.devEngines.packageManager.version}`, 'version: 1.0.0') } },
      { name: 'a lock file it cannot read', files: { 'pnpm-lock.yaml': 'lockfileVersion: 10\n' } },
      { name: 'a lock file with a key twice', files: { 'pnpm-lock.yaml': `${lastSnapshots('zz@1.0.0')}  zz@1.0.0: {}\n` } },
      { name: 'a removed lock file', files: { 'pnpm-lock.yaml': undefined } },
    ]) {
      it(`${skips ? 'skips' : 'runs'}: ${name}`, () => {
        git('reset', '-q', '--hard', base);
        assert.notEqual(commit(files), base);
        const reason = skipReason(base, dir);
        if (skips) assert.match(reason, /pnpm-lock\.yaml changed since [0-9a-f]{40} only in what this check does not use$/);
        else assert.equal(reason, undefined);
      });
    }
  });

  it('a skipped run says so and exits 0; a bad --since is refused', () => {
    const run = (...args) => spawnSync(process.execPath, ['tools/factory/mutate.mjs', ...args], { cwd: ROOT, encoding: 'utf8' });
    const head = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).stdout.trim();
    const skipped = run('--since', head);
    assert.equal(skipped.status, 0, skipped.stderr);
    assert.match(skipped.stdout, /^factory mutation skipped: none of the 0 files changed since [0-9a-f]{40} is read by this check$/m);
    for (const bad of [['--since'], ['--since', head, '--since'], ['--since', '--since', head]]) {
      const missing = run(...bad);
      assert.equal(missing.status, 2, bad.join(' '));
      assert.match(missing.stderr, /--since needs a git ref/);
    }
  });

  it('with two --since, no change since either one is enough to skip it (FD-020)', () => {
    const head = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).stdout.trim();
    const unknown = '0'.repeat(40);
    for (const refs of [[head, unknown], [unknown, head]]) {
      const out = spawnSync(process.execPath, ['tools/factory/mutate.mjs', ...refs.flatMap((ref) => ['--since', ref]), '--jobs', '0'], { cwd: ROOT, encoding: 'utf8' });
      assert.equal(out.status, 0, out.stderr);
      assert.match(out.stdout, /^factory mutation skipped: /m);
    }
    const neither = spawnSync(process.execPath, ['tools/factory/mutate.mjs', '--since', unknown, '--since', unknown, '--jobs', '0'], { cwd: ROOT, encoding: 'utf8' });
    assert.equal(neither.status, 2);
    assert.match(neither.stderr, /--jobs must be a positive integer/, 'it is not skipped, so it reaches the job count');
  });
});

it('by default a core stays free and no more than six mutants run at once (FD-014 item 5)', () => {
  assert.deepEqual([1, 2, 4, 7, 16].map(defaultJobs), [1, 1, 3, 6, 6]);
});
