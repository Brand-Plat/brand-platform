// The pre-push hook. A file of its own beside hooks.test.mjs, because node --test runs files at once (FD-018).
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { REPO, WINDOWS, GIT, hookEnv, toolBin, DOC_CHECKS, scratch } from './scratch.mjs';

const SHA = 'a'.repeat(40);
const ZERO = '0'.repeat(40);
function prePush(ctx, bin, input) {
  const sh = WINDOWS ? path.join(path.dirname(GIT), '..', 'bin', 'sh.exe') : '/bin/sh';
  return spawnSync(sh, ['.githooks/pre-push', 'origin', 'https://example.test/repo.git'], { cwd: ctx.dir, encoding: 'utf8', env: hookEnv(bin, ctx.dir), input });
}

function commitObject(ctx, { signed, parent }) {
  const tree = ctx.git('write-tree').stdout.trim();
  const who = 'Test <test@example.test> 1700000000 +0000';
  const sig = signed ? 'gpgsig -----BEGIN SSH SIGNATURE-----\n U1NIU0lH\n -----END SSH SIGNATURE-----\n' : '';
  const text = `tree ${tree}\n${parent ? `parent ${parent}\n` : ''}author ${who}\ncommitter ${who}\n${sig}\n${signed ? 'signed' : 'unsigned'} change\n`;
  const out = spawnSync(GIT, ['hash-object', '-t', 'commit', '-w', '--stdin'], { cwd: ctx.dir, encoding: 'utf8', input: text });
  assert.equal(out.status, 0, out.stderr);
  return out.stdout.trim();
}

test('pre-push refuses an unsigned commit and names it and how to sign', () => {
  const ctx = scratch(); const bin = toolBin();
  try {
    const sha = commitObject(ctx, { signed: false });
    const result = prePush(ctx, bin, `refs/heads/feat/t0-041-reserve ${sha} refs/heads/feat/t0-041-reserve ${ZERO}\n`);
    assert.equal(result.status, 1);
    assert.match(result.stderr, new RegExp(`commit ${sha.slice(0, 7)}\\w* unsigned change is not signed`));
    assert.match(result.stderr, /commit\.gpgsign true/);
    assert.match(result.stderr, /git rebase --exec 'git commit --amend --no-edit -S' origin\/main/);
    assert.doesNotMatch(result.stderr, /no pnpm workspace yet/);
  } finally { rmSync(ctx.dir, { recursive: true }); rmSync(bin, { recursive: true }); }
});

test('pre-push checks every new commit, not only the head', () => {
  const ctx = scratch(); const bin = toolBin();
  try {
    const head = commitObject(ctx, { signed: true, parent: commitObject(ctx, { signed: false }) });
    const result = prePush(ctx, bin, `refs/heads/feat/t0-041-reserve ${head} refs/heads/feat/t0-041-reserve ${ZERO}\n`);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /unsigned change is not signed/);
  } finally { rmSync(ctx.dir, { recursive: true }); rmSync(bin, { recursive: true }); }
});

test('pre-push refuses a branch whose name breaks the branch rule, before typecheck and tests', () => {
  const ctx = scratch(); const bin = toolBin();
  try {
    const result = prePush(ctx, bin, `refs/heads/my-feature ${SHA} refs/heads/my-feature ${ZERO}\n`);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /type\/t0-041-slug/);
    assert.match(result.stderr, /git branch -m/);
    assert.doesNotMatch(result.stderr, /no pnpm workspace yet/);
  } finally { rmSync(ctx.dir, { recursive: true }); rmSync(bin, { recursive: true }); }
});

test('pre-push checks the name the branch gets on the remote', () => {
  const ctx = scratch(); const bin = toolBin();
  try {
    const result = prePush(ctx, bin, `refs/heads/feat/t0-041-reserve ${SHA} refs/heads/wip ${ZERO}\n`);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /branch wip breaks the branch rule/);
  } finally { rmSync(ctx.dir, { recursive: true }); rmSync(bin, { recursive: true }); }
});

test('pre-push refuses a branch that names a task the task files do not hold', () => {
  const ctx = scratch(); const bin = toolBin();
  try {
    const result = prePush(ctx, bin, `refs/heads/feat/t0-777-reserve ${SHA} refs/heads/feat/t0-777-reserve ${ZERO}\n`);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /T0-777, which is not a task/);
  } finally { rmSync(ctx.dir, { recursive: true }); rmSync(bin, { recursive: true }); }
});

