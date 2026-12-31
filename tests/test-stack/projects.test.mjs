// G-030 and G-034 (ADR-0032 Decisions 1, 5 and 7): one root Vitest config runs every package's and app's tests and is
// the only Vitest config that sets coverage, so no package can bypass the floor file; the nightly job runs the property
// tests with the nightly profile; and the documents name the test-support package that exists.
// Run: node --test tests/test-stack/projects.test.mjs (after pnpm install).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { globSync, readFileSync } from 'node:fs';
import { dirname, join, matchesGlob } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parse } from 'yaml';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (rel) => readFileSync(join(ROOT, rel), 'utf8');
const posix = (p) => p.replaceAll('\\', '/');
const NOT_SOURCE = ['**/node_modules/**', '.claude/**', '.agents/**', '.codex/**'];
const FLOOR_READERS = ['vitest.config.mjs', 'stryker.fixture.config.mjs'];
// they need Docker, so only `pnpm test:int` runs them, which the G-032 test below checks
const INTEGRATION = '**/*.int.test.*';

test('G-030: every workspace package with tests is a Vitest project and only the root and Stryker fixture configs set coverage', async () => {
  const listed = spawnSync(process.execPath, [join(ROOT, 'node_modules/vitest/vitest.mjs'), 'list', '--json'], { cwd: ROOT, encoding: 'utf8', env: { ...process.env, CI: '1' } });
  assert.equal(listed.status, 0, `${listed.stdout}${listed.stderr}`);
  const files = new Set(JSON.parse(listed.stdout.slice(listed.stdout.indexOf('['))).map((t) => posix(t.file).slice(posix(ROOT).length + 1)));
  const testFiles = globSync('{packages,apps}/*/**/*.test.{ts,tsx}', { cwd: ROOT, exclude: [...NOT_SOURCE, INTEGRATION] }).map(posix);
  assert.ok(testFiles.length > 0, 'the workspace has Vitest tests');
  for (const rel of testFiles) assert.ok(files.has(rel), `${rel} is not run by the root Vitest config`);

  const { default: config } = await import(pathToFileURL(join(ROOT, 'vitest.config.mjs')).href);
  const { coverageThresholds } = await import(pathToFileURL(join(ROOT, 'tools/test/coverage-thresholds.mjs')).href);
  assert.equal(config.test.coverage.provider, 'v8');
  assert.equal(config.test.coverage.thresholds, coverageThresholds, 'the root config passes the floor file to Vitest unchanged');

  const configs = globSync('**/{vitest,vite,vitest.workspace,stryker}*.config.{js,mjs,cjs,ts,mts,cts,json}', { cwd: ROOT, exclude: NOT_SOURCE }).map(posix);
  for (const rel of configs.filter((c) => !FLOOR_READERS.includes(c))) {
    const text = read(rel);
    assert.doesNotMatch(text, /coverage|thresholds/, `${rel} sets coverage; only the root config may (Vitest reads it only there)`);
  }
  for (const rel of FLOOR_READERS) assert.ok(configs.includes(rel), `${rel} exists`);
});

function listedFiles(...args) {
  const r = spawnSync(process.execPath, [join(ROOT, 'node_modules/vitest/vitest.mjs'), 'list', '--filesOnly', '--json', ...args], { cwd: ROOT, encoding: 'utf8', env: { ...process.env, CI: '1' } });
  assert.equal(r.status, 0, `${r.stdout}${r.stderr}`);
  return JSON.parse(r.stdout.slice(r.stdout.indexOf('['))).map((t) => posix(t.file).slice(posix(ROOT).length + 1)).sort();
}

test('G-032: test:int looks in apps/ too, which has no integration test yet', async () => {
  const { default: config } = await import(pathToFileURL(join(ROOT, 'tools/test/vitest.int.config.mjs')).href);
  for (const rel of ['apps/server/src/modules/inventory/stock.int.test.ts', 'packages/db/src/schema.int.test.ts']) {
    assert.ok(config.test.include.some((glob) => matchesGlob(rel, glob)), rel);
  }
});

test('G-032: integration tests run only under test:int', () => {
  const onDisk = globSync(`{packages,apps}/${INTEGRATION}`, { cwd: ROOT, exclude: NOT_SOURCE }).map(posix).sort();
  assert.ok(onDisk.length > 0, 'the workspace has integration tests');

  assert.deepEqual(listedFiles('--config', 'tools/test/vitest.int.config.mjs'), onDisk);
  assert.deepEqual(listedFiles().filter((rel) => onDisk.includes(rel)), [], 'exclude **/*.int.test.ts in the vitest.config of the package');
});

test('G-030: the nightly workflow runs pnpm test with the nightly property profile', () => {
  const workflow = parse(read('.github/workflows/nightly.yml'));
  assert.ok(workflow.on.schedule?.length > 0, 'the workflow runs on a schedule');
  const steps = Object.values(workflow.jobs).flatMap((job) => job.steps ?? []);
  const property = steps.find((step) => /(^|\n)\s*pnpm test\s*($|\n)/.test(step.run ?? ''));
  assert.ok(property, 'a step runs pnpm test');
  assert.equal(property.env?.FC_PROFILE, 'nightly');
  assert.match(String(property.env?.FC_SEED ?? ''), /\S/, 'the step passes a seed, which the run prints');
  const settings = read('packages/test-support/src/property.ts');
  for (const name of ['FC_PROFILE', 'FC_SEED']) assert.ok(settings.includes(`'${name}'`), `property.ts reads ${name}`);
});

test('G-030: every workflow job that runs pnpm test checks out full history, which the benchmark test reads (FD-014)', () => {
  let found = 0;
  for (const file of ['ci.yml', 'nightly.yml']) {
    for (const [id, job] of Object.entries(parse(read(`.github/workflows/${file}`)).jobs)) {
      if (!job.steps?.some((step) => /(^|\n)\s*pnpm test\s*($|\n)/.test(step.run ?? ''))) continue;
      found++;
      const checkout = job.steps.find((step) => step.uses?.startsWith('actions/checkout@'));
      assert.equal(checkout?.with?.['fetch-depth'], 0, `${file} ${id}`);
    }
  }
  assert.equal(found, 2);
});

test('T0-027: TECH_STACK.md and TEST_INFRASTRUCTURE.md name the test-support package that exists', () => {
  const manifest = JSON.parse(read('packages/test-support/package.json'));
  assert.equal(manifest.name, '@repo/test-support');
  for (const rel of ['docs/architecture/TECH_STACK.md', 'docs/testing/TEST_INFRASTRUCTURE.md']) {
    const text = read(rel);
    assert.ok(text.includes('`@repo/test-support`') && text.includes('`packages/test-support`'), `${rel} names the package and its folder`);
  }
  const heading = read('docs/testing/TEST_INFRASTRUCTURE.md').split('\n').find((line) => line.startsWith('## 2.'));
  assert.doesNotMatch(heading, /T0-027 fixes/, 'section 2 no longer calls the name undecided');
});
