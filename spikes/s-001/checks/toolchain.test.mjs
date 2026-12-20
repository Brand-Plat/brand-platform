// S-001 AC-2 and AC-14: the toolchain and flag set, decorators only in arm A, the same logging in both arms.
// Run: node --test spikes/s-001/checks/toolchain.test.mjs   (the AC-2 boot test builds arm A first)
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { before, describe, it } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const read = (rel) => readFileSync(path.join(REPO, rel), 'utf8');
const jsonc = (rel) => JSON.parse(read(rel).replace(/^\s*\/\/.*$/gm, '').replace(/,(\s*[}\]])/g, '$1'));

/** compilerOptions after following `extends`, as tsc merges them (later files win). */
function resolvedOptions(rel) {
  const config = jsonc(rel);
  const parent = config.extends ? resolvedOptions(path.join(path.dirname(rel), config.extends)) : {};
  return { ...parent, ...(config.compilerOptions ?? {}) };
}

const ARMS = { a: 'apps/server', b: 'apps/s001-arm-fastify' };
const NON_DECORATOR = ['apps/s001-arm-fastify', 'packages/s001-sample', 'packages/s001-clients'];
const sources = (dir) =>
  readdirSync(path.join(REPO, dir, 'src'))
    .filter((f) => f.endsWith('.ts'))
    .map((f) => read(path.join(dir, 'src', f)));

describe('S-001 AC-2 toolchain and flags', () => {
  it('S-001 AC-2 arm B resolves no decorator flag', () => {
    const flags = NON_DECORATOR.map((dir) => {
      const o = resolvedOptions(`${dir}/tsconfig.json`);
      return [dir, o.experimentalDecorators ?? false, o.emitDecoratorMetadata ?? false];
    });
    assert.deepEqual(flags, NON_DECORATOR.map((dir) => [dir, false, false]));
  });

  it('S-001 AC-2 arm A sets both decorator flags and keeps the base strict flags', () => {
    const a = resolvedOptions('apps/server/tsconfig.json');
    const base = resolvedOptions('packages/config-ts/base.json');
    assert.deepEqual([a.experimentalDecorators, a.emitDecoratorMetadata, a.strict, a.exactOptionalPropertyTypes], [true, true, base.strict, base.exactOptionalPropertyTypes]);
  });

  it('S-001 AC-2 both Dockerfiles use node 26.15.0', () => {
    const froms = Object.values(ARMS).map((dir) => /^FROM (\S+)/m.exec(read(`${dir}/Dockerfile`))?.[1]);
    assert.deepEqual(froms, ['node:26.15.0-slim', 'node:26.15.0-slim']);
  });
});

describe('S-001 AC-2 the built arm A', () => {
  before(() => {
    const r = spawnSync('pnpm', ['--filter', '@repo/s001-arm-nest', 'build'], { cwd: REPO, encoding: 'utf8', shell: process.platform === 'win32' });
    assert.equal(r.status, 0, r.stderr);
  });

  it('S-001 AC-2 built arm A boots and resolves its injected providers', async () => {
    const dist = (f) => pathToFileURL(path.join(REPO, 'apps/server/dist', f)).href;
    const { createApp } = await import(dist('app.module.js'));
    const { OrdersController } = await import(dist('orders.controller.js'));
    const { OrderPlacement } = await import(dist('orders.providers.js'));
    const sample = await import(pathToFileURL(path.join(REPO, 'packages/s001-sample/dist/index.js')).href);
    const app = await createApp({ desk: sample.productionOrderDesk(), logger: false });
    const offer = sample.buildCatalogue(sample.DATASET_SEED)[0];
    const res = await app.getHttpAdapter().getInstance().inject({
      method: 'POST',
      url: '/api/orders',
      headers: { 'idempotency-key': 'toolchain-check' },
      payload: { lines: [{ offerId: offer.offerId, quantity: 1 }], deliveryPin: { lat: 9.01, lng: 38.76 }, expectedTotal: offer.unitPrice },
    });
    await app.close();
    assert.deepEqual([Reflect.getMetadata('design:paramtypes', OrdersController), res.statusCode], [[OrderPlacement], 201]);
  });
});

describe('S-001 AC-14 logging and tracing', () => {
  it('S-001 AC-14 both arms configure pino at info with no body serializers', async () => {
    const sample = await import(pathToFileURL(path.join(REPO, 'packages/s001-sample/dist/index.js')).href);
    const mains = Object.values(ARMS).map((dir) => /logger: \{ \.\.\.LOGGER_OPTIONS \}/.test(read(`${dir}/src/main.ts`)));
    const serializers = Object.values(ARMS).map((dir) => sources(dir).some((s) => /serializers|logBody|req\.body/.test(s)));
    assert.deepEqual([sample.LOGGER_OPTIONS, mains, serializers], [{ level: 'info' }, [true, true], [false, false]]);
  });

  it('S-001 AC-14 no @opentelemetry package is declared or imported', () => {
    const dirs = [...Object.values(ARMS), 'packages/s001-sample', 'packages/s001-clients'];
    const hits = dirs.filter((dir) => read(`${dir}/package.json`).includes('@opentelemetry') || (dir.startsWith('apps') && sources(dir).some((s) => s.includes('@opentelemetry'))));
    assert.deepEqual(hits, []);
  });
});