test('pre-push passes signed commits on a good branch, a deps branch, a deletion and a tag', () => {
  const ctx = scratch(); const bin = toolBin();
  try {
    const signed = commitObject(ctx, { signed: true, parent: commitObject(ctx, { signed: true }) });
    const input = [
      `refs/heads/feat/t0-041-reserve ${signed} refs/heads/feat/t0-041-reserve ${ZERO}`,
      `refs/heads/deps/vitest-5 ${signed} refs/heads/deps/vitest-5 ${ZERO}`,
      `(delete) ${ZERO} refs/heads/old-name ${SHA}`,
      `refs/tags/v1 ${SHA} refs/tags/v1 ${ZERO}`,
    ].join('\n');
    const result = prePush(ctx, bin, `${input}\n`);
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stderr, /no pnpm workspace yet/);
  } finally { rmSync(ctx.dir, { recursive: true }); rmSync(bin, { recursive: true }); }
});

test('pre-push runs the hygiene check and CI\'s documentation checks after the signatures and before typecheck', () => {
  const ctx = scratch(); const bin = toolBin();
  try {
    const signed = commitObject(ctx, { signed: true });
    const push = () => prePush(ctx, bin, `refs/heads/feat/t0-041-reserve ${signed} refs/heads/feat/t0-041-reserve ${ZERO}\n`);
    const ok = push();
    assert.equal(ok.status, 0, ok.stderr);
    const order = [...DOC_CHECKS.map((f) => `${f} ran`), 'no pnpm workspace yet'].map((line) => ok.stderr.indexOf(line));
    assert.ok(order.every((at, i) => at >= 0 && (i === 0 || at > order[i - 1])), ok.stderr);
    for (const file of DOC_CHECKS) {
      writeFileSync(path.join(ctx.dir, 'tools', file), 'import sys\nprint("DOC-FAIL", file=sys.stderr)\nsys.exit(1)\n');
      const failed = push();
      assert.equal(failed.status, 1, file);
      assert.match(failed.stderr, /DOC-FAIL/);
      assert.match(failed.stderr, new RegExp(`pre-push: tools/${file.replace(/[./]/g, (c) => `\\${c}`)}( --strict-budget)? failed, and CI would fail the same way`), file);
      assert.doesNotMatch(failed.stderr, /no pnpm workspace yet/, 'typecheck and tests do not run after a failure');
      writeFileSync(path.join(ctx.dir, 'tools', file), `print("${file} ran")\n`);
    }
    writeFileSync(path.join(ctx.dir, 'tools/a.mjs'), '// TODO handle expiry\nexport const a = 1;\n');
    ctx.git('add', 'tools/a.mjs');
    const dirty = push();
    assert.equal(dirty.status, 1);
    assert.match(dirty.stdout + dirty.stderr, /todo-without-task/);
    assert.match(dirty.stderr, /pre-push: the hygiene check \(node tools\/check-hygiene\.mjs\) failed/);
    assert.doesNotMatch(dirty.stderr, /check_docs\.py ran/, 'the checks stop at the first failure');
  } finally { rmSync(ctx.dir, { recursive: true }); rmSync(bin, { recursive: true }); }
});

test('pre-push runs the same documentation checks as CI, in the same order', () => {
  const ci = readFileSync(path.join(REPO, '.github/workflows/ci.yml'), 'utf8');
  const step = ci.split('- name: Run documentation, stage, trace, link, catalogue, and metadata checks')[1].split('- name:')[0];
  const fromCi = [...step.matchAll(/python -I tools\/(.+)$/gm)].map((m) => m[1].trim());
  const hook = readFileSync(path.join(REPO, '.githooks/pre-push'), 'utf8');
  const list = /^for check in (.+); do$/m.exec(hook)[1];
  const fromHook = [...list.matchAll(/"([^"]+)"|(\S+)/g)].map((m) => m[1] ?? m[2]);
  assert.ok(fromCi.length >= 9, step);
  assert.deepEqual(fromHook, fromCi, 'add or remove a check in .githooks/pre-push when the CI documentation step changes');
  assert.deepEqual(fromCi.map((c) => c.split(' ')[0]), DOC_CHECKS, 'the scratch repository stubs every check the hook runs');
});

