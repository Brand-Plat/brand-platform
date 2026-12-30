import { readdirSync, readFileSync } from 'node:fs';
import { pendingStates, problem, problems } from '@repo/errors';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { id, money, type Operation, operations, problemBody, shapes } from './index.ts';

const all: Operation[] = Object.values(operations);
const stage0 = all.filter((o) => o.stage === '0' && !o.proposed);
const later = all.filter((o) => o.stage !== '0' || o.proposed);
const nameOf = (schema: z.core.$ZodType) => z.globalRegistry.get(schema)?.id;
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
      .filter(([name]) => !name.endsWith('Money'))
      .map(([, part]) => part),
  ]);
};
const childrenOf = (node: object): [string, unknown][] =>
  Object.entries(node).flatMap(([key, value]): [string, unknown][] =>
    key === 'properties' || key === '$defs' ? Object.entries(value) : [['', value]],
  );
const isFree = (node: object) =>
  Object.keys(node).length === 0 || ('type' in node && node.type === 'object' && !('properties' in node));
const freeFieldsIn = (node: unknown, field = ''): string[] =>
  node !== null && typeof node === 'object'
    ? isFree(node)
      ? [field]
      : childrenOf(node).flatMap(([name, child]) => freeFieldsIn(child, name || field))
    : [];
const freeFieldsOf = (part: 'query' | 'body' | 'response', io: 'input' | 'output') =>
  stage0.flatMap((o) => {
    const schema = o[part];
    return schema ? [...new Set(freeFieldsIn(jsonOf(schema, io)))].map((field) => `${o.id}.${field}`) : [];
  });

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
      'NotNegativeRequestMoney',
      'OrderDelivery',
      'OrderLine',
      'OrderTotals',
      'PositiveRequestMoney',
      'Problem',
    ]);
  });

  it('leaves unnamed only the shapes no Stage 0 route uses', () => {
    const unnamed = Object.entries(shapes).filter(([, s]) => !nameOf(s instanceof z.ZodArray ? s.element : s));
    expect(unnamed.map(([key]) => key).sort()).toEqual(['cart', 'notificationRows', 'task', 'tasks']);
  });

  it('gives later-stage and proposed routes no name that Stage 0 does not use', () => {
    const known = new Set(bodies(stage0).flatMap((s) => [...partsOf(s, 'output').keys()]));
    const names = bodies(later).flatMap((s) => [...partsOf(s, 'output').keys()]);
    expect(names).toContain('Money');
    expect(names.filter((n) => !known.has(n))).toEqual([]);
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

  it('refuses an unknown field in every request object that names its fields', () => {
    const open = all.filter((o) =>
      [o.query, o.body].some((s) => s && objectsIn(jsonOf(s, 'input')).some((n) => n.additionalProperties !== false)),
    );
    expect(open.map((o) => o.id)).toEqual([]);
  });
});

describe('docs/architecture/DATA_SCHEMA.md: money in a request', () => {
  const refund = { orderId: '0193f5a5-0000-7a00-8b00-c0d0e0f01021', reasonCode: 'DAMAGED' };
  const etb = (amountMinor: number) => ({ amountMinor, currency: 'ETB' });

  it.each([
    ['a price of nothing', operations.setPrice, { price: etb(0) }, true],
    ['a price below zero', operations.setPrice, { price: etb(-1) }, false],
    ['a price with an unknown field', operations.setPrice, { price: { ...etb(1), note: 'x' } }, false],
    ['a compare-at price', operations.setPrice, { price: etb(0), compareAt: etb(1) }, true],
    ['a compare-at price of nothing', operations.setPrice, { price: etb(0), compareAt: etb(0) }, false],
    ['a refund of one santim', operations.createRefund, { ...refund, amount: etb(1) }, true],
    ['a refund of nothing', operations.createRefund, { ...refund, amount: etb(0) }, false],
    ['a refund below zero', operations.createRefund, { ...refund, amount: etb(-1) }, false],
    ['a refund with an unknown field', operations.createRefund, { ...refund, amount: { ...etb(1), note: 'x' } }, false],
    ['a free delivery zone', operations.setDeliveryZone, { fee: etb(0) }, true],
    ['a delivery fee below zero', operations.setDeliveryZone, { fee: etb(-1) }, false],
    ['a gift card adjusted down', operations.adjustGiftCard, { amount: etb(-1) }, true],
  ])('%s', (_, { body }, sent, isAccepted) => {
    const issues = body.safeParse(sent).error?.issues ?? [];
    expect(issues.some(({ path }) => /^(?:price|compareAt|amount|fee)$/.test(String(path[0])))).toBe(!isAccepted);
  });

  it('a response drops an unknown money field', () => {
    const amount = { amountMinor: 235_500, currency: 'ETB' };
    expect(money.parse({ ...amount, note: 'x' })).toEqual(amount);
  });

  it('no response holds the strict money of a request', () => {
    // money that is not the shared `Money`: one of the named request kinds, or the signed one, which has no name (docs/api/contracts/README.md)
    const holding = (part: 'body' | 'response', io: 'input' | 'output') =>
      all
        .filter((o) => {
          const { $defs = {}, ...root } = o[part] ? jsonOf(o[part], io) : {};
          const others = Object.entries($defs).filter(([name]) => name !== 'Money');
          return objectsIn([root, others]).some(({ properties = {} }) => 'amountMinor' in properties);
        })
        .map((o) => o.id);
    expect(holding('body', 'input')).toEqual(expect.arrayContaining(['setPrice', 'createRefund', 'adjustGiftCard']));
    expect(holding('response', 'output')).toEqual([]);
  });

  it('TM-025: no list takes a limit over 100', () => {
    const limits = all.flatMap((o) =>
      Object.entries(o.query ? (jsonOf(o.query, 'output').properties ?? {}) : {})
        .filter(([name]) => name === 'limit')
        .map(([, schema]) => ({ id: o.id, maximum: Object(schema).maximum })),
    );
    expect(limits.length).toBeGreaterThan(40);
    expect(limits.filter(({ maximum }) => maximum !== 100)).toEqual([]);
  });
});

