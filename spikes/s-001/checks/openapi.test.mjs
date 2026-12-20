// S-001 AC-5 and AC-6: each arm generates an OpenAPI 3.1 document without boot errors, the committed evidence file is
// that document, and the nested order schemas are named components joined by $ref.
// The plan named a validation against the official OAS 3.1 JSON Schema with ajv; ajv is not an approved dependency and
// the schema could not be fetched in the implement session, so this check tests the 3.1 structure directly (see the
// implement record). Run: node --test spikes/s-001/checks/openapi.test.mjs
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const ARMS = {
  a: { dir: 'apps/server', filter: '@repo/s001-arm-nest', evidence: 'spikes/s-001/evidence/openapi-arm-a.json' },
  b: { dir: 'apps/s001-arm-fastify', filter: '@repo/s001-arm-fastify', evidence: 'spikes/s-001/evidence/openapi-arm-b.json' },
};
const doc = (arm) => JSON.parse(readFileSync(path.join(REPO, ARMS[arm].evidence), 'utf8'));
// arm A's nestjs-zod names response-side components with an `_Output` suffix; the report records the difference
const named = (schemas, base) => (schemas[base] ? base : schemas[`${base}_Output`] ? `${base}_Output` : null);

function walk(node, visit, at = '#') {
  if (node === null || typeof node !== 'object') return;
  visit(node, at);
  for (const [k, v] of Object.entries(node)) walk(v, visit, `${at}/${k}`);
}

function resolves(document, ref) {
  return ref
    .slice(2)
    .split('/')
    .reduce((n, key) => (n === undefined ? undefined : n[key.replace(/~1/g, '/').replace(/~0/g, '~')]), document);
}

const generated = {};
before(() => {
  const tmp = mkdtempSync(path.join(os.tmpdir(), 's001-openapi-'));
  for (const [arm, spec] of Object.entries(ARMS)) {
    const b = spawnSync('pnpm', ['--filter', spec.filter, 'build'], { cwd: REPO, encoding: 'utf8', shell: process.platform === 'win32' });
    assert.equal(b.status, 0, b.stderr);
    const out = path.join(tmp, `${arm}.json`);
    const r = spawnSync(process.execPath, [path.join(REPO, spec.dir, 'dist/openapi.js'), out], { cwd: path.join(REPO, spec.dir), encoding: 'utf8' });
    generated[arm] = { status: r.status, stderr: r.stderr, document: r.status === 0 ? JSON.parse(readFileSync(out, 'utf8')) : null };
  }
});

describe('S-001 AC-7 the committed clients', () => {
  it('S-001 AC-7 regenerating each client from its committed OpenAPI file gives the committed client byte for byte', () => {
    const tmp = mkdtempSync(path.join(os.tmpdir(), 's001-clients-'));
    const stale = ['a', 'b'].filter((arm) => {
      const out = path.join(tmp, `arm-${arm}.d.ts`);
      const r = spawnSync('pnpm', ['--filter', '@repo/s001-clients', 'exec', 'openapi-typescript', path.join(REPO, ARMS[arm].evidence), '-o', out], {
        cwd: REPO,
        encoding: 'utf8',
        shell: process.platform === 'win32',
      });
      assert.equal(r.status, 0, r.stderr);
      return readFileSync(out, 'utf8') !== readFileSync(path.join(REPO, `packages/s001-clients/src/arm-${arm}.d.ts`), 'utf8');
    });
    assert.deepEqual(stale, []);
  });
});

describe('S-001 AC-5 OpenAPI 3.1', () => {
  for (const arm of ['a', 'b']) {
    it(`S-001 AC-5 arm ${arm.toUpperCase()} generates its document with exit 0, empty stderr, equal to the committed file`, () => {
      const g = generated[arm];
      assert.deepEqual([g.status, g.stderr, g.document], [0, '', doc(arm)]);
    });

    it(`S-001 AC-5 openapi field is 3.1.x and the arm ${arm.toUpperCase()} document has the 3.1 structure`, () => {
      const d = doc(arm);
      const problems = [];
      walk(d, (node, at) => {
        if (typeof node.$ref === 'string' && resolves(d, node.$ref) === undefined) problems.push(`${at}: unresolved ${node.$ref}`);
        if ('nullable' in node && typeof node.nullable === 'boolean') problems.push(`${at}: 3.0 keyword nullable`);
        for (const k of ['exclusiveMinimum', 'exclusiveMaximum']) {
          if (typeof node[k] === 'boolean') problems.push(`${at}: 3.0 boolean ${k}`);
        }
      });
      const op = d.paths?.['/api/orders']?.post;
      assert.deepEqual(
        [/^3\.1\.\d+$/.test(d.openapi), typeof d.info?.title, typeof d.info?.version, problems, Object.keys(op.responses).filter((s) => ['201', '409', '422'].includes(s)).sort()],
        [true, 'string', 'string', [], ['201', '409', '422']],
      );
    });

    it(`S-001 AC-6 Order references Money and DeliveryPin through #/components/schemas (arm ${arm.toUpperCase()})`, () => {
      const schemas = doc(arm).components.schemas;
      const names = ['Order', 'Money', 'DeliveryPin', 'OrderLine', 'Problem', 'ValidationProblem'].map((n) => named(schemas, n));
      const orderName = named(schemas, 'Order');
      const suffix = orderName.endsWith('_Output') ? '_Output' : '';
      const order = schemas[orderName];
      const refs = [order.properties.total.$ref, order.properties.deliveryPin.$ref, order.properties.lines.items.$ref];
      assert.deepEqual(
        [names.includes(null), refs],
        [false, ['Money', 'DeliveryPin', 'OrderLine'].map((n) => `#/components/schemas/${n}${suffix}`)],
      );
    });
  }
});
