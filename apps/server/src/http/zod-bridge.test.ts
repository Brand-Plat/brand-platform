import { Readable } from 'node:stream';
import { type Operation, operation, operations } from '@repo/contracts';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { appWith, withoutChecks } from '../../test/run-http.ts';
import { type Route, route } from '../module.ts';

const id = '0193f5a5-0000-7a00-8b00-c0d0e0f01021';
const amount = { amountMinor: 235_500, currency: 'ETB' as const };
const pricesUrl = `/api/product-colours/${id}/prices`;
const headers = { 'content-type': 'application/json' };

function moneyApp() {
  const seen: number[] = [];
  const { app } = appWith(
    route(withoutChecks(operations.setPrice), async ({ body }) => {
      seen.push(body.price.amountMinor);
      return { priceId: id, stateCode: null };
    }),
    route(withoutChecks(operations.createRefund), async ({ body }) => {
      seen.push(body.amount.amountMinor);
      return { refundId: id, status: 'REQUESTED' as const, stateCode: null };
    }),
  );
  const send = {
    setPrice: (price: string) => app.inject({ method: 'PUT', url: pricesUrl, headers, payload: `{"price":${price}}` }),
    createRefund: (value: string) => {
      const payload = `{"orderId":"${id}","reasonCode":"DAMAGED","amount":${value}}`;
      return app.inject({ method: 'POST', url: '/api/refunds', headers, payload });
    },
  };
  return { seen, send };
}

const moneyOf = (amountMinor: string) => `{"amountMinor":${amountMinor},"currency":"ETB"}`;

describe('money in a request', () => {
  it.each([
    ['setPrice', '235500', 235_500, 200],
    ['setPrice', '0', 0, 200],
    ['setPrice', '2355.00e2', 235_500, 200],
    ['setPrice', '235500.0', 235_500, 200],
    ['createRefund', '1', 1, 201],
    ['createRefund', '9007199254740991', 9_007_199_254_740_991, 201],
  ] as const)('%s takes %s', async (name, written, read, status) => {
    const { seen, send } = moneyApp();
    const answer = await send[name](moneyOf(written));

    expect([answer.statusCode, seen]).toEqual([status, [read]]);
  });

  it.each([
    ['setPrice', '-1', 'price.amountMinor'],
    ['setPrice', '12.5', 'price.amountMinor'],
    ['setPrice', '235500.00000000001', 'body'],
    ['setPrice', '235499.99999999999', 'body'],
    ['setPrice', '4503599627370496.5', 'body'],
    ['setPrice', '1e-999', 'body'],
    ['createRefund', '0', 'amount.amountMinor'],
    ['createRefund', '-1', 'amount.amountMinor'],
    ['createRefund', '12.5', 'amount.amountMinor'],
    ['createRefund', '9007199254740993', 'amount.amountMinor'],
    ['createRefund', '235500.00000000001', 'body'],
    ['createRefund', '235499.99999999999', 'body'],
    ['createRefund', '4503599627370496.5', 'body'],
    ['createRefund', '1e-999', 'body'],
  ] as const)('%s refuses %s before its handler runs', async (name, written, field) => {
    const { seen, send } = moneyApp();
    const answer = await send[name](moneyOf(written));

    expect(answer.statusCode).toBe(422);
    expect(answer.json()).toMatchObject({ code: 'VALIDATION_FAILED', errors: [{ field }] });
    expect(seen).toEqual([]);
  });
});

it.each([
  ['setPrice', 'price'],
  ['createRefund', 'amount'],
] as const)('%s refuses an unknown field in its money', async (name, field) => {
  const { seen, send } = moneyApp();
  const answer = await send[name](JSON.stringify({ ...amount, note: 'x' }));

  expect([answer.statusCode, answer.json().errors[0].field, seen]).toEqual([422, field, []]);
});

it.each([
  ['arrays', '[', ']'],
  ['objects', '{"a":', '}'],
])(
  'TM-024: %s nested deeper than the parser can follow are refused, and the server still answers',
  async (_, open, close) => {
    const depth = 100_000;
    const { seen, send } = moneyApp();
    const answer = await send.setPrice(`${open.repeat(depth)}${open === '[' ? '' : '1'}${close.repeat(depth)}`);

    expect([answer.statusCode, answer.json().code]).toEqual([422, 'VALIDATION_FAILED']);
    expect(seen).toEqual([]);
  },
);

it('money with an unknown field is sent without it in a response', async () => {
  const unitCost = { ...amount, note: 'only we may see this' };
  const { app } = appWith(route(withoutChecks(operations.listPrices), async () => ({ items: [], unitCost })));
  const answer = await app.inject(pricesUrl);

  expect(answer.json()).toEqual({ items: [], unitCost: amount });
});

