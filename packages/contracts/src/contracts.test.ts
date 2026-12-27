import { readdirSync, readFileSync } from 'node:fs';
import { pendingStates, problem, problems } from '@repo/errors';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { id, type Operation, operations, problemBody } from './index.ts';

const all: Operation[] = Object.values(operations);
const stage0 = all.filter((o) => o.stage === '0' && !o.proposed);
const later = all.filter((o) => o.stage !== '0' || o.proposed);
const nameOf = (schema: z.ZodType) => z.globalRegistry.get(schema)?.id;
const bodies = (list: Operation[]) => list.flatMap((o) => [o.body, o.response].filter((s) => s !== undefined));

type Node = { properties?: object; additionalProperties?: unknown };
const jsonOf = (schema: z.ZodType, io: 'input' | 'output') => z.toJSONSchema(schema, { io });
const partsOf = (schema: z.ZodType, io: 'input' | 'output') =>
  new Map<string, Node>(Object.entries(jsonOf(schema, io).$defs ?? {}));
const objectsIn = (node: unknown): Node[] =>
  Array.isArray(node)
    ? node.flatMap(objectsIn)
    : node !== null && typeof node === 'object'
      ? [...('properties' in node ? [node as Node] : []), ...Object.values(node).flatMap(objectsIn)]
      : [];
const namesIn = (schema: z.ZodType, io: 'input' | 'output') =>
  objectsIn(jsonOf(schema, io)).flatMap((o) => Object.keys(o.properties ?? {}));
const outsideMoney = (schema: z.ZodType, io: 'input' | 'output') => {
  const { $defs, ...root } = jsonOf(schema, io);
  return objectsIn([
    root,
    ...Object.entries($defs ?? {})
      .filter(([name]) => name !== 'Money')
      .map(([, part]) => part),
  ]);
};

describe('ADR-0055 Decision 2: component names', () => {
  it('names the request and the response of every Stage 0 operation', () => {
    expect(stage0.length).toBeGreaterThan(60);
    expect(bodies(stage0).filter((s) => !nameOf(s))).toEqual([]);
  });

  it('gives every shared shape of Stage 0 a name of its own', () => {
    const together = z.tuple([problemBody, ...bodies(stage0)]);
    const names = [...partsOf(together, 'output').keys()].filter((n) => !/(Request|Response)$/.test(n));
    expect(names.sort()).toEqual([
      'Address',
      'CartLine',
      'CartPromo',
      'CartTotals',
      'Money',
      'OrderDelivery',
      'OrderLine',
      'OrderTotals',
      'Problem',
    ]);
  });

  it('names no later-stage or proposed request or response', () => {
    expect(bodies(later).filter(nameOf)).toEqual([]);
  });

  it('writes every name in PascalCase', () => {
    expect(
      bodies(stage0)
        .map(nameOf)
        .filter((n) => !/^([A-Z][a-z0-9]+)+$/.test(n ?? '')),
    ).toEqual([]);
  });

  it('emits nested named schemas as $ref', () => {
    const parts = partsOf(operations.placeOrder.response, 'output');
    expect([...parts.keys()].sort()).toEqual(['Money', 'OrderTotals', 'PlaceOrderResponse']);
    expect(JSON.stringify(parts.get('PlaceOrderResponse'))).toContain('"totals":{"$ref":"#/$defs/OrderTotals"}');
    expect(JSON.stringify(parts.get('OrderTotals'))).toContain('"total":{"$ref":"#/$defs/Money"}');
  });

  it('never writes money out inline in a Stage 0 schema', () => {
    const inline = bodies(stage0).filter((s) => {
      return outsideMoney(s, 'output').some((o) => 'amountMinor' in (o.properties ?? {}));
    });
    expect(inline.map(nameOf)).toEqual([]);
  });
});

describe('ADR-0030: names', () => {
  const camel = /^[a-z][a-zA-Z0-9]*$/;

  it('writes every property and query parameter in camelCase', () => {
    const names = all.flatMap((o) => [
      ...(o.query ? namesIn(o.query, 'input') : []),
      ...(o.body ? namesIn(o.body, 'input') : []),
      ...(o.response ? namesIn(o.response, 'output') : []),
    ]);
    expect(names).toContain('amountMinor');
    expect(names.filter((n) => !camel.test(n))).toEqual([]);
  });

  it('writes every path parameter in camelCase', () => {
    const params = all.flatMap((o) => [...o.path.matchAll(/\{([^}]*)\}/g)].map((m) => m[1] ?? ''));
    expect(params).toContain('orderId');
    expect(params.filter((n) => !camel.test(n))).toEqual([]);
  });
});

describe('docs/api/contracts/README.md: field notation', () => {
  it('accepts only a UUIDv7 as an id', () => {
    expect(id.safeParse('0193f5a5-0000-7a00-8b00-c0d0e0f01021').success).toBe(true);
    expect(id.safeParse('9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d').success).toBe(false);
  });

  it('refuses an unknown field at every level of a request, money aside (T0-030)', () => {
    const open = all.filter((o) =>
      [o.query, o.body].some((s) => s && outsideMoney(s, 'input').some((n) => n.additionalProperties !== false)),
    );
    expect(open.map((o) => o.id)).toEqual([]);
  });

  it('drops a field no response names', () => {
    const answer = {
      challengeId: '0193f5a5-0000-7a00-8b00-c0d0e0f01021',
      expiresAt: '2026-12-03T10:30:00Z',
      resendAfterSeconds: 60,
    };
    expect(operations.createOtpChallenge.response.parse({ ...answer, demoCode: '123456' })).toEqual(answer);
  });

  it('lets no response object carry fields it does not name', () => {
    const open = all.filter(
      (o) => o.response && objectsIn(jsonOf(o.response, 'output')).some((n) => n.additionalProperties !== false),
    );
    expect(open.map((o) => o.id)).toEqual([]);
  });

  it('keeps the sign-in code out of every response', () => {
    const telling = all.filter((o) => o.response && namesIn(o.response, 'output').includes('demoCode'));
    expect(telling.map((o) => o.id)).toEqual([]);
  });
});

describe('ADR-0014: errors', () => {
  it('names only codes of the catalogue', () => {
    const known = new Set<string>([...Object.keys(problems), ...Object.keys(pendingStates)]);
    expect(all.flatMap((o) => o.errors).filter((code) => !known.has(code))).toEqual([]);
  });

  it('describes the body that packages/errors builds', () => {
    const body = problem('STOCK_INSUFFICIENT', {
      traceId: '4bf92f3577b34da6a3ce929d0e0e4736',
      detail: 'Only 1 left.',
      errors: [{ field: 'lines[0].quantity', code: 'STOCK_INSUFFICIENT', detail: 'Only 1 left' }],
    });
    expect(nameOf(problemBody)).toBe('Problem');
    expect(problemBody.parse(body)).toEqual(body);
    expect(problemBody.safeParse({ ...body, code: 'NOT_A_CODE' }).success).toBe(false);
  });
});

it('ADR-0055 Decision 6: no file imports Fastify or its bridge', () => {
  const src = new URL('.', import.meta.url);
  const files = readdirSync(src, { recursive: true, encoding: 'utf8' }).filter((f) => /\.ts$/.test(f));
  const text = files.map((f) => readFileSync(new URL(f.replaceAll('\\', '/'), src), 'utf8'));
  expect(files.length).toBeGreaterThan(10);
  expect(text.filter((t) => /['"](@fastify\/|fastify)/.test(t))).toEqual([]);
});
