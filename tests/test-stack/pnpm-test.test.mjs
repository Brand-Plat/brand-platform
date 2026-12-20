// G-030 (ADR-0032 Decision 1): one `pnpm test` runs the Vitest projects, the node --test suites and the Python tool
// tests. The Python step finds its interpreter as tools/factory/runtime/python.mjs does: this checkout's .venv, then the
// main checkout's .venv, then a python3 or python on the PATH that has PyYAML; with none it fails, never skips.
// Run: node --test tests/test-stack/pnpm-test.test.mjs (after pnpm install; needs git and a Python).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, globSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { resolvePython } from '../../tools/factory/runtime/python.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const SCRIPTS = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).scripts;
const RUNNER = 'tools/test/run-python-tests.mjs';
const WRAPPER = 'tools/test/run-tests.mjs';
const SETUP_COMMAND = 'uv venv && uv pip install -r tools/requirements.txt';
const posix = (p) => p.replaceAll('\\', '/');

test('G-030: pnpm test runs Vitest, node --test and the Python tool tests', async () => {
  // the root script runs the wrapper, which clears the git variables a hook exports before each step
  assert.deepEqual(SCRIPTS.test.trim().split(/\s+/), ['node', WRAPPER], SCRIPTS.test);
  const { STEPS } = await import(pathToFileURL(join(ROOT, WRAPPER)).href);
  const steps = STEPS.map((step) => [step.command, ...step.args]);
  assert.deepEqual(steps.map((words) => words[0]), ['vitest', 'node', 'node']);
  assert.deepEqual(steps[0], ['vitest', 'run']);
  assert.equal(steps[1][1], '--test');
  assert.deepEqual(steps[2], ['node', RUNNER]);
  // every node suite under tests/ runs, except the Stryker fixture proof, which has its own script and CI step; on the
  // S-001 spike branch the spike's own suites run too, so its checks are proved at the head (founder decision, 2026-12-20)
  const all = globSync(['tests/**/*.test.mjs', 'spikes/s-001/**/*.test.mjs'], { cwd: ROOT }).map(posix).sort();
  assert.ok(all.some((rel) => rel.startsWith('spikes/s-001/')), 'the S-001 spike suites are missing');
  const reached = new Set(steps[1].slice(2).flatMap((glob) => globSync(glob, { cwd: ROOT })).map(posix));
  const stryker = 'tests/test-stack/stryker.test.mjs';
  assert.ok(!reached.has(stryker), 'pnpm test must not run the Stryker fixture proof (ADR-0032 Decision 10)');
  assert.deepEqual([...reached].sort(), all.filter((rel) => rel !== stryker));
  assert.deepEqual(SCRIPTS['test:stryker-fixture'].trim().split(/\s+/), ['node', '--test', stryker]);
});

// A Python that can make the fixture virtual environments: the one the repository's own tools use.
const run = async (name, args) => ({ code: spawnSync(name, args, { stdio: 'ignore' }).status });
const mainCheckout = dirname(spawnSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], { cwd: ROOT, encoding: 'utf8' }).stdout.trim());
const PYTHON = await resolvePython(run, [ROOT, mainCheckout]);
const GIT_DIR = spawnSync('git', ['--exec-path'], { encoding: 'utf8' }).stdout.trim();

const git = (cwd, ...args) => {
  const r = spawnSync('git', args, { cwd, encoding: 'utf8' });
  assert.equal(r.status, 0, `git ${args.join(' ')}: ${r.stderr}`);
};