it('a number that stays a fraction, and digits inside text, are left to the contract', async () => {
  const seen: unknown[] = [];
  const body = z.strictObject({ lat: z.number(), note: z.string() });
  const place = operation({ ...withoutChecks(operations.setPrice), id: 'place', stage: 'test', body });
  const { app } = appWith(
    route(place, async (accepted) => {
      seen.push(accepted.body);
      return { priceId: null, stateCode: null };
    }),
  );
  const payload = '{"lat":9.0108,"note":"1.00000000000000000001"}';
  await app.inject({ method: 'PUT', url: pricesUrl, headers, payload });

  expect(seen).toEqual([{ lat: 9.0108, note: '1.00000000000000000001' }]);
});

function refundList() {
  const seen: unknown[] = [];
  const { app } = appWith(
    route(withoutChecks(operations.listRefunds), async ({ query }) => {
      seen.push(query.limit);
      return { items: [], nextCursor: null };
    }),
  );
  return { app, seen };
}

describe('TM-025: the limit of a list', () => {
  it.each([1, 100])('%s is accepted', async (limit) => {
    const { app, seen } = refundList();
    const answer = await app.inject(`/api/refunds?limit=${limit}`);

    expect([answer.statusCode, seen]).toEqual([200, [limit]]);
  });

  it.each(['0', '101', '99.9', '100.000000000000001', '0x64', '1e2', '-1', ''])('"%s" is refused', async (limit) => {
    const { app, seen } = refundList();
    const answer = await app.inject(`/api/refunds?limit=${limit}`);

    expect([answer.statusCode, seen]).toEqual([422, []]);
    expect(answer.json()).toMatchObject({ code: 'VALIDATION_FAILED', errors: [{ field: 'limit' }] });
  });
});

it('a path parameter reaches the handler', async () => {
  const { app } = appWith(
    route(withoutChecks(operations.setPrice), async ({ params }) => ({
      priceId: params.variantId ?? null,
      stateCode: null,
    })),
  );
  const answer = await app.inject({ method: 'PUT', url: pricesUrl, payload: { price: amount } });

  expect(answer.json()).toMatchObject({ priceId: id });
});

it.each([
  ['/api/offers:resolve', 200],
  ['/api/offersresolve', 404],
])('a path with a verb after a colon: %s is answered with %s', async (url, status) => {
  const { app } = appWith(route(withoutChecks(operations.resolveOffers), async () => ({ items: [] })));
  const answer = await app.inject({ method: 'POST', url, payload: { offerIds: [id] } });

  expect(answer.statusCode).toBe(status);
});

describe('what the contract does not name', () => {
  const recording = (served: Operation) => {
    const seen: unknown[] = [];
    const handle: Route['handle'] = async (accepted) => void seen.push(accepted);
    return { seen, app: appWith({ operation: served, handle }).app };
  };
  const withoutBody = { ...withoutChecks(operations.activateProductColour), path: '/colours/{variantId}' };
  const post = { method: 'POST', url: `/api/colours/${id}` } as const;

  it('is refused in a query', async () => {
    const { app, seen } = recording(operations.getHealthLive);
    const answer = await app.inject('/api/health/live?extra=1');

    expect(answer.statusCode).toBe(422);
    expect(answer.json()).toMatchObject({ code: 'VALIDATION_FAILED', errors: [{ field: 'query' }] });
    expect(seen).toEqual([]);
  });

  it.each(
    [
      { served: withoutBody, request: post },
      { served: operations.getHealthLive, request: { method: 'GET', url: '/api/health/live' } as const },
      { served: operations.getHealthReady, request: { method: 'GET', url: '/api/health/ready' } as const },
    ].flatMap((route) => ['{"extra":1}', '[1]', 'null', '{'].map((payload) => ({ ...route, payload }))),
  )('is refused in a body: $request.method $request.url $payload', async ({ served, request, payload }) => {
    const { app, seen } = recording(served);
    const sent = { ...headers, 'content-length': String(payload.length) };
    const answer = await app.inject({ ...request, headers: sent, payload });

    expect(answer.statusCode).toBe(422);
    expect(answer.json()).toMatchObject({ code: 'VALIDATION_FAILED', errors: [{ field: 'body' }] });
    expect(answer.json().traceId).toBe(answer.headers['trace-id']);
    expect(seen).toEqual([]);
  });

  it('is refused in a body whose length is not said', async () => {
    const { app, seen } = recording(operations.getHealthLive);
    const sent = { ...headers, 'transfer-encoding': 'chunked' };
    const answer = await app.inject({ url: '/api/health/live', headers: sent, payload: Readable.from(['[1]']) });

    expect(answer.statusCode).toBe(422);
    expect(seen).toEqual([]);
  });

  it('is not seen in a GET that says its body is empty', async () => {
    const { app, seen } = recording(operations.getHealthLive);
    await app.inject({ url: '/api/health/live', headers: { 'content-length': '0' } });

    expect(seen).toHaveLength(1);
  });

  it.each([
    ['nothing', post],
    ['an empty object', { ...post, payload: {} }],
  ])('is undefined for the handler when the client sent %s', async (_, request) => {
    const { app, seen } = recording(withoutBody);
    await app.inject(request);

    expect(seen).toEqual([{ params: { variantId: id }, query: undefined, body: undefined }]);
  });
});

