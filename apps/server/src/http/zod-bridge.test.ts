import { operations } from '@repo/contracts';
import { describe, expect, it } from 'vitest';
import { appWith } from '../../test/run-http.ts';
import { route } from '../module.ts';

const id = '0193f5a5-0000-7a00-8b00-c0d0e0f01021';
const amount = { amountMinor: 235_500, currency: 'ETB' as const };

describe('money', () => {
  const { app } = appWith(
    route(operations.setPrice, async () => ({ priceId: id, stateCode: null })),
    route(operations.createRefund, async () => ({ refundId: id, status: 'REQUESTED' as const, stateCode: null })),
    route(operations.listPrices, async () => ({
      items: [],
      unitCost: { ...amount, note: 'only we may see this' },
    })),
  );
  const url = `/api/product-colours/${id}/prices`;
  const setPrice = (price: object) => app.inject({ method: 'PUT', url, payload: { price } });
  const refund = (value: object) =>
    app.inject({ method: 'POST', url: '/api/refunds', payload: { orderId: id, reasonCode: 'DAMAGED', amount: value } });

  it('with an unknown field is refused in a request', async () => {
    const accepted = [await setPrice(amount), await refund(amount)];
    const refused = [await setPrice({ ...amount, note: 'x' }), await refund({ ...amount, note: 'x' })];

    expect(accepted.map((answer) => answer.statusCode)).toEqual([200, 201]);
    expect(refused.map((answer) => answer.statusCode)).toEqual([422, 422]);
    expect(refused.map((answer) => answer.json().errors[0].field)).toEqual(['price', 'amount']);
  });

  it('with an unknown field is sent without it in a response', async () => {
    const answer = await app.inject(url);

    expect(answer.json()).toEqual({ items: [], unitCost: amount });
  });
});

it('TM-025: limit 101 is refused and 100 accepted', async () => {
  const seen: unknown[] = [];
  const { app } = appWith(
    route(operations.listRefunds, async ({ query }) => {
      seen.push(query.limit);
      return { items: [], nextCursor: null };
    }),
  );
  const refused = await app.inject('/api/refunds?limit=101');
  const accepted = await app.inject('/api/refunds?limit=100');

  expect([refused.statusCode, refused.json().code]).toEqual([422, 'VALIDATION_FAILED']);
  expect(accepted.statusCode).toBe(200);
  expect(seen).toEqual([100]);
});

it('a path with a parameter and one with a verb after a colon reach their handlers', async () => {
  const { app } = appWith(
    route(operations.setPrice, async ({ params }) => ({ priceId: params.variantId ?? null, stateCode: null })),
    route(operations.resolveOffers, async () => ({ items: [] })),
  );
  const price = await app.inject({
    method: 'PUT',
    url: `/api/product-colours/${id}/prices`,
    payload: { price: amount },
  });
  const verb = await app.inject({ method: 'POST', url: '/api/offers:resolve', payload: { offerIds: [id] } });
  const wrongVerb = await app.inject({ method: 'POST', url: '/api/offersresolve', payload: {} });

  expect(price.json()).toMatchObject({ priceId: id });
  expect(wrongVerb.statusCode).toBe(404);
  expect([verb.statusCode, verb.json()]).toEqual([200, { items: [] }]);
});
