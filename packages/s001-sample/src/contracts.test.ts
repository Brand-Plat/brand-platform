import { describe, expect, it } from 'vitest';
import { CreateOrderRequest, DeliveryPin, Money, Order } from './contracts.js';

const valid = {
  lines: [{ offerId: '019b3a00-0000-7000-8000-000000000001', quantity: 2 }],
  deliveryPin: { lat: 9.03, lng: 38.74 },
  expectedTotal: { amountMinor: 450_000, currency: 'ETB' },
};

describe('contracts', () => {
  it('S-001 AC-4 a valid order request parses', () => {
    expect(CreateOrderRequest.parse(valid)).toEqual(valid);
  });

  it("S-001 AC-4 pin outside Ethiopia's box is rejected", () => {
    expect(DeliveryPin.safeParse({ lat: 2.9, lng: 38 }).success).toBe(false);
    expect(DeliveryPin.safeParse({ lat: 9, lng: 48.1 }).success).toBe(false);
    expect(DeliveryPin.safeParse({ lat: 15.1, lng: 38 }).success).toBe(false);
    expect(DeliveryPin.safeParse({ lat: 9, lng: 32.9 }).success).toBe(false);
    expect(DeliveryPin.safeParse({ lat: 15, lng: 33 }).success).toBe(true);
    expect(DeliveryPin.safeParse({ lat: 3, lng: 48 }).success).toBe(true);
  });

  it('S-001 AC-4 money is an integer amount of santim in ETB', () => {
    expect(Money.safeParse({ amountMinor: 1.5, currency: 'ETB' }).success).toBe(false);
    expect(Money.safeParse({ amountMinor: 100, currency: 'USD' }).success).toBe(false);
    expect(Money.safeParse({ amountMinor: -1, currency: 'ETB' }).success).toBe(false);
  });

  it('S-001 AC-9 an order with no lines is rejected', () => {
    expect(CreateOrderRequest.safeParse({ ...valid, lines: [] }).success).toBe(false);
  });

  it('S-001 AC-10 an order with a fractional total is not a valid response', () => {
    const order = {
      orderId: '019b3a00-0000-7000-8000-000000000002',
      lines: [
        {
          offerId: valid.lines[0]?.offerId,
          quantity: 1,
          unitPrice: { amountMinor: 1, currency: 'ETB' },
          lineTotal: { amountMinor: 1, currency: 'ETB' },
        },
      ],
      deliveryPin: valid.deliveryPin,
      total: { amountMinor: 1.5, currency: 'ETB' },
      createdAt: '2026-12-20T10:00:00.000Z',
    };
    expect(Order.safeParse(order).success).toBe(false);
    expect(Order.safeParse({ ...order, total: { amountMinor: 1, currency: 'ETB' } }).success).toBe(true);
  });
});
