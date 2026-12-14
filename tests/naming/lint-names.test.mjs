import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { checkPath, lint } from '../../tools/lint-names.mjs';

const ok = (p) => assert.deepEqual(checkPath(p), [], p);
const bad = (p, n = 1) => assert.equal(checkPath(p).length, n, `${p}: ${checkPath(p).join('; ')}`);

test('kebab-case source files with role suffixes pass', () => {
  ok('apps/server/src/payments/payment-provider.service.ts');
  ok('apps/server/src/payments/payment-provider.service.spec.ts');
  ok('packages/contracts/src/create-order.schema.ts');
  ok('apps/storefront/src/components/order-card.tsx');
  ok('packages/db/src/index.ts');
});

test('PascalCase, camelCase and snake_case source files fail', () => {
  bad('apps/storefront/src/components/OrderCard.tsx');
  bad('packages/contracts/src/createOrder.ts');
  bad('packages/domain-et/src/money_math.ts');
});

test('folders must be kebab-case', () => {
  bad('packages/domain-et/src/phoneNumbers/normalise.ts');
  bad('apps/server/src/Orders/order.service.ts');
  ok('apps/server/src/order-lines/order-line.service.ts');
});

test('framework route names are allowed only inside an app route tree', () => {
  ok('apps/storefront/app/(shop)/orders/[orderId]/page.tsx');
  ok('apps/mobile/app/(tabs)/_layout.tsx');
  ok('apps/mobile/app/+not-found.tsx');
  bad('apps/server/src/[orderId]/order.service.ts');
  bad('apps/storefront/app/(Shop)/page.tsx');
});

test('migrations need a timestamp and snake_case', () => {
  ok('packages/db/migrations/20261203120000_create_order_items.sql');
  bad('packages/db/migrations/create-order-items.sql');
  bad('packages/db/migrations/20261203120000_CreateOrderItems.sql');
});

test('fixed and dot files are allowed', () => {
  ok('apps/server/README.md');
  ok('apps/server/.env.example');
  ok('packages/db/Dockerfile');
});

test('lint walks only the monorepo roots and ignores the legacy src folder', () => {
  const root = mkdtempSync(join(tmpdir(), 'names-'));
  try {
    for (const f of ['src/components/Badge.tsx', 'apps/server/src/good-file.ts', 'packages/x/src/BadFile.ts', 'apps/server/node_modules/Pkg/Index.js']) {
      mkdirSync(join(root, dirname(f)), { recursive: true });
      writeFileSync(join(root, f), '');
    }
    const errors = lint(root);
    assert.equal(errors.length, 1);
    assert.match(errors[0], /BadFile\.ts/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
