// G-032: what `pnpm test:int` starts (tools/test/run-int.mjs). pnpm passes the `--` of `pnpm test:int -- <name>` on, and
// Vitest does not take what follows a `--` for a filter, so the runner removes it.
// Run: node --test tests/test-stack/int-runner.test.mjs (after pnpm install; needs no Docker)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { RYUK_IMAGE, vitestArgs } from '../../tools/test/run-int.mjs';
import intConfig from '../../tools/test/vitest.int.config.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const RUN = ['run', '--config', 'tools/test/vitest.int.config.mjs'];

test('G-032: a filter is passed on without its --', () => {
  assert.deepEqual(vitestArgs(['--', 'inventory']), [...RUN, 'inventory']);
  assert.deepEqual(vitestArgs(['inventory']), [...RUN, 'inventory']);
  assert.deepEqual(vitestArgs([]), RUN);
});

test('G-032: a property in an integration test gets the run settings of FC_PROFILE and FC_SEED', () => {
  assert.deepEqual(intConfig.test.setupFiles, [join(ROOT, 'packages/test-support/src/setup.ts')]);
});

const lastLine = (text) => text.trimEnd().split(/\r?\n/).at(-1);

function runInt(...args) {
  return runIntIn(ROOT, ...args);
}

function runIntIn(root, ...args) {
  const env = { ...process.env, NO_COLOR: '1' };
  delete env.NODE_TEST_CONTEXT;
  const r = spawnSync(process.execPath, [join(root, 'tools/test/run-int.mjs'), '--', ...args], { cwd: root, encoding: 'utf8', timeout: 60_000, env });
  return { status: r.status, stdout: r.stdout, output: `${r.stdout}${r.stderr}` };
}

test('G-032: pnpm test:int fails when its filter matches no file, and says so last', () => {
  const { status, stdout, output } = runInt('no-such-module');

  assert.equal(status, 1, output);
  assert.match(output, /No test files found/);
  assert.equal(lastLine(stdout), 'pnpm test:int: failed');
});

test('G-032: pnpm test:int gives Vitest the pinned cleanup image and ends with its summary', (t) => {
  const root = realpathSync.native(mkdtempSync(join(tmpdir(), 'int-runner-')));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const file of ['run-int.mjs', 'run-filtered.mjs']) cpSync(join(ROOT, 'tools/test', file), join(root, 'tools/test', file));
  mkdirSync(join(root, 'node_modules/vitest'), { recursive: true });
  writeFileSync(join(root, 'node_modules/vitest/vitest.mjs'), 'console.log(process.env.RYUK_CONTAINER_IMAGE, ...process.argv.slice(2));\n');

  const { status, output } = runIntIn(root, 'inventory');

  assert.equal(status, 0, output);
  assert.equal(output, `${RYUK_IMAGE} ${RUN.join(' ')} inventory\npnpm test:int: the integration tests passed\n`);
});

// the whole output, so it neither says that the tests passed nor advises a command that loses the filter or the image pin (G-032)
for (const [args, option] of [
  [['no-such-module', '--passWithNoTests'], '--passWithNoTests'],
  [['--help'], '--help'],
  [['harness', '-t', 'no such test'], '-t'],
  [['clone-a', '--reporter=verbose'], '--reporter=verbose'],
]) {
  test(`G-032: pnpm test:int -- ${args.join(' ')} is refused, and only a file filter is advised`, () => {
    const { status, output } = runInt(...args);

    assert.equal(status, 1, output);
    assert.equal(output, `pnpm test:int takes file filters only (pnpm test:int -- <name>), not the option ${option}\n`);
  });
}

test('G-032: pnpm test:int refuses the location of one test, because it would run a part of a file', () => {
  const { status, output } = runInt('packages/test-support/src/postgres.int.test.ts:10');

  assert.equal(status, 1, output);
  assert.equal(output, 'pnpm test:int takes file filters only (pnpm test:int -- <name>), not the location packages/test-support/src/postgres.int.test.ts:10\n');
});

test('T0-148: the install scripts that testcontainers brings are refused', () => {
  const { allowBuilds } = parse(readFileSync(join(ROOT, 'pnpm-workspace.yaml'), 'utf8'));
  for (const name of ['ssh2', 'cpu-features', 'protobufjs']) assert.equal(allowBuilds[name], false, name);
});

test('G-032: pnpm test:int starts the runner, and the cleanup container is pinned by digest', () => {
  const { scripts } = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
  assert.equal(scripts['test:int'], 'node tools/test/run-int.mjs');
  assert.match(RYUK_IMAGE, /^testcontainers\/ryuk@sha256:[0-9a-f]{64}$/);
});
