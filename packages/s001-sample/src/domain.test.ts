import { describe, expect, it } from 'vitest';
import type { CreateOrderRequest } from './contracts.js';
import { buildCatalogue, DATASET_SEED, uuidV7From } from './dataset.js';
import { OrderDesk } from './domain.js';

const fixedClock = { now: () => new Date('2026-12-20T10:00:00.000Z') };
const sequentialIds = () => {
  let next = 0;
  return {
    orderId: () => {
      next += 1;
      return uuidV7From(Date.UTC(2026, 11, 20), [next, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    },
  };
};
const pin = { lat: 9.03, lng: 38.74 };

function deskWith(prices: number[], capacity = 10) {
  const offerIds = prices.map((_, i) => uuidV7From(Date.UTC(2026, 11, 20), [i, 1, 2, 3, 4, 5, 6, 7, 8, 9]));
  const catalogue = new Map(offerIds.map((id, i) => [id, { amountMinor: prices[i] ?? 0, currency: 'ETB' as const }]));
  return { desk: new OrderDesk(catalogue, fixedClock, sequentialIds(), capacity), offerIds };
}

function request(lines: [string, number][], expected: number): CreateOrderRequest {
  return {
    lines: lines.map(([offerId, quantity]) => ({ offerId, quantity })),
    deliveryPin: pin,
    expectedTotal: { amountMinor: expected, currency: 'ETB' },
  };
}

describe('OrderDesk pricing', () => {
  it('S-001 AC-4 order total is the integer sum of line totals in santim', () => {
    const { desk, offerIds } = deskWith([12_345, 100]);
    const outcome = desk.place(
      'key-1',
      request(
        [
          [offerIds[0] ?? '', 3],
          [offerIds[1] ?? '', 2],
        ],
        37_235,
      ),
    );
    expect(outcome).toMatchObject({
      kind: 'created',
      order: {
        total: { amountMinor: 37_235, currency: 'ETB' },
        lines: [{ lineTotal: { amountMinor: 37_035 } }, { lineTotal: { amountMinor: 200 } }],
        createdAt: '2026-12-20T10:00:00.000Z',
      },
    });
    expect(desk.created).toBe(1);
  });

  it('S-001 AC-9 an expected total that differs from the catalogue price is a price change', () => {
    const { desk, offerIds } = deskWith([500]);
    expect(desk.place('key-1', request([[offerIds[0] ?? '', 1]], 499))).toEqual({ kind: 'priceChanged' });
    expect(desk.created).toBe(0);
  });

  it('S-001 AC-9 an unknown offer names the line it was on', () => {
    const { desk, offerIds } = deskWith([500]);
    const outcome = desk.place(
      'key-1',
      request(
        [
          [offerIds[0] ?? '', 1],
          ['019b3a00-0000-7000-8000-000000000000', 1],
        ],
        1000,
      ),
    );
    expect(outcome).toEqual({ kind: 'offerNotFound', lineIndex: 1 });
  });
});

describe('OrderDesk idempotency', () => {
  it('S-001 AC-9 the same key with the same payload replays the stored order', () => {
    const { desk, offerIds } = deskWith([500]);
    const first = desk.place('key-1', request([[offerIds[0] ?? '', 1]], 500));
    const second = desk.place('key-1', request([[offerIds[0] ?? '', 1]], 500));
    expect(first.kind).toBe('created');
    expect(second).toEqual({ ...first, kind: 'replayed' });
    expect(desk.created).toBe(1);
  });

  it('S-001 AC-9 the same key with a different payload is reported as reused', () => {
    const { desk, offerIds } = deskWith([500]);
    desk.place('key-1', request([[offerIds[0] ?? '', 1]], 500));
    expect(desk.place('key-1', request([[offerIds[0] ?? '', 2]], 1000))).toEqual({ kind: 'keyReused' });
  });

  it('S-001 AC-16 the idempotency store keeps only its capacity of the newest keys', () => {
    const { desk, offerIds } = deskWith([500], 2);
    const same = () => request([[offerIds[0] ?? '', 1]], 500);
    desk.place('k1', same());
    desk.place('k2', same());
    desk.place('k3', same());
    expect(desk.place('k1', same()).kind).toBe('created');
    expect(desk.place('k3', same()).kind).toBe('replayed');
  });
});

describe('dataset', () => {
  it('S-001 AC-16 the seeded catalogue is the same on every build', () => {
    const first = buildCatalogue(DATASET_SEED);
    expect(first).toHaveLength(500);
    expect(buildCatalogue(DATASET_SEED)).toEqual(first);
    expect(new Set(first.map((o) => o.offerId)).size).toBe(500);
    expect(first.every((o) => Number.isInteger(o.unitPrice.amountMinor) && o.unitPrice.amountMinor > 0)).toBe(true);
  });

  it('S-001 AC-16 a different seed gives a different catalogue', () => {
    expect(buildCatalogue(1)[0]).not.toEqual(buildCatalogue(2)[0]);
  });

  it('S-001 AC-4 offer ids are UUIDv7 strings', () => {
    const id = buildCatalogue(DATASET_SEED)[0]?.offerId ?? '';
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });
});
