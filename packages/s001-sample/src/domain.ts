// The sample module's business rules, framework-free (ADR-0004): price an order from the catalogue, check the price
// the customer saw, and keep each idempotency key's payload hash and result (API_GUIDELINES.md "Idempotency").
import { createHash } from 'node:crypto';
import type { CreateOrderRequest, Money, Order } from './contracts.js';

export interface Clock {
  now(): Date;
}

export interface OrderIds {
  orderId(): string;
}

export type OrderOutcome =
  | { kind: 'created'; order: Order }
  | { kind: 'replayed'; order: Order }
  | { kind: 'keyReused' }
  | { kind: 'offerNotFound'; lineIndex: number }
  | { kind: 'priceChanged' };

interface StoredKey {
  payloadHash: string;
  order: Order;
}

const etb = (amountMinor: number): Money => ({ amountMinor, currency: 'ETB' });

/**
 * Places orders. The idempotency store is in memory and holds the newest `capacity` keys: a spike simplification that
 * bounds memory during the benchmark (the 24-hour store is a database concern, T0-023).
 */
export class OrderDesk {
  readonly #keys = new Map<string, StoredKey>();
  #created = 0;

  constructor(
    private readonly catalogue: ReadonlyMap<string, Money>,
    private readonly clock: Clock,
    private readonly ids: OrderIds,
    private readonly capacity = 100_000,
  ) {}

  /** The number of orders created since start; the benchmark compares it with the requests sent. */
  get created(): number {
    return this.#created;
  }

  place(idempotencyKey: string, request: CreateOrderRequest): OrderOutcome {
    const payloadHash = createHash('sha256').update(JSON.stringify(request)).digest('hex');
    const stored = this.#keys.get(idempotencyKey);
    if (stored)
      return stored.payloadHash === payloadHash ? { kind: 'replayed', order: stored.order } : { kind: 'keyReused' };
    const priced = this.#price(request);
    if (priced.kind !== 'created') return priced;
    this.#remember(idempotencyKey, { payloadHash, order: priced.order });
    this.#created += 1;
    return priced;
  }

  #price(request: CreateOrderRequest): OrderOutcome {
    const lines: Order['lines'] = [];
    for (const [lineIndex, line] of request.lines.entries()) {
      const unitPrice = this.catalogue.get(line.offerId);
      if (!unitPrice) return { kind: 'offerNotFound', lineIndex };
      lines.push({ ...line, unitPrice, lineTotal: etb(unitPrice.amountMinor * line.quantity) });
    }
    const total = etb(lines.reduce((sum, line) => sum + line.lineTotal.amountMinor, 0));
    if (total.amountMinor !== request.expectedTotal.amountMinor) return { kind: 'priceChanged' };
    const order: Order = {
      orderId: this.ids.orderId(),
      lines,
      deliveryPin: request.deliveryPin,
      total,
      createdAt: this.clock.now().toISOString(),
    };
    return { kind: 'created', order };
  }

  #remember(key: string, entry: StoredKey): void {
    this.#keys.set(key, entry);
    if (this.#keys.size > this.capacity) {
      const oldest = this.#keys.keys().next();
      if (!oldest.done) this.#keys.delete(oldest.value);
    }
  }
}
