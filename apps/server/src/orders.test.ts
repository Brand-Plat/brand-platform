import { buildCatalogue, DATASET_SEED, LOGGER_OPTIONS, OrderDesk, uuidV7From } from '@repo/s001-sample';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp, type InjectableApp } from './app.module.js';

/** One pino line reduced to what must match across arms: message, level and field names, not times or ids. */
const logShape = (line: string) => {
  const entry = JSON.parse(line);
  return {
    msg: entry.msg,
    level: entry.level,
    keys: Object.keys(entry).sort(),
    req: entry.req && Object.keys(entry.req).sort(),
    res: entry.res,
  };
};
// the same literal is in apps/s001-arm-fastify/src/orders.test.ts: both arms log a request identically
const REQUEST_LOG_SHAPE = [
  {
    msg: 'incoming request',
    level: 30,
    keys: ['hostname', 'level', 'msg', 'pid', 'req', 'reqId', 'time'],
    req: ['host', 'method', 'remoteAddress', 'url'],
    res: undefined,
  },
  {
    msg: 'request completed',
    level: 30,
    keys: ['hostname', 'level', 'msg', 'pid', 'reqId', 'res', 'responseTime', 'time'],
    req: undefined,
    res: { statusCode: 201 },
  },
];

const TRACE = '0af7651916cd43dd8448eb211c80319c';
const GENERATED = '11111111111111111111111111111111';
const offers = buildCatalogue(DATASET_SEED);
const [first, second] = offers;

function testDesk() {
  let next = 0;
  const ids = {
    orderId: () => {
      next += 1;
      return uuidV7From(Date.UTC(2026, 11, 20), [next, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    },
  };
  const catalogue = new Map(offers.map((o) => [o.offerId, o.unitPrice]));
  return new OrderDesk(catalogue, { now: () => new Date('2026-12-20T10:00:00.000Z') }, ids);
}

const validBody = () => ({
  lines: [
    { offerId: first?.offerId, quantity: 2 },
    { offerId: second?.offerId, quantity: 1 },
  ],
  deliveryPin: { lat: 9.03, lng: 38.74 },
  expectedTotal: {
    amountMinor: (first?.unitPrice.amountMinor ?? 0) * 2 + (second?.unitPrice.amountMinor ?? 0),
    currency: 'ETB',
  },
});

let app: InjectableApp;
beforeEach(async () => {
  app = await createApp({ desk: testDesk(), logger: false, generateTraceId: () => GENERATED });
});
afterEach(async () => {
  await app.close();
});

const post = (payload: unknown, headers: Record<string, string> = { 'idempotency-key': 'key-1' }) =>
  app.inject({ method: 'POST', url: '/api/orders', payload: payload as object, headers });

describe('arm A orders', () => {
  it('S-001 AC-9 a valid order returns 201 with the priced order', async () => {
    const res = await post(validBody());
    expect(res.statusCode).toBe(201);
    expect(res.headers['content-type']).toMatch(/^application\/json/);
    expect(res.json()).toMatchObject({ total: validBody().expectedTotal, createdAt: '2026-12-20T10:00:00.000Z' });
  });

  it('S-001 AC-9 schema-breaking body returns 422 VALIDATION_FAILED with field paths', async () => {
    const res = await post({
      ...validBody(),
      lines: [],
      deliveryPin: { lat: 1, lng: 38.74 },
      expectedTotal: { amountMinor: 1.5, currency: 'ETB' },
    });
    expect(res.statusCode).toBe(422);
    expect(res.headers['content-type']).toMatch(/^application\/problem\+json/);
    const body = res.json();
    expect(body.code).toBe('VALIDATION_FAILED');
    expect(body.errors.map((e: { field: string }) => e.field).sort()).toEqual([
      'deliveryPin.lat',
      'expectedTotal.amountMinor',
      'lines',
    ]);
  });

  it('S-001 AC-9 an invalid line element gets one whole field error with an indexed path', async () => {
    const res = await post({ ...validBody(), lines: [{ offerId: first?.offerId, quantity: 0 }] });
    expect(res.statusCode).toBe(422);
    expect(res.json().errors).toEqual([
      { field: 'lines[0].quantity', code: 'TOO_SMALL', detail: 'Too small: expected number to be >=1' },
    ]);
  });

  it('S-001 AC-9 a body that is not JSON returns 422 VALIDATION_FAILED', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/orders',
      payload: '{not json',
      headers: { 'content-type': 'application/json', 'idempotency-key': 'k' },
    });
    expect(res.statusCode).toBe(422);
    expect(res.json().code).toBe('VALIDATION_FAILED');
  });

  it('S-001 AC-9 same key with different payload returns 409 IDEMPOTENCY_KEY_REUSED', async () => {
    expect((await post(validBody())).statusCode).toBe(201);
    const res = await post({ ...validBody(), deliveryPin: { lat: 9.1, lng: 38.8 } });
    expect(res.statusCode).toBe(409);
    expect(res.json().code).toBe('IDEMPOTENCY_KEY_REUSED');
  });

  it('S-001 AC-9 a missing Idempotency-Key returns 400 and a changed price 409', async () => {
    expect((await post(validBody(), {})).json()).toMatchObject({ status: 400, code: 'IDEMPOTENCY_KEY_REQUIRED' });
    const changed = await post({ ...validBody(), expectedTotal: { amountMinor: 1, currency: 'ETB' } });
    expect(changed.json()).toMatchObject({ status: 409, code: 'CART_PRICE_CHANGED' });
  });
});

