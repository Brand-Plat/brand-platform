// G-021: what `pnpm test:contract` starts (tools/test/run-contract.mjs): the *.contract.test.ts files, which need no Docker,
// so `pnpm test` runs them too. Its filter rules are those of `pnpm test:int` (tools/test/run-filtered.mjs).
// Run: node --test tests/test-stack/contract-runner.test.mjs (after pnpm install)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join, matchesGlob } from 'node:path';
import { fileURLToPath } from 'node:url';
import { vitestArgs } from '../../tools/test/run-contract.mjs';
import contractConfig from '../../tools/test/vitest.contract.config.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const CONFIG = 'tools/test/vitest.contract.config.mjs';
const COMPARISON = 'apps/server/test/contract/field-tables.contract.test.ts';

const start = (args) => {
  const env = { ...process.env, CI: '1', NO_COLOR: '1' };
  delete env.NODE_TEST_CONTEXT;
  const { status, stdout, stderr } = spawnSync(process.execPath, args, { cwd: ROOT, encoding: 'utf8', timeout: 120_000, env });
  return { status, stdout, output: `${stdout}${stderr}` };
};
const lastLine = (text) => text.trimEnd().split(/\r?\n/).at(-1);
const runContract = (...args) => start([join(ROOT, 'tools/test/run-contract.mjs'), '--', ...args]);

test('G-021: pnpm test:contract starts the runner', () => {
  const { scripts } = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));

  assert.equal(scripts['test:contract'], 'node tools/test/run-contract.mjs');
});

for (const [name, args, filters] of [
  ['a filter after -- is passed on without it', ['--', 'search'], ['search']],
  ['a filter is passed on', ['search'], ['search']],
  ['no filter runs every file', [], []],
]) {
  test(`G-021: ${name}`, () => {
    assert.deepEqual(vitestArgs(args), ['run', '--config', CONFIG, ...filters]);
  });
}

test('G-021: test:contract looks in apps/ and packages/, for contract tests only', () => {
  const files = ['apps/server/src/modules/search/search.contract.test.ts', 'packages/contracts/src/x.contract.test.ts', 'apps/server/src/openapi.test.ts'];

  assert.deepEqual(files.map((file) => contractConfig.test.include.some((glob) => matchesGlob(file, glob))), [true, true, false]);
});

test('G-021: a contract test gets the run settings of FC_PROFILE and FC_SEED, and nothing starts before it', () => {
  const { setupFiles, globalSetup, projects } = contractConfig.test;

  assert.deepEqual(setupFiles, [join(ROOT, 'packages/test-support/src/setup.ts')]);
  assert.deepEqual([globalSetup, projects], [undefined, undefined]);
});

test('G-021: pnpm test runs the contract tests too', () => {
  const { status, output } = start([join(ROOT, 'node_modules/vitest/vitest.mjs'), 'list', '--filesOnly', 'contract.test']);

  assert.equal(status, 0, output);
  assert.ok(output.replaceAll('\\', '/').includes(COMPARISON), output);
});

test('G-021: pnpm test:contract with a filter runs the matching file and ends with its summary', () => {
  const { status, output } = runContract('field-tables');

  assert.equal(status, 0, output);
  assert.match(output, /Test Files\s+1 passed/);
  assert.equal(lastLine(output), 'pnpm test:contract: the contract tests passed');
});

test('G-021: pnpm test:contract fails when its filter matches no file, and says so last', () => {
  const { status, stdout, output } = runContract('no-such-module');

  assert.equal(status, 1, output);
  assert.match(output, /No test files found/);
  assert.equal(lastLine(stdout), 'pnpm test:contract: failed');
});

for (const [args, option] of [
  [['no-such-module', '--passWithNoTests'], '--passWithNoTests'],
  [['--help'], '--help'],
  [['field-tables', '-t', 'no such test'], '-t'],
]) {
  test(`G-021: pnpm test:contract -- ${args.join(' ')} is refused`, () => {
    const { status, output } = runContract(...args);

    assert.equal(status, 1, output);
    assert.equal(output, `pnpm test:contract takes file filters only (pnpm test:contract -- <name>), not the option ${option}\n`);
  });
}

for (const location of [`${COMPARISON}:118`, `./${COMPARISON}:118`, `${COMPARISON.replaceAll('/', '\\')}:118`, `${COMPARISON}:1-9`, 'field-tables:1']) {
  test(`G-021: pnpm test:contract -- ${location} is refused, because it would run a part of a file`, () => {
    const { status, output } = runContract(location);

    assert.equal(status, 1, output);
    assert.equal(output, `pnpm test:contract takes file filters only (pnpm test:contract -- <name>), not the location ${location}\n`);
  });
}