describe('docs/architecture/DATA_SCHEMA_STAGE_*.md: money in a request', () => {
  const etb = (amountMinor: number) => ({ amountMinor, currency: 'ETB' });
  const settlement = operations.importProviderSettlement.body.shape;
  const bounds = [
    ['addInboundCost.amount', operations.addInboundCost.body.shape.amount, 0],
    ['importProviderSettlement.fee', settlement.fee, 0],
    ['createPromotion.amount', operations.createPromotion.body.shape.amount, 1],
    ['createPromotion.minBasket', operations.createPromotion.body.shape.minBasket, 0],
    ['updatePromotion.amount', operations.updatePromotion.body.shape.amount, 1],
    ['updatePromotion.minBasket', operations.updatePromotion.body.shape.minBasket, 0],
    ['setPromotionLimits.budget', operations.setPromotionLimits.body.shape.budget, 1],
    ['setGiftCardLine.amount', operations.setGiftCardLine.body.shape.amount, 1],
    ['applyGiftCardPayment.amount', operations.applyGiftCardPayment.body.shape.amount, 0],
  ] as const;

  it.each(bounds)('%s accepts its least amount', (_, field, least) => {
    expect(field.safeParse(etb(least)).success).toBe(true);
  });

  it.each(bounds)('%s refuses one santim below its least amount', (_, field, least) => {
    const { error } = field.safeParse(etb(least - 1));

    expect(error?.issues.map(({ path }) => path.join('.'))).toEqual(['amountMinor']);
  });

  it.each([
    ['gross', settlement.gross],
    ['net', settlement.net],
  ])('a settlement of more refunds than sales has a %s below zero', (_, field) => {
    expect(field.safeParse(etb(-1)).success).toBe(true);
  });
});

describe('docs/architecture/DATA_SCHEMA_STAGE_*.md: other bounds in a request', () => {
  const { adjustGiftCard, createPromotion, updatePromotion, setPromotionLimits } = operations;
  const { createPurchase, updatePurchase, createInboundParcel, updateInboundParcel } = operations;
  const { createPurchaseClaim, createPromotionCodes, updatePromotionCode } = operations;
  const { resolveOffers, resolveVariants, createCommissionAdjustment } = operations;
  const ids = (count: number) => Array.from({ length: count }, () => '0193f5a5-0000-7a00-8b00-c0d0e0f01021');
  const tier = (percentBps: number, minQuantity = 1) => [{ minQuantity, percentBps }];
  const line = (quantity: number, unitPriceForeignMinor: number) => [{ quantity, unitPriceForeignMinor }];
  const etb = (amountMinor: number) => ({ amountMinor, currency: 'ETB' });
  const cases = [
    ['adjustGiftCard.amount', adjustGiftCard.body.shape.amount, [etb(-1), etb(1)], [etb(0), etb(-0)]],
    ['createCommissionAdjustment.amount', createCommissionAdjustment.body.shape.amount, [etb(-1), etb(1)], [etb(0)]],
    ['createPromotion.percentBps', createPromotion.body.shape.percentBps, [1, 10_000], [0, 10_001]],
    ['updatePromotion.percentBps', updatePromotion.body.shape.percentBps, [1, 10_000], [0, 10_001]],
    [
      'setPromotionLimits.tiers',
      setPromotionLimits.body.shape.tiers,
      [tier(1), tier(10_000)],
      [tier(0), tier(10_001), tier(1, 0)],
    ],
    ['createPurchase.lines', createPurchase.body.shape.lines, [line(1, 0)], [line(1, -1), line(0, 0)]],
    ['updatePurchase.lines', updatePurchase.body.shape.lines, [line(1, 0)], [line(1, -1), line(0, 0)]],
    ['createPurchase.exchangeRateMicro', createPurchase.body.shape.exchangeRateMicro, [1], [0]],
    ['updatePurchase.exchangeRateMicro', updatePurchase.body.shape.exchangeRateMicro, [1], [0]],
    ['createPurchaseClaim.quantity', createPurchaseClaim.body.shape.quantity, [1], [0]],
    ['createPromotionCodes.count', createPromotionCodes.body.shape.count, [1, 1000], [0, 1001]],
    ['createPromotionCodes.maxUses', createPromotionCodes.body.shape.maxUses, [1], [0]],
    ['createPromotionCodes.maxUsesPerCustomer', createPromotionCodes.body.shape.maxUsesPerCustomer, [1], [0]],
    ['updatePromotionCode.maxUses', updatePromotionCode.body.shape.maxUses, [1], [0]],
    ['updatePromotionCode.maxUsesPerCustomer', updatePromotionCode.body.shape.maxUsesPerCustomer, [1], [0]],
    ['createInboundParcel.declaredValueMinor', createInboundParcel.body.shape.declaredValueMinor, [0], [-1]],
    ['createInboundParcel.weightGrams', createInboundParcel.body.shape.weightGrams, [1], [0]],
    ['createInboundParcel.volumeCm3', createInboundParcel.body.shape.volumeCm3, [1], [0]],
    ['updateInboundParcel.weightGrams', updateInboundParcel.body.shape.weightGrams, [1], [0]],
    ['updateInboundParcel.volumeCm3', updateInboundParcel.body.shape.volumeCm3, [1], [0]],
    ['resolveOffers.offerIds', resolveOffers.body.shape.offerIds, [ids(1), ids(100)], [ids(0), ids(101)]],
    ['resolveVariants.variantIds', resolveVariants.body.shape.variantIds, [ids(1), ids(100)], [ids(0), ids(101)]],
  ] as const;

  it.each(cases.flatMap(([name, field, taken]) => taken.map((sent) => [name, sent, field] as const)))(
    '%s takes %j',
    (_, sent, field) => {
      expect(field.safeParse(sent).success).toBe(true);
    },
  );

  it.each(cases.flatMap(([name, field, , refused]) => refused.map((sent) => [name, sent, field] as const)))(
    '%s refuses %j',
    (_, sent, field) => {
      expect(field.safeParse(sent).success).toBe(false);
    },
  );
});

