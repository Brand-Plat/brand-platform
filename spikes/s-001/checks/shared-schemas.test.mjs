// S-001 AC-4: both arms use the sample module's Zod v4 schemas and define none of their own; the domain imports no
// framework. Run: node --test spikes/s-001/checks/shared-schemas.test.mjs
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const SCHEMAS = ['Money', 'DeliveryPin', 'OrderLine', 'CreateOrderRequest', 'Order', 'Problem', 'ValidationProblem'];
const ARMS = ['apps/server', 'apps/s001-arm-fastify'];
const srcFiles = (dir) =>
  readdirSync(path.join(REPO, dir, 'src'))
    .filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'))
    .map((f) => ({ file: `${dir}/src/${f}`, text: readFileSync(path.join(REPO, dir, 'src', f), 'utf8') }));

describe('S-001 AC-4', () => {
  it('S-001 AC-4 arms import every schema from @repo/s001-sample and define none', () => {
    const local = ARMS.flatMap(srcFiles).filter(({ text }) =>
      SCHEMAS.some((s) => new RegExp(`(const|let|var)\\s+${s}\\s*=|\\.meta\\(\\{\\s*id:`).test(text)),
    );
    const imported = new Set(
      ARMS.flatMap(srcFiles).flatMap(({ text }) =>
        [...text.matchAll(/import\s*\{([^}]*)\}\s*from\s*'@repo\/s001-sample'/g)].flatMap((m) =>
          m[1].split(',').map((n) => n.replace(/^\s*type\s+/, '').trim()),
        ),
      ),
    );
    const used = ['CreateOrderRequest', 'Order', 'Problem', 'ValidationProblem'];
    assert.deepEqual([local.map((f) => f.file), used.filter((s) => !imported.has(s))], [[], []]);
  });

  it('S-001 AC-4 the shared module defines every schema once, with a component id', () => {
    const contracts = readFileSync(path.join(REPO, 'packages/s001-sample/src/contracts.ts'), 'utf8');
    const missing = SCHEMAS.filter((s) => !new RegExp(`export const ${s} =[\\s\\S]*?\\.meta\\(\\{ id: '${s}' \\}\\)`).test(contracts));
    assert.deepEqual(missing, []);
  });

  it('S-001 AC-4 the order route of both arms is wired to the shared schema objects, used as exported', () => {
    // `CreateOrderRequest.loose()`, `z.object(...)` or a local schema in place of a shared one fails these patterns
    const armB = readFileSync(path.join(REPO, 'apps/s001-arm-fastify/src/orders.routes.ts'), 'utf8');
    const armA = readFileSync(path.join(REPO, 'apps/server/src/orders.controller.ts'), 'utf8');
    const wiring = {
      'arm B body': /\bbody: CreateOrderRequest,/,
      'arm B 201': /\b201: Order,/,
      'arm B 409': /\b409: problem\('[^']*', Problem\),/,
      'arm B 422': /\b422: problem\('[^']*', ValidationProblem\),/,
      'arm A request dto': /class CreateOrderDto extends createZodDto\(CreateOrderRequest\) \{\}/,
      'arm A order dto': /class OrderDto extends createZodDto\(Order\) \{\}/,
      'arm A problem dto': /class ProblemDto extends createZodDto\(Problem\) \{\}/,
      'arm A validation dto': /class ValidationProblemDto extends createZodDto\(ValidationProblem\) \{\}/,
      'arm A 409': /@problem\(409, '[^']*', ProblemDto\)/,
      'arm A 422': /@problem\(422, '[^']*', ValidationProblemDto\)/,
      'arm A body': /@Body\(\) body: CreateOrderDto,/,
      'arm A 201': /@ZodResponse\(\{ status: 201, [^}]*type: OrderDto \}\)/,
    };
    const missing = Object.entries(wiring)
      .filter(([name, pattern]) => !pattern.test(name.startsWith('arm B') ? armB : armA))
      .map(([name]) => name);
    assert.deepEqual(missing, []);
  });

  it('S-001 AC-4 domain imports no framework', () => {
    const framework = /from\s+'(@nestjs\/[^']+|fastify[^']*|@fastify\/[^']+|kysely|pg|ioredis)'/;
    const hits = srcFiles('packages/s001-sample').filter(({ text }) => framework.test(text));
    assert.deepEqual(hits.map((f) => f.file), []);
  });
});
