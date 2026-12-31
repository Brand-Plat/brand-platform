// G-081 (ADR-0032 Decisions 3 and 8): the root Playwright config, what tests/e2e/ may hold, and the CI job that runs the
// integration and browser suites.
// Run: node --test tests/test-stack/e2e-config.test.mjs (after pnpm install).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { globSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parse } from 'yaml';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (rel) => readFileSync(join(ROOT, rel), 'utf8');
// every extension Playwright takes a test from: https://playwright.dev/docs/api/class-testconfig#test-config-test-match
const BROWSER_TESTS = 'tests/e2e/**/*.{ts,tsx,mts,cts,js,jsx,mjs,cjs}';
const CONFIG = pathToFileURL(join(ROOT, 'playwright.config.ts')).href;
const PRINT = `const { default: c } = await import(${JSON.stringify(CONFIG)});
console.log(JSON.stringify({ testDir: c.testDir, retries: c.retries, forbidOnly: c.forbidOnly, reporter: c.reporter, projects: c.projects }));`;

// playwright.config.ts (T0-148) reads CI when it is loaded, so each case loads it in a process of its own
function config({ ci }) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => name !== 'CI'));
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', PRINT], { cwd: ROOT, encoding: 'utf8', env: ci ? { ...env, CI: 'true' } : env });
  assert.equal(r.status, 0, r.stderr);
  return JSON.parse(r.stdout);
}

test('G-081: in CI a failed browser test is retried once', () => {
  assert.equal(config({ ci: true }).retries, 1);
});

test('G-081: outside CI a failed browser test is never retried', () => {
  assert.equal(config({ ci: false }).retries, 0);
});

test('G-081: test.only fails the run in CI alone', () => {
  assert.equal(config({ ci: true }).forbidOnly, true);
  assert.equal(config({ ci: false }).forbidOnly, false);
});

test('G-081: the list reporter, which names a retried test as flaky, reports the tests of tests/e2e', () => {
  const { reporter, testDir } = config({ ci: true });
  assert.equal(reporter, 'list');
  assert.equal(testDir, 'tests/e2e');
});

test('G-081: nothing but the config sets how often a browser test is retried', () => {
  assert.equal(JSON.parse(read('package.json')).scripts['test:e2e'], 'playwright test');
  assert.equal(config({ ci: true }).projects, undefined, 'a project can set retries of its own');
  for (const rel of globSync(BROWSER_TESTS, { cwd: ROOT })) assert.doesNotMatch(read(rel), /\bretries\b/, rel);
});

test('G-081: no browser test compares screenshots', () => {
  const files = globSync(BROWSER_TESTS, { cwd: ROOT });
  assert.ok(files.length > 0, 'there are browser tests');
  for (const rel of files) assert.doesNotMatch(read(rel), /toHaveScreenshot|toMatchSnapshot/, rel);
});

test('G-081: no test of a fixture page is among the journeys, which the factory takes for a real suite (FD-001)', () => {
  const usesFixturePage = (rel) => read(rel).includes('pages/');
  assert.ok(globSync('tests/e2e/*.spec.ts', { cwd: ROOT }).some(usesFixturePage), 'the fixture tests are in tests/e2e itself');
  assert.deepEqual(globSync('tests/e2e/journeys/**/*.spec.ts', { cwd: ROOT }).filter(usesFixturePage), []);
});

test('T0-148: one Playwright version is installed', () => {
  const versions = new Set([...read('pnpm-lock.yaml').matchAll(/^ {2}playwright-core@([^:(]+)/gm)].map((m) => m[1]));
  const pinned = (rel) => JSON.parse(read(rel)).devDependencies['@playwright/test'];
  assert.deepEqual([...versions], [pinned('package.json')]);
  assert.equal(pinned('apps/storefront/package.json'), pinned('package.json'));
});

test('G-032: harness-gate runs both suites and gates needs it', () => {
  const { jobs } = parse(read('.github/workflows/ci.yml'));
  const commands = jobs['harness-gate'].steps.map((step) => step.run);
  for (const command of ['pnpm test:int', 'pnpm test:e2e']) assert.ok(commands.includes(command), command);
  assert.ok(jobs.gates.needs.includes('harness-gate'));
  for (const id of ['G-032', 'G-081']) {
    const gate = parse(read(`docs/testing/gates/${id}.yaml`));
    assert.deepEqual([gate.when, gate.blocking, gate.owner, gate.status, gate.ci_job], [['pr'], 'yes', 'T0-148', 'exists', 'harness-gate'], id);
  }
});