describe('docs/api/contracts/README.md, rule 4: an answer that waits for approval', () => {
  it('has a stateCode in every operation that lists APPROVAL_REQUIRED, and only there', () => {
    const waits = (o: Operation) => o.errors.includes('APPROVAL_REQUIRED');
    const saysSo = ({ response }: Operation) =>
      response instanceof z.ZodObject && response.shape.stateCode?.safeParse('APPROVAL_REQUIRED').success === true;

    expect(all.filter(waits).length).toBeGreaterThan(10);
    expect(all.filter((o) => waits(o) !== saysSo(o)).map((o) => o.id)).toEqual([]);
  });
});

it('docs/api/contracts/promotions.md: a promotion that waits for approval keeps the status it had', () => {
  const { status } = operations.activatePromotion.response.shape;

  expect(['DRAFT', 'PAUSED'].map((kept) => status.safeParse(kept).success)).toEqual([true, true]);
});

describe('a whole number in a query', () => {
  it.each(['1', '100'])('%s is a limit', (limit) => {
    expect(operations.listRefunds.query.parse({ limit })).toEqual({ limit: Number(limit) });
  });

  it.each(['0', '101', '99.9', '100.000000000000001', '0x64', ' 5', ''])('"%s" is no limit', (limit) => {
    expect(operations.listRefunds.query.safeParse({ limit }).success).toBe(false);
  });

  it.each(['100.000000000000001', '0x64', ''])('"%s" is no lowest or highest price', (price) => {
    const { error } = operations.searchVariants.query.safeParse({ priceMin: price, priceMax: price });
    expect(error?.issues.map(({ path }) => path[0])).toEqual(['priceMin', 'priceMax']);
  });
});

describe('docs/api/contracts/README.md: open and closed objects', () => {
  it('takes free-form content in no Stage 0 request field but these (T0-171)', () => {
    expect([...freeFieldsOf('query', 'input'), ...freeFieldsOf('body', 'input')].sort()).toEqual([
      'createCheckoutSession.deliveryWindow',
      'createSession.device',
      'setConfigValue.value',
      'setStaffRoles.scope',
    ]);
  });

  it('returns free-form content in no Stage 0 response field but these (T0-171)', () => {
    expect(freeFieldsOf('response', 'output').sort()).toEqual([
      'getProduct.ratingSummary',
      'getVariant.garmentMeasurements',
      'getVariantBySlug.garmentMeasurements',
      'listApprovals.payload',
      'listAuditLog.after',
      'listAuditLog.before',
      'listConfigValues.value',
      'setConfigValue.value',
    ]);
  });

  it('drops a field no response names', () => {
    const answer = {
      challengeId: '0193f5a5-0000-7a00-8b00-c0d0e0f01021',
      expiresAt: '2026-12-03T10:30:00Z',
      resendAfterSeconds: 60,
    };
    expect(operations.createOtpChallenge.response.parse({ ...answer, demoCode: '123456' })).toEqual(answer);
  });

  it('closes every response object that names its fields', () => {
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

it('only the health routes are internal', () => {
  const internal = all.filter((o) => String(o.auth.kind) === 'internal').map((o) => o.id);
  expect(internal.sort()).toEqual(['getHealthLive', 'getHealthReady']);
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
