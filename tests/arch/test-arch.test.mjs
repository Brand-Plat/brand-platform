// tools/test-arch.mjs (T0-011, G-015): each boundary-violation fixture fails with its own rule, and the ok fixture passes
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { check, listedModules, scan } from '../../tools/test-arch.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const FIXTURES = path.join(ROOT, 'tests/fixtures/arch');
const EXPECTED = {
  'domain-imports-fastify': /^domain-purity apps\/server\/src\/modules\/inventory\/domain\/reserve\.ts: imports fastify$/,
  'cross-module-deep-import': /^deep-import apps\/server\/src\/modules\/orders\/domain\/place\.ts: imports \.\.\/\.\.\/inventory\/domain\/stock, inside module inventory/,
  'upward-import': /^upward-import apps\/server\/src\/modules\/inventory\/domain\/reserve\.ts: domain imports infra/,
  'frontend-imports-server': /^frontend apps\/storefront\/src\/page\.tsx: imports server code/,
  'unknown-module': /^unknown-module apps\/server\/src\/modules\/marketing: not a module/,
  'vat-outside-domain-et': /^vat-outside apps\/server\/src\/modules\/orders\/domain\/total\.ts:1: declares addVat/,
  'package-imports-app': /^upward-import packages\/shared\/src\/x\.ts: a package imports an app/,
};

describe('architecture tests', () => {
  it('the ok fixture passes: facades, type-only framework imports and VAT from packages/domain-et', () => {
    assert.deepEqual(check(path.join(FIXTURES, 'ok')), []);
  });

  it('every violation fixture fails with exactly its rule, and every fixture has an expectation', () => {
    const cases = readdirSync(path.join(FIXTURES, 'violations'));
    assert.deepEqual(cases.sort(), Object.keys(EXPECTED).sort());
    for (const name of cases) {
      const problems = check(path.join(FIXTURES, 'violations', name));
      assert.equal(problems.length, 1, `${name}: ${problems.join('; ')}`);
      assert.match(problems[0], EXPECTED[name], name);
    }
  });

  it('the repository itself passes, and the command exits 1 on a violation', () => {
    const ok = spawnSync(process.execPath, ['tools/test-arch.mjs'], { cwd: ROOT, encoding: 'utf8' });
    assert.equal(ok.status, 0, ok.stderr);
    const bad = spawnSync(process.execPath, ['tools/test-arch.mjs', '--root', path.join(FIXTURES, 'violations/upward-import')], { cwd: ROOT, encoding: 'utf8' });
    assert.equal(bad.status, 1);
    assert.match(bad.stderr, /^ERROR upward-import/m);
  });

  it('dynamic imports and require count, and a type-only import is marked', () => {
    const { imports, vat } = scan('import type { A } from "pg";\nconst b = await import("redis");\nconst c = require("fs");\nlet vatRate = 1;\ntype VatRate = number;', 'x.ts');
    assert.deepEqual(imports, [{ spec: 'pg', typeOnly: true }, { spec: 'redis', typeOnly: false }, { spec: 'fs', typeOnly: false }]);
    assert.deepEqual(vat, [{ name: 'vatRate', line: 4 }], 'a type named for VAT is not a computation');
  });

  it('an API operation named for VAT passes only as a top-level operation({ ... }) in packages/contracts', () => {
    const run = (file, text) => {
      const root = mkdtempSync(path.join(tmpdir(), 'arch-vat-'));
      try {
        mkdirSync(path.join(root, path.dirname(file)), { recursive: true });
        writeFileSync(path.join(root, file), text);
        return check(root).map((p) => p.replace(/;.*/, ''));
      } finally {
        rmSync(root, { recursive: true, force: true });
      }
    };
    const contract = 'packages/contracts/src/operations/pricing.ts';
    const listed = "export const listVatRates = operation({ id: 'listVatRates' });";
    assert.deepEqual(run(contract, listed), []);
    assert.deepEqual(run('packages/shared/src/a.ts', listed), ['vat-outside packages/shared/src/a.ts:1: declares listVatRates']);
    assert.deepEqual(run('apps/server/src/a.ts', listed), ['vat-outside apps/server/src/a.ts:1: declares listVatRates']);
    for (const text of [
      'export const vatOf = (n: number) => n * 0.15;',
      'export const vatRate = 1500;',
      'export function addVat(n: number) { return n; }',
      'export const vatOf = other({ a: 1 });',
      'export const vatOf = operation((n: number) => n);',
      'export const f = () => { const vatOf = operation({ a: 1 }); return vatOf; };',
      'export const op = operation({ run() { const vatOf = 1; return vatOf; } });',
    ]) assert.equal(run(contract, text).length, 1, text);
  });

  it('the module list is read from the Modules table of the real ARCHITECTURE.md', async () => {
    const { readFileSync } = await import('node:fs');
    const modules = listedModules(readFileSync(path.join(ROOT, 'docs/architecture/ARCHITECTURE.md'), 'utf8'));
    assert.equal(modules.size, 32, 'the canonical 32-module inventory');
    for (const m of ['identity', 'payments', 'stored-value', 'analytics-events', 'warehouse']) assert.ok(modules.has(m), m);
  });
});