// A throwaway repository with the runner, the lookup it shares with the factory, and the given Python tests.
function repository(tests, { venv = true } = {}) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'python-tests-')));
  for (const rel of [RUNNER, 'tools/factory/runtime/python.mjs']) {
    mkdirSync(dirname(join(dir, rel)), { recursive: true });
    copyFileSync(join(ROOT, rel), join(dir, rel));
  }
  for (const [rel, text] of Object.entries(tests)) {
    mkdirSync(dirname(join(dir, rel)), { recursive: true });
    writeFileSync(join(dir, rel), text);
  }
  if (venv) {
    const r = spawnSync(PYTHON, ['-m', 'venv', '--without-pip', join(dir, '.venv')], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
  }
  writeFileSync(join(dir, '.gitignore'), '.venv/\n');
  git(dir, 'init', '-q');
  git(dir, 'add', '.');
  git(dir, '-c', 'user.name=t', '-c', 'user.email=t@example.test', '-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'fixture');
  return dir;
}

const runner = (cwd, env = process.env) => {
  const r = spawnSync(process.execPath, [RUNNER], { cwd, encoding: 'utf8', env });
  return { code: r.status, out: `${r.stdout}${r.stderr}` };
};
// The interpreter's prefix, printed by a fixture test, says which virtual environment ran it.
const PREFIX = "import sys\nprint('prefix=' + sys.prefix)\n";
const ranIn = (out, dir) => {
  const prefix = /prefix=(.*)/.exec(out)?.[1]?.trim() ?? '';
  return posix(prefix).toLowerCase() === posix(join(dir, '.venv')).toLowerCase();
};

test('G-030: a failing Python tool test fails the Python step', () => {
  const ok = { 'tools/test_ok.py': PREFIX, 'tools/tasks/test_nested.py': "print('nested ran')\n" };
  const dir = repository(ok);
  try {
    const pass = runner(dir);
    assert.equal(pass.code, 0, pass.out);
    assert.ok(ranIn(pass.out, dir), `this checkout's .venv runs the tests: ${pass.out}`);
    assert.match(pass.out, /nested ran/, 'a test in a subfolder of tools/ runs too');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  const failing = repository({ ...ok, 'tools/test_bad.py': 'raise SystemExit(1)\n' });
  try {
    const fail = runner(failing);
    assert.notEqual(fail.code, 0, fail.out);
    assert.match(fail.out, /tools\/test_bad\.py/);
  } finally {
    rmSync(failing, { recursive: true, force: true });
  }
});

test("G-030: in a git worktree with no .venv the main checkout's .venv runs the Python tests", () => {
  const main = repository({ 'tools/test_ok.py': PREFIX });
  const worktree = `${main}-worktree`;
  try {
    git(main, 'worktree', 'add', '-q', worktree);
    const r = runner(worktree);
    assert.equal(r.code, 0, r.out);
    assert.ok(ranIn(r.out, main), `the main checkout's .venv runs the tests: ${r.out}`);
  } finally {
    rmSync(worktree, { recursive: true, force: true });
    rmSync(main, { recursive: true, force: true });
  }
});

test('G-030: with no virtual environment and no Python with PyYAML it fails with the setup command', () => {
  const dir = repository({ 'tools/test_ok.py': PREFIX }, { venv: false });
  try {
    // only git on the PATH: no python3 or python can be found
    const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => key.toUpperCase() !== 'PATH'));
    const r = runner(dir, { ...env, PATH: GIT_DIR });
    assert.notEqual(r.code, 0, r.out);
    assert.ok(r.out.includes(SETUP_COMMAND), r.out);
    assert.doesNotMatch(r.out, /prefix=/, 'no test ran');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// The variables git exports to a hook (githooks(5)). If a test inherits them, its fixture's `git init` and `git commit`
// act on the repository that ran the hook instead of the fixture's folder.
const HOOK_VARIABLES = ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_OBJECT_DIRECTORY', 'GIT_ALTERNATE_OBJECT_DIRECTORIES', 'GIT_COMMON_DIR', 'GIT_PREFIX'];
const withoutHookVariables = (env) => Object.fromEntries(Object.entries(env).filter(([key]) => !HOOK_VARIABLES.includes(key)));
// A node suite that builds a throwaway repository, as many of the repository's suites do.
const WRITES_GIT = `import { test } from 'node:test';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('builds a throwaway repository', () => {
  const dir = mkdtempSync(join(tmpdir(), 'fixture-repo-'));
  const git = (...args) => spawnSync('git', args, { cwd: dir, encoding: 'utf8' });
  git('init', '-q');
  writeFileSync(join(dir, 'a.md'), 'fixture\\n');
  git('add', 'a.md');
  git('-c', 'user.name=t', '-c', 'user.email=t@example.test', '-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'fixture');
  writeFileSync(process.env.FIXTURE_MARKER, 'ran');
});
`;

test('G-030: pnpm test clears the git variables a hook exports, so a fixture cannot write into the calling repository', () => {
  const scratch = realpathSync(mkdtempSync(join(tmpdir(), 'hook-scratch-')));
  const work = realpathSync(mkdtempSync(join(tmpdir(), 'test-wrapper-')));
  const clean = withoutHookVariables(process.env);
  const scratchGit = (...args) => spawnSync('git', ['-C', scratch, ...args], { encoding: 'utf8', env: clean }).stdout;
  scratchGit('init', '-q');
  writeFileSync(join(scratch, 'keep.md'), 'scratch\n');
  scratchGit('add', 'keep.md');
  scratchGit('-c', 'user.name=s', '-c', 'user.email=s@example.test', '-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'scratch');
  const state = () => ({
    config: readFileSync(join(scratch, '.git/config'), 'utf8'),
    head: readFileSync(join(scratch, '.git/HEAD'), 'utf8'),
    refs: scratchGit('for-each-ref', '--format=%(refname) %(objectname)'),
  });
  const before = state();
  assert.match(before.refs, /refs\/heads\/\S+ [0-9a-f]{40}/, 'the scratch repository has a commit');

  // the wrapper and the runners it starts, a Vitest step that passes, and the suite above as the node step
  for (const rel of [WRAPPER, RUNNER, 'tools/factory/runtime/python.mjs']) {
    mkdirSync(dirname(join(work, rel)), { recursive: true });
    copyFileSync(join(ROOT, rel), join(work, rel));
  }
  const files = {
    'vitest.config.mjs': "export default { test: { include: ['ok.test.mjs'] } };\n",
    'ok.test.mjs': "import { expect, test } from 'vitest';\ntest('ok', () => expect(1).toBe(1));\n",
    'tests/fixture/writes-git.test.mjs': WRITES_GIT,
    'tools/test_ok.py': "print('ok')\n",
  };
  for (const [rel, text] of Object.entries(files)) {
    mkdirSync(dirname(join(work, rel)), { recursive: true });
    writeFileSync(join(work, rel), text);
  }
  const link = join(work, 'node_modules');
  symlinkSync(join(ROOT, 'node_modules'), link, 'junction');
  const marker = join(work, 'fixture-ran');
  try {
    // what a pre-push hook in the scratch repository hands to `pnpm test`
    const env = { ...clean, GIT_DIR: join(scratch, '.git'), GIT_INDEX_FILE: join(scratch, '.git/index'), FIXTURE_MARKER: marker, CI: '1' };
    delete env.NODE_TEST_CONTEXT; // set by this test run; with it the wrapper's node --test would skip its files
    const r = spawnSync(process.execPath, [WRAPPER], { cwd: work, encoding: 'utf8', env });
    const out = `${r.stdout}${r.stderr}`;
    assert.ok(existsSync(marker), `the node step ran the fixture suite: ${out}`);
    assert.deepEqual(state(), before, 'the scratch repository is unchanged');
  } finally {
    unlinkSync(link); // remove the link itself first, so the cleanup never reaches the real folder
    rmSync(work, { recursive: true, force: true });
    rmSync(scratch, { recursive: true, force: true });
  }
});

test('G-030: pnpm test drops the configuration a `git -c` caller passes on, and keeps the rest of the environment', async () => {
  const { withoutHookVariables } = await import('../../tools/test/run-tests.mjs');
  const env = withoutHookVariables({
    PATH: '/bin',
    GIT_CONFIG_PARAMETERS: "'credential.helper'='!gh auth git-credential'",
    GIT_CONFIG_COUNT: '1',
    GIT_CONFIG_KEY_0: 'credential.helper',
    GIT_CONFIG_VALUE_0: '!gh auth git-credential',
    GIT_AUTHOR_NAME: 'kept',
  });
  assert.deepEqual(env, { PATH: '/bin', GIT_AUTHOR_NAME: 'kept' });
});

test('G-030: pnpm test with a filter runs only the matching Vitest tests, and a filter that matches nothing fails', () => {
  const runner = (...args) => {
    const env = { ...process.env, CI: '1' };
    delete env.NODE_TEST_CONTEXT;
    const r = spawnSync(process.execPath, [join(ROOT, 'tools/test/run-tests.mjs'), ...args], { cwd: ROOT, encoding: 'utf8', env });
    return { code: r.status, out: `${r.stdout}${r.stderr}` };
  };
  const matching = runner('--', 'packages/test-support/src/property');
  assert.equal(matching.code, 0, matching.out);
  assert.match(matching.out, /only Vitest runs/);
  assert.doesNotMatch(matching.out, /python tool tests/, 'the node and Python steps are not run');
  const none = runner('--', 'no-such-module');
  assert.notEqual(none.code, 0, none.out);
  assert.match(none.out, /No test files found/);
});
