// The S-001 sample module's facade, imported by both arms (spike branch only).
import { randomBytes } from 'node:crypto';
import type { Order } from './contracts.js';
import { buildCatalogue, DATASET_SEED, uuidV7From } from './dataset.js';
import { OrderDesk } from './domain.js';

export {
  CreateOrderRequest,
  DeliveryPin,
  FieldError,
  Money,
  Order,
  OrderLine,
  OrderLineRequest,
  Problem,
  ValidationProblem,
} from './contracts.js';
export { buildCatalogue, DATASET_SEED, type Offer, uuidV7From } from './dataset.js';
export { type Clock, OrderDesk, type OrderIds, type OrderOutcome } from './domain.js';
export {
  PROBLEM_CONTENT_TYPE,
  ProblemError,
  problemFor,
  problemFromIssues,
  problemFromOutcome,
  requireIdempotencyKey,
  type ZodLikeIssue,
} from './problem.js';
export { randomTraceId, traceIdFrom } from './trace-id.js';

/** The probe route's response in both arms (AC-11): a well-typed Order whose total is not whole santim, so only the
 * runtime schema can reject it. */
export const INVALID_ORDER: Order = {
  orderId: '019b3a00-0000-7000-8000-000000000001',
  lines: [
    {
      offerId: '019b3a00-0000-7000-8000-000000000002',
      quantity: 1,
      unitPrice: { amountMinor: 1, currency: 'ETB' },
      lineTotal: { amountMinor: 1, currency: 'ETB' },
    },
  ],
  deliveryPin: { lat: 9.03, lng: 38.74 },
  total: { amountMinor: 1.5, currency: 'ETB' },
  createdAt: '2026-12-20T00:00:00.000Z',
};

/** Fastify's built-in pino logger options both arms run with (founder decision Q2, 2026-12-20): level info, default
 * request logging, no body serializers. */
export const LOGGER_OPTIONS = { level: 'info' } as const;

/** The production wiring both arms use: the seeded catalogue, the wall clock and random UUIDv7 order ids. */
export function productionOrderDesk(): OrderDesk {
  const catalogue = new Map(buildCatalogue(DATASET_SEED).map((o) => [o.offerId, o.unitPrice]));
  return new OrderDesk(
    catalogue,
    { now: () => new Date() },
    { orderId: () => uuidV7From(Date.now(), [...randomBytes(10)]) },
  );
}
