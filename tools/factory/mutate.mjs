#!/usr/bin/env node
// Mutation check for the factory validator (gate G-068): removes each rule from tools/factory/validate.mjs in turn,
// by turning one `problems.push(` into a call that records nothing, and requires tests/factory/validate.test.mjs to
// fail for every one. A rule no test notices is reported, and the exit code is 1.
//   node tools/factory/mutate.mjs [--jobs N]
// Each mutant runs in its own copy of the files the tests read, so the working tree is never changed.
import { spawn } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { availableParallelism, tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const VALIDATOR = 'tools/factory/validate.mjs';
const TESTS = 'tests/factory/validate.test.mjs';
// what the tests read from the repository root, besides node_modules
const MIRRORED = ['factory', VALIDATOR, TESTS, 'docs/testing/quality-gates.yaml', 'docs/product/tasks.yaml', '.github/CODEOWNERS', '.claude/settings.json', '.codex/hooks.json', '.agents/hooks.json', '.gitignore'];
const SITE = 'problems.push(';
const DISABLED = '(() => {})(';

function mirror(validator) {
  const dir = mkdtempSync(path.join(tmpdir(), 'factory-mutant-'));
  for (const rel of MIRRORED) {
    mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    cpSync(path.join(ROOT, rel), path.join(dir, rel), { recursive: true });
  }
  mkdirSync(path.join(dir, '.claude/skills'), { recursive: true });
  // a junction needs no extra rights on Windows and is a plain link elsewhere
  symlinkSync(path.join(ROOT, 'node_modules'), path.join(dir, 'node_modules'), 'junction');
  writeFileSync(path.join(dir, VALIDATOR), validator);
  return dir;
}

function runTests(validator) {
  const dir = mirror(validator);
  return new Promise((resolve) => {
    const child = spawn(process.execPath, ['--test', TESTS], { cwd: dir, stdio: 'ignore' });
    child.on('close', (code) => {
      unlinkSync(path.join(dir, 'node_modules'));
      rmSync(dir, { recursive: true, force: true });
      resolve(code);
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
  const flag = process.argv.indexOf('--jobs');
  const jobs = flag > -1 ? Number(process.argv[flag + 1]) : Math.max(1, availableParallelism() - 1);
  if (!existsSync(path.join(ROOT, 'node_modules'))) {
    console.error('node_modules is missing; run pnpm install first');
    process.exit(2);
  }
  const source = readFileSync(path.join(ROOT, VALIDATOR), 'utf8');
  if ((await runTests(source)) !== 0) {
    console.error(`${TESTS} fails on the unchanged validator; fix that first`);
    process.exit(2);
  }
  const positions = sites(source);
  const survived = [];
  let next = 0;
  const worker = async () => {
    while (next < positions.length) {
      const at = positions[next++];
      const mutant = source.slice(0, at) + DISABLED + source.slice(at + SITE.length);
      if ((await runTests(mutant)) === 0) survived.push(at);
    }
  };
  await Promise.all(Array.from({ length: Math.min(jobs, positions.length) }, worker));
  for (const at of survived.sort((a, b) => a - b)) {
    const line = lineOf(source, at);
    console.error(`${VALIDATOR}:${line}: no test fails when this rule is removed: ${source.split('\n')[line - 1].trim().slice(0, 140)}`);
  }
  if (survived.length > 0) {
    console.error(`${survived.length} of ${positions.length} rules have no test`);
    process.exit(1);
  }
  console.log(`factory mutation OK: all ${positions.length} rules are caught by ${TESTS}`);
}

await main();