describe('ADR-0055 Decision 3: a route declares', () => {
  async function schemaOf(served: Operation) {
    const { app } = appWith({ operation: served, handle: async () => undefined });
    const schemas: { params?: unknown; response?: unknown }[] = [];
    app.addHook('onRoute', ({ schema }) => void schemas.push(schema ?? {}));
    await app.ready();
    return schemas[0];
  }

  it.each<[string, Operation, string[]]>([
    ['getHealthLive', operations.getHealthLive, ['200', '422', '500']],
    ['getHealthReady', operations.getHealthReady, ['200', '422', '500', '503']],
    ['setPrice', withoutChecks(operations.setPrice), ['200', '202', '404', '422', '500']],
    ['createRefund', withoutChecks(operations.createRefund), ['201', '202', '404', '422', '500']],
    ['revokeCurrentSession', withoutChecks(operations.revokeCurrentSession), ['204', '401', '422', '500']],
  ])('every status it sends: %s', async (_, served, statuses) => {
    const schema = await schemaOf(served);

    expect(Object.keys(Object(schema?.response))).toEqual(statuses);
  });

  it('its path parameters', async () => {
    const schema = await schemaOf(withoutChecks(operations.setPrice));

    expect(Object.keys(Object(schema?.params).shape)).toEqual(['variantId']);
  });
});

it.each([
  ['APPROVAL_REQUIRED' as const, 202],
  [null, 200],
])('an answer with the state %s has status %s', async (stateCode, status) => {
  const { app } = appWith(route(withoutChecks(operations.setPrice), async () => ({ priceId: null, stateCode })));
  const answer = await app.inject({ method: 'PUT', url: pricesUrl, payload: { price: amount } });

  expect([answer.statusCode, answer.json()]).toEqual([status, { priceId: null, stateCode }]);
});

it('a pending state the contract does not list is a fault of the server', async () => {
  const served = { ...withoutChecks(operations.setPrice), errors: [] };
  const answered = { priceId: null, stateCode: 'APPROVAL_REQUIRED' as const };
  const { app } = appWith({ operation: served, handle: async () => answered });
  const answer = await app.inject({ method: 'PUT', url: pricesUrl, payload: { price: amount } });

  expect([answer.statusCode, answer.json().code]).toEqual([500, 'SYSTEM_INTERNAL_ERROR']);
});

it('a route without a response schema sends no body, whatever its handler gives', async () => {
  const served = withoutChecks(operations.revokeCurrentSession);
  const { app } = appWith({ operation: served, handle: async () => 'not for the client' });
  const answer = await app.inject({ method: 'DELETE', url: `/api${served.path}` });

  expect([answer.statusCode, answer.body]).toEqual([204, '']);
});

describe('TM-006: a route whose protection is not built yet stops the start', () => {
  const open = { ...operations.getHealthLive, id: 'open' };
  const answer = async () => ({ status: 'OK' });

  it.each<[string, Operation, string]>([
    ['a staff session', { ...open, auth: { kind: 'staff', permission: 'pricing.edit' } }, 'staff'],
    ['a customer session', { ...open, auth: { kind: 'customer' } }, 'customer'],
    ['a cart', { ...open, auth: { kind: 'cart' } }, 'cart'],
    ['a warehouse session', { ...open, auth: { kind: 'warehouse' } }, 'warehouse'],
    ['a signature', { ...open, auth: { kind: 'webhook' } }, 'webhook'],
    ['an idempotency key', { ...open, idempotencyKey: true }, 'Idempotency-Key'],
    ['the real price route', operations.setPrice, 'setPrice'],
  ])('%s', async (_, served, named) => {
    const { app } = appWith({ operation: served, handle: answer });

    await expect(app.ready()).rejects.toThrow(named);
  });

  it.each(['internal', 'public'] as const)('but an %s route starts', async (kind) => {
    const { app } = appWith({ operation: { ...open, auth: { kind } }, handle: answer });
    const response = await app.inject('/api/health/live');

    expect(response.statusCode).toBe(200);
  });
});