function localCiRepo(extraBin = {}) {
  const ctx = scratch();
  writeFileSync(path.join(ctx.dir, 'pnpm-workspace.yaml'), 'packages: []\n');
  mkdirSync(path.join(ctx.dir, 'tools/ci-local'), { recursive: true });
  writeFileSync(path.join(ctx.dir, 'tools/ci-local/run.mjs'), 'console.error("LOCAL CI RAN");\n');
  const bin = toolBin({ pnpm: '#!/bin/sh\necho "pnpm $1 ran" >&2\n', ...extraBin });
  const head = commitObject(ctx, { signed: true, parent: commitObject(ctx, { signed: true }) });
  const line = (sha, branch = 'feat/t0-041-reserve') => `refs/heads/${branch} ${sha} refs/heads/${branch} ${ZERO}\n`;
  const push = (sha, env = {}, input = line(sha)) => spawnSync(WINDOWS ? path.join(path.dirname(GIT), '..', 'bin', 'sh.exe') : '/bin/sh', ['.githooks/pre-push', 'origin', 'https://example.test/repo.git'], { cwd: ctx.dir, encoding: 'utf8', env: { ...hookEnv(bin, ctx.dir), ...env }, input });
  return { ctx, bin, head, push, line };
}

test('pre-push refuses a branch push that cannot run all of CI locally, instead of running typecheck and tests (FD-012)', () => {
  const { ctx, bin, head, push } = localCiRepo();
  try {
    const other = push(head);
    assert.notEqual(other.status, 0);
    assert.match(other.stderr, /local CI runs on the checked-out commit, and this push is another one/);
    ctx.git('checkout', '-q', head);
    const noDocker = push(head);
    assert.notEqual(noDocker.status, 0);
    assert.match(noDocker.stderr, /Docker is not running, so CI cannot run locally/);
    assert.doesNotMatch(noDocker.stderr, /pnpm (typecheck|test) ran/, 'no fallback that a missed warning lets through');
    const skipped = push(head, { CI_LOCAL_SKIP: '1' });
    assert.equal(skipped.status, 0, skipped.stderr);
    assert.match(skipped.stderr, /CI_LOCAL_SKIP=1, so only typecheck and tests run/);
    assert.match(skipped.stderr, /pnpm test ran/);
  } finally { rmSync(ctx.dir, { recursive: true }); rmSync(bin, { recursive: true }); }
});

test('pre-push runs all of CI locally when the push is the checked-out commit and Docker runs (FD-004, FD-012)', () => {
  const { ctx, bin, head, push } = localCiRepo({ docker: '#!/bin/sh\nexit 0\n' });
  try {
    ctx.git('checkout', '-q', head);
    const result = push(head);
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stderr, /LOCAL CI RAN/);
  } finally { rmSync(ctx.dir, { recursive: true }); rmSync(bin, { recursive: true }); }
});

test('pre-push takes a commit that already passed local CI without Docker, and two branches on the checked-out commit (FD-012)', () => {
  const { ctx, bin, head, push, line } = localCiRepo();
  try {
    ctx.git('checkout', '-q', head);
    const twoBranches = push(head, { CI_LOCAL_SKIP: '1' }, line(head) + line(head, 'feat/t0-041-other'));
    assert.equal(twoBranches.status, 0, twoBranches.stderr);
    const passes = path.join(ctx.dir, '.git', 'ci-local');
    mkdirSync(passes, { recursive: true });
    writeFileSync(path.join(passes, `${head}.pass`), '');
    const cached = push(head);
    assert.equal(cached.status, 0, cached.stderr);
    assert.match(cached.stderr, /CI already passed locally/);
  } finally { rmSync(ctx.dir, { recursive: true }); rmSync(bin, { recursive: true }); }
});

test('pre-push reports, and passes, before the workspace exists', () => {
  const ctx = scratch(); const bin = toolBin();
  try {
    const result = spawnSync(WINDOWS ? path.join(path.dirname(GIT), '..', 'bin', 'sh.exe') : '/bin/sh', ['.githooks/pre-push'], { cwd: ctx.dir, encoding: 'utf8', env: hookEnv(bin, ctx.dir) });
    assert.equal(result.status, 0);
    assert.match(result.stderr, /no pnpm workspace yet/);
  } finally { rmSync(ctx.dir, { recursive: true }); rmSync(bin, { recursive: true }); }
});
