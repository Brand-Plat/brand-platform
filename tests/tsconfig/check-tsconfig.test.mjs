// Tests for tools/check-tsconfig.mjs. Run: node --test tests/tsconfig/check-tsconfig.test.mjs
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { REQUIRED, check, parseJsonc } from '../../tools/check-tsconfig.mjs';

const pkg = (name) => JSON.stringify({ name });
const base = (overrides = {}) => JSON.stringify({ compilerOptions: { ...REQUIRED, target: 'ES2023', ...overrides } });

function repo(files) {
  const root = mkdtempSync(path.join(os.tmpdir(), 'tsconfig-'));
  for (const [rel, content] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    writeFileSync(path.join(root, rel), content);
  }
  return root;
}

const messages = (root) => check(root).problems.map((p) => `${p.file}: ${p.message}`);

test('parseJsonc handles comments, trailing commas and strings that look like comments', () => {
  const parsed = parseJsonc('{ // c\n "a": "http://x", /* b */ "b": [1, 2,], }');
  assert.deepEqual(parsed, { a: 'http://x', b: [1, 2] });
});

test('before the monorepo exists the check passes with a notice', () => {
  const root = repo({ 'tsconfig.json': '{}' });
  try { const result = check(root); assert.deepEqual(result.problems, []); assert.match(result.notice, /T0-010/); } finally { rmSync(root, { recursive: true }); }
});

test('a workspace tsconfig without the base is an error', () => {
  const root = repo({ 'apps/server/tsconfig.json': '{}' });
  try { assert.deepEqual(messages(root), ['packages/config-ts/base.json: the shared base is missing but workspace tsconfig files exist']); } finally { rmSync(root, { recursive: true }); }
});

test('a complete base and a conforming child pass', () => {
  const root = repo({
    'packages/config-ts/package.json': pkg('@repo/config-ts'),
    'packages/config-ts/base.json': base(),
    'packages/db/tsconfig.json': '{ // child\n "extends": "../config-ts/base.json", "compilerOptions": { "outDir": "dist", }, }',
    'apps/storefront/tsconfig.json': '{ "extends": "@repo/config-ts/base.json" }',
  });
  try { assert.deepEqual(messages(root), []); } finally { rmSync(root, { recursive: true }); }
});

test('a base that omits or weakens a flag fails', () => {
  const root = repo({
    'packages/config-ts/base.json': base({ noUncheckedIndexedAccess: false, allowUnreachableCode: true }),
    'packages/db/tsconfig.json': '{ "extends": "../config-ts/base.json" }',
  });
  try {
    const found = messages(root);
    assert.ok(found.some((m) => m.includes('noUncheckedIndexedAccess must be true')));
    assert.ok(found.some((m) => m.includes('allowUnreachableCode must be false')));
  } finally { rmSync(root, { recursive: true }); }
});

test('a child that turns a flag off fails', () => {
  const root = repo({
    'packages/config-ts/base.json': base(),
    'packages/db/tsconfig.json': '{ "extends": "../config-ts/base.json", "compilerOptions": { "strict": false, "noUnusedLocals": false } }',
  });
  try {
    assert.deepEqual(messages(root), [
      'packages/db/tsconfig.json: strict is false but must be true',
      'packages/db/tsconfig.json: noUnusedLocals is false but must be true',
    ]);
  } finally { rmSync(root, { recursive: true }); }
});

test('a child that does not reach the base fails, including an external-only chain', () => {
  const root = repo({
    'packages/config-ts/base.json': base(),
    'packages/a/tsconfig.json': '{ "compilerOptions": { "strict": true } }',
    'packages/b/tsconfig.json': '{ "extends": "@tsconfig/node24/tsconfig.json" }',
  });
  try {
    assert.deepEqual(messages(root).sort(), [
      'packages/a/tsconfig.json: does not extend the shared base packages/config-ts/base.json',
      'packages/b/tsconfig.json: does not extend the shared base packages/config-ts/base.json',
    ]);
  } finally { rmSync(root, { recursive: true }); }
});

test('an intermediate config in the chain is followed', () => {
  const root = repo({
    'packages/config-ts/base.json': base(),
    'packages/config-ts/node.json': '{ "extends": "./base.json", "compilerOptions": { "module": "NodeNext" } }',
    'apps/worker/tsconfig.json': '{ "extends": "../../packages/config-ts/node.json" }',
  });
  try { assert.deepEqual(messages(root), []); } finally { rmSync(root, { recursive: true }); }
});

test('decorator flags are allowed only in apps/server', () => {
  const decorators = '{ "extends": "../../packages/config-ts/base.json", "compilerOptions": { "experimentalDecorators": true, "emitDecoratorMetadata": true } }';
  const root = repo({
    'packages/config-ts/base.json': base(),
    'apps/server/tsconfig.json': decorators,
    'apps/storefront/tsconfig.json': decorators,
  });
  try {
    assert.deepEqual(messages(root), [
      'apps/storefront/tsconfig.json: experimentalDecorators is allowed only in apps/server',
      'apps/storefront/tsconfig.json: emitDecoratorMetadata is allowed only in apps/server',
    ]);
  } finally { rmSync(root, { recursive: true }); }
});

test('decorator flags in the shared base fail', () => {
  const root = repo({ 'packages/config-ts/base.json': base({ experimentalDecorators: true }) });
  try { assert.ok(messages(root).some((m) => m.includes('experimentalDecorators must not be set in the shared base'))); } finally { rmSync(root, { recursive: true }); }
});

test('an extends loop is reported', () => {
  const root = repo({
    'packages/config-ts/base.json': base(),
    'packages/a/tsconfig.json': '{ "extends": "./tsconfig.other.json" }',
    'packages/a/tsconfig.other.json': '{ "extends": "./tsconfig.json" }',
  });
  try { assert.ok(messages(root).some((m) => m.includes('does not extend the shared base') || m.includes('loops'))); } finally { rmSync(root, { recursive: true }); }
});

test('a package with TypeScript files needs a package.json, a tsconfig.json and a typecheck script that runs tsc', () => {
  const child = '{ "extends": "../config-ts/base.json" }';
  const common = { 'packages/config-ts/package.json': pkg('@repo/config-ts'), 'packages/config-ts/base.json': base() };
  const good = repo({
    ...common,
    'packages/cart/package.json': JSON.stringify({ name: 'cart', scripts: { typecheck: 'tsc --noEmit -p .' } }),
    'packages/cart/tsconfig.json': child,
    'packages/cart/src/index.ts': 'export {};\n',
  });
  const bad = repo({
    ...common,
    'packages/orders/package.json': JSON.stringify({ name: 'orders', scripts: { typecheck: 'echo skip' } }),
    'packages/orders/tsconfig.json': child,
    'packages/orders/src/index.ts': 'export {};\n',
    'packages/loose/src/index.ts': 'export {};\n',
    'apps/web/package.json': JSON.stringify({ name: 'web', scripts: { typecheck: 'tsc' } }),
    'apps/web/src/page.tsx': 'export {};\n',
  });
  try {
    assert.deepEqual(messages(good), []);
    const found = messages(bad).join('\n');
    assert.match(found, /packages\/orders\/package\.json: has TypeScript files but no typecheck script that runs tsc/);
    assert.match(found, /packages\/loose: has TypeScript files but no package\.json/);
    assert.match(found, /apps\/web: has TypeScript files but no tsconfig\.json/);
  } finally { rmSync(good, { recursive: true }); rmSync(bad, { recursive: true }); }
});