describe('arm A request logging', () => {
  it('S-001 AC-14 one order writes the same two pino request lines as arm B, with no body', async () => {
    const lines: string[] = [];
    const logged = await createApp({
      desk: testDesk(),
      logger: { ...LOGGER_OPTIONS, stream: { write: (line: string) => lines.push(line) } },
      generateTraceId: () => GENERATED,
    });
    await logged.inject({
      method: 'POST',
      url: '/api/orders',
      payload: validBody(),
      headers: { 'idempotency-key': 'log-1' },
    });
    await logged.close();
    expect(lines.map(logShape)).toEqual(REQUEST_LOG_SHAPE);
    expect(lines.join('\n')).not.toMatch(/"(lat|lng|body|payload)"\s*:/);
  });
});

describe('arm A problems and trace ids', () => {
  it('S-001 AC-8 problem carries traceId equal to the Trace-Id header', async () => {
    const res = await post({});
    expect(res.headers['trace-id']).toBe(GENERATED);
    expect(res.json().traceId).toBe(GENERATED);
  });

  it('S-001 AC-8 an incoming traceparent trace-id is reused', async () => {
    const res = await post({}, { 'idempotency-key': 'k', traceparent: `00-${TRACE}-b7ad6b7169203331-01` });
    expect(res.headers['trace-id']).toBe(TRACE);
    expect(res.json().traceId).toBe(TRACE);
  });

  it('S-001 AC-8 an invalid traceparent gets a generated id', async () => {
    const res = await post(validBody(), { 'idempotency-key': 'k', traceparent: '00-zz-01' });
    expect(res.statusCode).toBe(201);
    expect(res.headers['trace-id']).toBe(GENERATED);
  });

  it('S-001 AC-10 a schema-rejected response becomes 500 SYSTEM_INTERNAL_ERROR and leaks no body', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/spike-probes/invalid-order' });
    expect(res.statusCode).toBe(500);
    expect(res.headers['content-type']).toMatch(/^application\/problem\+json/);
    expect(res.json()).toEqual({
      type: 'urn:s001:problem:system-internal-error',
      title: 'Internal error',
      status: 500,
      code: 'SYSTEM_INTERNAL_ERROR',
      traceId: GENERATED,
    });
  });

  it('S-001 AC-17 the stats probe counts created orders and health answers', async () => {
    await post(validBody());
    await post(validBody(), { 'idempotency-key': 'key-2' });
    const stats = await app.inject({ method: 'GET', url: '/api/spike-probes/stats' });
    expect(stats.json()).toEqual({ ordersCreated: 2 });
    expect((await app.inject({ method: 'GET', url: '/api/health' })).json()).toEqual({ status: 'ok' });
  });
});

// Founder decision 2026-12-20: the unknown-route 404 is not fixed on the spike branch (T0-030 builds the real
// not-found handler). This test pins the gap, and summarize.mjs reads a passing "AC-8 gap" test as AC-8 not met.
describe('arm A known gaps', () => {
  it('S-001 AC-8 gap: an unknown route gets the framework default JSON 404, not problem+json (T0-030)', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/nope' });
    expect([res.statusCode, res.headers['content-type'], res.headers['trace-id'], res.json()]).toEqual([
      404,
      'application/json; charset=utf-8',
      GENERATED,
      { message: 'Cannot GET /api/nope', error: 'Not Found', statusCode: 404 },
    ]);
  });
});
