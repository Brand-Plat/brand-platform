import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { GIT, hookEnv, toolBin, scratch, commit } from './scratch.mjs';

const GOOD = 'docs(repo): add notes\n\nTask: T0-041\n';

test('commit-msg rejects a message without a task trailer', () => {
  const ctx = scratch(); const bin = toolBin({ gitleaks: '#!/bin/sh\nexit 0\n' });
  try {
    const result = commit(ctx, bin, 'docs(repo): add notes');
    assert.notEqual(result.status, 0);
    assert.match(result.stderr + result.stdout, /missing `Task:/);
  } finally { rmSync(ctx.dir, { recursive: true }); rmSync(bin, { recursive: true }); }
});

test('commit-msg rejects an unknown task and a bad subject', () => {
  const ctx = scratch(); const bin = toolBin({ gitleaks: '#!/bin/sh\nexit 0\n' });
  try {
    const out = (r) => r.stderr + r.stdout;
    assert.match(out(commit(ctx, bin, 'docs(repo): add notes\n\nTask: T0-999\n')), /not a task in the task files/);
    assert.match(out(commit(ctx, bin, 'Add notes\n\nTask: T0-041\n', ['n2.md', 'x\n'])), /subject must look like/);
  } finally { rmSync(ctx.dir, { recursive: true }); rmSync(bin, { recursive: true }); }
});

// FD-010 item 5: the factory merges origin/main into a conflicting branch, and the implementer commits that merge.
// Its staged paths are main's (here, module code), so the hook checks it as main's own commits were checked.
function conflictWithMain(ctx, branchMain = 'refs/remotes/origin/main') {
  writeFileSync(path.join(ctx.dir, 'notes.md'), 'base\n');
  ctx.git('add', '-A');
  ctx.git('commit', '-q', '--no-verify', '-m', 'notes');
  ctx.git('checkout', '-q', '-b', 'chore/fd-010-x');
  writeFileSync(path.join(ctx.dir, 'notes.md'), 'branch\n');
  ctx.git('commit', '-q', '--no-verify', '-am', 'branch side');
  ctx.git('checkout', '-q', 'main');
  writeFileSync(path.join(ctx.dir, 'notes.md'), 'main\n');
  mkdirSync(path.join(ctx.dir, 'packages/inventory/src'), { recursive: true });
  writeFileSync(path.join(ctx.dir, 'packages/inventory/src/index.ts'), 'export const stock = 1;\n');
  ctx.git('add', '-A');
  ctx.git('commit', '-q', '--no-verify', '-m', 'main side');
  ctx.git('update-ref', branchMain, 'main');
  ctx.git('checkout', '-q', 'chore/fd-010-x');
  const merging = ctx.git('merge', '--no-edit', branchMain === 'refs/remotes/origin/main' ? 'origin/main' : branchMain);
  assert.notEqual(merging.status, 0, 'the merge stops at the conflict');
  writeFileSync(path.join(ctx.dir, 'notes.md'), 'branch and main\n');
  ctx.git('add', 'notes.md');
}

test('commit-msg lets the merge of origin/main that resolves a conflict through, with git\'s own message (FD-010)', () => {
  const ctx = scratch(); const bin = toolBin({ gitleaks: '#!/bin/sh\nexit 0\n' });
  try {
    conflictWithMain(ctx);
    const result = spawnSync(GIT, ['commit', '--no-edit'], { cwd: ctx.dir, encoding: 'utf8', env: hookEnv(bin, ctx.dir) });
    assert.equal(result.status, 0, result.stderr + result.stdout);
    assert.equal(ctx.git('rev-list', '--count', '--merges', 'HEAD').stdout.trim(), '1');
  } finally { rmSync(ctx.dir, { recursive: true }); rmSync(bin, { recursive: true }); }
});

test('commit-msg still checks a merge of a branch that is not main (FD-010)', () => {
  const ctx = scratch(); const bin = toolBin({ gitleaks: '#!/bin/sh\nexit 0\n' });
  try {
    conflictWithMain(ctx, 'refs/heads/other');
    const result = spawnSync(GIT, ['commit', '--no-edit'], { cwd: ctx.dir, encoding: 'utf8', env: hookEnv(bin, ctx.dir) });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr + result.stdout, /subject must look like/);
  } finally { rmSync(ctx.dir, { recursive: true }); rmSync(bin, { recursive: true }); }
});

test('a correct commit goes through when the tools exist', () => {
  const ctx = scratch(); const bin = toolBin({ gitleaks: '#!/bin/sh\nexit 0\n' });
  try {
    const result = commit(ctx, bin, GOOD);
    assert.equal(result.status, 0, result.stderr + result.stdout);
    assert.match(ctx.git('log', '-1', '--format=%s').stdout, /docs\(repo\): add notes/);
  } finally { rmSync(ctx.dir, { recursive: true }); rmSync(bin, { recursive: true }); }
});

test('pre-commit fails, and does not skip, when gitleaks is not installed', () => {
  const ctx = scratch(); const bin = toolBin();
  try {
    const result = commit(ctx, bin, GOOD);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /gitleaks is not installed/);
  } finally { rmSync(ctx.dir, { recursive: true }); rmSync(bin, { recursive: true }); }
});

test('pre-commit fails when gitleaks reports a secret', () => {
  const ctx = scratch(); const bin = toolBin({ gitleaks: '#!/bin/sh\necho leak >&2\nexit 1\n' });
  try {
    const result = commit(ctx, bin, GOOD);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /gitleaks found a possible secret/);
  } finally { rmSync(ctx.dir, { recursive: true }); rmSync(bin, { recursive: true }); }
});

test('pre-commit runs the hygiene check on staged files', () => {
  const ctx = scratch(); const bin = toolBin({ gitleaks: '#!/bin/sh\nexit 0\n' });
  try {
    const base = ctx.git('rev-parse', 'HEAD').stdout.trim();
    const result = commit(ctx, bin, GOOD, ['tools/a.mjs', '// TODO handle expiry\nexport const a = 1;\n']);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr + result.stdout, /todo-without-task/);
    assert.equal(ctx.git('rev-parse', 'HEAD').stdout.trim(), base);
    const excuse = commit(ctx, bin, GOOD, ['tools/a.mjs', '// a quick fix is fine here\nexport const a = 1;\n']);
    assert.notEqual(excuse.status, 0);
    assert.match(excuse.stderr + excuse.stdout, /tools\/a\.mjs:1: comment-without-source/);
    assert.equal(ctx.git('rev-parse', 'HEAD').stdout.trim(), base);
  } finally { rmSync(ctx.dir, { recursive: true }); rmSync(bin, { recursive: true }); }
});

test('pre-commit runs the test-quality gate only once TypeScript is installed', () => {
  const ctx = scratch(); const bin = toolBin({ gitleaks: '#!/bin/sh\nexit 0\n' });
  try {
    writeFileSync(path.join(ctx.dir, 'tools/check-test-quality.mjs'), 'console.error("TQ-FAIL"); process.exit(1);\n');
    const before = commit(ctx, bin, GOOD);
    assert.equal(before.status, 0, before.stderr);
    assert.match(before.stderr, /TypeScript not installed yet \(T0-010\)/);
    mkdirSync(path.join(ctx.dir, 'node_modules/typescript'), { recursive: true });
    writeFileSync(path.join(ctx.dir, 'node_modules/typescript/package.json'), '{}');
    const after = commit(ctx, bin, GOOD, ['notes2.md', 'again\n']);
    assert.notEqual(after.status, 0);
    assert.match(after.stderr + after.stdout, /TQ-FAIL/);
  } finally { rmSync(ctx.dir, { recursive: true }); rmSync(bin, { recursive: true }); }
});
