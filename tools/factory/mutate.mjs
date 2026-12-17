#!/usr/bin/env node
// Mutation check for the factory validator (gate G-068): removes each rule from tools/factory/validate.mjs in turn,
// by turning one `problems.push(` into a call that records nothing, and requires tests/factory/validate.test.mjs to
// fail for every one, with an assertion failure (a crash does not count). A rule no test notices is reported,
// and the exit code is 1. The only mutation is deleting a rule's report; a weakened condition is not tried.
//   node tools/factory/mutate.mjs [--jobs N] [--since REF]
// With --since, it runs only if a file it reads changed between REF and HEAD: the validator, its tests, what they read
// and the installed packages. If git cannot answer, it runs. CI passes a pull request's base; a push to main runs it all.
// Each mutant runs in its own copy of the files the tests read, so the working tree is never changed.
import { spawn, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { availableParallelism, tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const VALIDATOR = 'tools/factory/validate.mjs';
const TESTS = 'tests/factory/validate.test.mjs';
// what the tests read from the repository root, besides node_modules
const MIRRORED = ['factory', VALIDATOR, TESTS, 'docs/testing/quality-gates.yaml', 'docs/product/tasks.yaml', '.github/CODEOWNERS', '.claude/settings.json', '.codex/hooks.json', '.agents/hooks.json', '.gitignore'];
// what else decides the result: this script, and the packages and Node version the tests run on
export const INPUTS = [...MIRRORED, 'tools/factory/mutate.mjs', 'package.json', 'pnpm-lock.yaml', 'pnpm-workspace.yaml'];
const SITE = 'problems.push(';
const DISABLED = '(() => {})(';
// the validator has at least this many rules; fewer means a refactor hid them from this check (G-068).
// Raise it with each new rule.
const MIN_SITES = 76;
const live = new Set();
// remove the node_modules links of mirrors still on disk, so no later recursive delete can reach through one
function cleanUp() {
  for (const dir of live) {
    try {
      unlinkSync(path.join(dir, 'node_modules'));
    } catch {
      // a link that is still there is never deleted through; the directory stays for a person to remove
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
  mkdirSync(path.join(dir, '.claude/skills'), { recursive: true });
  writeFileSync(path.join(dir, VALIDATOR), validator);
  live.add(dir);
  // the link comes last; a junction needs no extra rights on Windows and is a plain link elsewhere
  symlinkSync(path.join(ROOT, 'node_modules'), path.join(dir, 'node_modules'), 'junction');
  return dir;
}

function runTests(validator) {
  const dir = mirror(validator);
  return new Promise((resolve) => {
    const child = spawn(process.execPath, ['--test', '--test-reporter=tap', TESTS], { cwd: dir, stdio: ['ignore', 'pipe', 'pipe'] });
    let output = '';
    child.stdout.on('data', (chunk) => (output += chunk));
    child.stderr.on('data', (chunk) => (output += chunk));
    child.on('close', (code) => {
      unlinkSync(path.join(dir, 'node_modules'));
      rmSync(dir, { recursive: true, force: true });
      live.delete(dir);
      // passed: every test passed; caught: a test failed on an assertion; anything else is a crash
      resolve(code === 0 ? 'passed' : /ERR_ASSERTION/.test(output) ? 'caught' : 'crashed');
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

/** The changed paths that can change this check's result: one of INPUTS, or a file under one. */
export const inputsChanged = (changed) => changed.filter((file) => INPUTS.some((input) => file === input || file.startsWith(`${input}/`)));

/** The paths changed between `ref` and HEAD, or undefined when git cannot say (an unknown ref, a shallow clone). */
export function changedSince(ref, cwd = ROOT) {
  const out = spawnSync('git', ['diff', '--name-only', '--no-renames', ref, 'HEAD'], { cwd, encoding: 'utf8', windowsHide: true });
  return out.status === 0 ? out.stdout.split(/\r?\n/).filter(Boolean) : undefined;
}

/** Why the check can be skipped for a change since `ref`, or undefined when it must run. */
export function skipReason(ref, cwd = ROOT) {
  const changed = changedSince(ref, cwd);
  if (!changed) return undefined;
  return inputsChanged(changed).length ? undefined : `none of the ${changed.length} files changed since ${ref} is read by this check`;
}

async function main() {
  const since = process.argv.indexOf('--since');
  if (since > -1) {
    const ref = process.argv[since + 1];
    if (!ref || ref.startsWith('--')) {
      console.error('--since needs a git ref');
      process.exit(2);
    }
    const skip = skipReason(ref);
    if (skip) {
      console.log(`factory mutation skipped: ${skip}`);
      return;
    }
  }
  const flag = process.argv.indexOf('--jobs');
  const jobs = flag > -1 ? Number(process.argv[flag + 1]) : Math.max(1, availableParallelism() - 1);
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

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) await main();
