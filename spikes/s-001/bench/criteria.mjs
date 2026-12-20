// The functional pass criteria AC-5 to AC-10, derived from the checks that prove them (founder decision 2026-12-20,
// audit finding 16): runs each check, records every test's result per arm, and writes evidence/criteria-checks.json,
// which summarize.mjs turns into the criteria rows of results.json. Needs no docker.
// Usage: node spikes/s-001/bench/criteria.mjs   (then node spikes/s-001/bench/summarize.mjs)
//   AC-5, AC-6, AC-7: spikes/s-001/checks/openapi.test.mjs (per arm by "arm A" / "arm B" in the test name)
//   AC-7:             pnpm --filter @repo/s001-clients typecheck (an error inside armA() or armB() counts for that arm)
//   AC-8, AC-9, AC-10: each arm's Vitest suite
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(here, '../../..');
export const CRITERIA_FILE = path.join(here, '../evidence/criteria-checks.json');
export const CRITERION_IDS = ['AC-5', 'AC-6', 'AC-7', 'AC-8', 'AC-9', 'AC-10'];
const ARM_PACKAGES = { a: '@repo/s001-arm-nest', b: '@repo/s001-arm-fastify' };
const shell = process.platform === 'win32';

const idOf = (name) => /\bS-001 (AC-\d+)\b/.exec(name)?.[1] ?? null;

/** Test results from node --test's TAP output: [{ name, passed }], leaf tests only. */
export function fromTap(text) {
  const results = [];
  for (const line of text.split('\n')) {
    const m = /^\s*(not )?ok \d+ - (.*?)(?: # .*)?$/.exec(line);
    if (m && idOf(m[2])) results.push({ name: m[2].trim(), passed: !m[1] });
  }
  return results;
}

/** Which arm a check belongs to: named "arm A" or "arm B", or both. */
export const armsOf = (name) => (/\barm A\b/.test(name) ? ['a'] : /\barm B\b/.test(name) ? ['b'] : ['a', 'b']);

/** tsc errors in clients.test-d.ts, by the function they fall in: armA() for arm A, armB() for arm B, else both. */
export function typecheckResults(source, output) {
  const lines = source.split('\n');
  const startA = lines.findIndex((l) => l.startsWith('export async function armA'));
  const startB = lines.findIndex((l) => l.startsWith('export async function armB'));
  const endB = lines.findIndex((l, i) => i > startB && l === '}');
  const errorLines = [...output.matchAll(/clients\.test-d\.ts\((\d+),\d+\): error/g)].map((m) => Number(m[1]) - 1);
  const failed = { a: false, b: false };
  for (const line of errorLines) {
    if (line > startA && line < startB) failed.a = true;
    else if (line > startB && line <= endB) failed.b = true;
    else failed.a = failed.b = true;
  }
  return ['a', 'b'].map((arm) => ({ arm, name: `S-001 AC-7 clients.test-d.ts arm${arm.toUpperCase()}() typechecks`, passed: !failed[arm] }));
}

/** Group results into { 'AC-n': { a: [{ check, passed }], b: [...] } } for AC-5 to AC-10. */
export function group(results) {
  const out = Object.fromEntries(CRITERION_IDS.map((id) => [id, { a: [], b: [] }]));
  for (const r of results) {
    const id = idOf(r.name);
    if (!out[id]) continue;
    for (const arm of r.arm ? [r.arm] : armsOf(r.name)) out[id][arm].push({ check: r.name, passed: r.passed });
  }
  for (const id of CRITERION_IDS) for (const arm of ['a', 'b']) out[id][arm].sort((x, y) => x.check.localeCompare(y.check));
  return out;
}

function vitestResults(arm) {
  const out = path.join(mkdtempSync(path.join(os.tmpdir(), 's001-criteria-')), `${arm}.json`);
  spawnSync('pnpm', ['--filter', ARM_PACKAGES[arm], 'exec', 'vitest', 'run', '--reporter=json', `--outputFile=${out}`], { cwd: REPO, encoding: 'utf8', shell });
  const report = JSON.parse(readFileSync(out, 'utf8'));
  return report.testResults.flatMap((f) => f.assertionResults.map((t) => ({ arm, name: t.title, passed: t.status === 'passed' })));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const tap = spawnSync(process.execPath, ['--test', '--test-reporter=tap', 'spikes/s-001/checks/openapi.test.mjs'], { cwd: REPO, encoding: 'utf8' });
  // TAP reports a describe() block like a test; only the tests inside it are checks
  const suites = new Set([...readFileSync(path.join(REPO, 'spikes/s-001/checks/openapi.test.mjs'), 'utf8').matchAll(/describe\('([^']+)'/g)].map((m) => m[1]));
  const checks = fromTap(tap.stdout).filter((r) => !suites.has(r.name));
  const tsc = spawnSync('pnpm', ['--filter', '@repo/s001-clients', 'typecheck'], { cwd: REPO, encoding: 'utf8', shell });
  const source = readFileSync(path.join(REPO, 'packages/s001-clients/src/clients.test-d.ts'), 'utf8');
  const results = [...checks, ...typecheckResults(source, `${tsc.stdout}${tsc.stderr}`), ...vitestResults('a'), ...vitestResults('b')];
  writeFileSync(CRITERIA_FILE, `${JSON.stringify(group(results), null, 2)}\n`);
  const failed = results.filter((r) => !r.passed && idOf(r.name) && CRITERION_IDS.includes(idOf(r.name)));
  console.log(`${results.length} results; ${failed.length} failed${failed.length ? `: ${failed.map((r) => r.name).join('; ')}` : ''}`);
}
