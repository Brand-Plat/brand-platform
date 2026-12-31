#!/usr/bin/env node
// Mutation check for the factory validator (gate G-068): removes each rule from tools/factory/validate.mjs in turn,
// by turning one `problems.push(` into a call that records nothing, and requires tests/factory/validate.test.mjs to
// fail for every one, with an assertion failure (a crash does not count). A rule no test notices is reported,
// and the exit code is 1. The only mutation is deleting a rule's report; a weakened condition is not tried.
//   node tools/factory/mutate.mjs [--jobs N] [--since REF]...
// With --since, it runs only if a file it reads changed between REF and HEAD (tools/factory/mutate-inputs.mjs). If git
// cannot answer, it runs. CI passes the base of a pull request into main; the factory's verify also passes the commit
// this check last passed on, and no change since one of them is enough to skip it (FD-020). Anything else runs it all.
// Each mutant runs in its own copy of the files the tests read, so the working tree is never changed. Its run stops at
// the first failed assertion, which already settles that the rule is caught (FD-014).
import { spawn } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { availableParallelism, tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defaultJobs, EXISTING, MIRRORED, skipReason, TESTS, VALIDATOR } from './mutate-inputs.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SITE = 'problems.push(';
const DISABLED = '(() => {})(';
// how the TAP reporter writes the error of a test that failed an assertion (FD-014)
const FAILED_ASSERTION = /^\s+code: 'ERR_ASSERTION'$/m;
// the validator has at least this many rules; fewer means a refactor hid them from this check (G-068).
// Raise it with each new rule.
const MIN_SITES = 79;
const live = new Set();
function cleanUp() {
  for (const dir of live) {
    try {
      unlinkSync(path.join(dir, 'node_modules'));
    } catch {
      if (existsSync(path.join(dir, 'node_modules'))) continue;
    }
    rmSync(dir, { recursive: true, force: true });
  }
  live.clear();
}
process.on('exit', cleanUp);
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => process.exit(130));

function mirror(validator) {
  const dir = mkdtempSync(path.join(tmpdir(), 'factory-mutant-'));
  for (const rel of MIRRORED) {
    mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    cpSync(path.join(ROOT, rel), path.join(dir, rel), { recursive: true });
  }
  for (const rel of EXISTING) mkdirSync(path.join(dir, rel), { recursive: true });
  writeFileSync(path.join(dir, VALIDATOR), validator);
  live.add(dir);
  symlinkSync(path.join(ROOT, 'node_modules'), path.join(dir, 'node_modules'), 'junction');
  return dir;
}

function runTests(validator) {
  const dir = mirror(validator);
  return new Promise((resolve) => {
    // the file itself, not `node --test`, so there is one process to stop; its fixtures go in the mutant's folder, so a
    // stopped run leaves none behind (FD-014)
    const temp = path.join(dir, '.tmp');
    mkdirSync(temp);
    const child = spawn(process.execPath, ['--test-reporter=tap', TESTS], { cwd: dir, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, TMPDIR: temp, TEMP: temp, TMP: temp } });
    let output = '';
    let stopped = false;
    child.stdout.on('data', (chunk) => {
      output += chunk;
      if (!stopped && FAILED_ASSERTION.test(output)) {
        stopped = true;
        child.kill('SIGKILL');
      }
    });
    child.stderr.on('data', (chunk) => (output += chunk));
    child.on('close', (code) => {
      unlinkSync(path.join(dir, 'node_modules'));
      rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
      live.delete(dir);
      resolve(code === 0 ? 'passed' : FAILED_ASSERTION.test(output) ? 'caught' : 'crashed');
    });
  });
}

function sites(source) {
  const out = [];
  for (let at = source.indexOf(SITE); at > -1; at = source.indexOf(SITE, at + 1)) out.push(at);
  return out;
}

function lineOf(source, at) {
  return source.slice(0, at).split('\n').length;
}

async function main() {
  const refs = process.argv.flatMap((arg, i) => (arg === '--since' ? [process.argv[i + 1]] : []));
  if (refs.some((ref) => !ref || ref.startsWith('--'))) {
    console.error('--since needs a git ref');
    process.exit(2);
  }
  const skip = refs.map((ref) => skipReason(ref)).find(Boolean);
  if (skip) {
    console.log(`factory mutation skipped: ${skip}`);
    return;
  }
  const flag = process.argv.indexOf('--jobs');
  const jobs = flag > -1 ? Number(process.argv[flag + 1]) : defaultJobs(availableParallelism());
  if (!Number.isInteger(jobs) || jobs < 1) {
    console.error('--jobs must be a positive integer');
    process.exit(2);
  }
  if (!existsSync(path.join(ROOT, 'node_modules'))) {
    console.error('node_modules is missing; run pnpm install first');
    process.exit(2);
  }
  const source = readFileSync(path.join(ROOT, VALIDATOR), 'utf8');
  if ((await runTests(source)) !== 'passed') {
    console.error(`${TESTS} fails on the unchanged validator; fix that first`);
    process.exit(2);
  }
  const positions = sites(source);
  if (positions.length < MIN_SITES) {
    console.error(`${VALIDATOR} has ${positions.length} rules reported with ${SITE}; at least ${MIN_SITES} are expected (G-068)`);
    process.exit(1);
  }
  const results = new Map();
  let next = 0;
  const worker = async () => {
    while (next < positions.length) {
      const at = positions[next++];
      const mutant = source.slice(0, at) + DISABLED + source.slice(at + SITE.length);
      results.set(at, await runTests(mutant));
    }
  };
  await Promise.all(Array.from({ length: Math.min(jobs, positions.length) }, worker));
  const bad = [...results].filter(([, result]) => result !== 'caught').sort(([a], [b]) => a - b);
  for (const [at, result] of bad) {
    const line = lineOf(source, at);
    const why = result === 'passed' ? 'no test fails when this rule is removed' : 'the tests crashed instead of failing an assertion';
    console.error(`${VALIDATOR}:${line}: ${why}: ${source.split('\n')[line - 1].trim().slice(0, 140)}`);
  }
  if (results.size !== positions.length) {
    console.error(`only ${results.size} of ${positions.length} mutants ran`);
    process.exit(1);
  }
  if (bad.length > 0) {
    console.error(`${bad.length} of ${positions.length} rules are not caught by a test assertion`);
    process.exit(1);
  }
  console.log(`factory mutation OK: all ${positions.length} rules are caught by ${TESTS}`);
}

await main();
