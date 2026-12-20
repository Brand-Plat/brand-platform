// The S-001 sample module's Zod v4 schemas, shared by both arms (spike only; packages/contracts is T0-022).
// Each named schema carries `.meta({ id })`, which puts it in Zod's global registry, so each arm's OpenAPI generator
// emits it as a named component schema.
import { z } from 'zod';

/** Money in integer santim (API_GUIDELINES.md "Money"); ETB is the only currency. */
export const Money = z
  .object({
    amountMinor: z.int().nonnegative(),
    currency: z.literal('ETB'),
  })
  .meta({ id: 'Money' });
export type Money = z.infer<typeof Money>;

/** A delivery pin inside Ethiopia's bounding box (API_GUIDELINES.md "Pins"). */
export const DeliveryPin = z
  .object({
    lat: z.number().min(3).max(15),
    lng: z.number().min(33).max(48),
  })
  .meta({ id: 'DeliveryPin' });
export type DeliveryPin = z.infer<typeof DeliveryPin>;

export const OrderLineRequest = z
  .object({
    offerId: z.uuidv7(),
    quantity: z.int().min(1).max(10),
  })
  .meta({ id: 'OrderLineRequest' });

/** The body of POST /api/orders. `expectedTotal` is the total the customer saw; a different price is a conflict. */
export const CreateOrderRequest = z
  .object({
    lines: z.array(OrderLineRequest).min(1).max(20),
    deliveryPin: DeliveryPin,
    expectedTotal: Money,
  })
  .meta({ id: 'CreateOrderRequest' });
export type CreateOrderRequest = z.infer<typeof CreateOrderRequest>;

export const OrderLine = z
  .object({
    offerId: z.uuidv7(),
    quantity: z.int().min(1).max(10),
    unitPrice: Money,
    lineTotal: Money,
  })
  .meta({ id: 'OrderLine' });
export type OrderLine = z.infer<typeof OrderLine>;

export const Order = z
  .object({
    orderId: z.uuidv7(),
    lines: z.array(OrderLine).min(1),
    deliveryPin: DeliveryPin,
    total: Money,
    createdAt: z.iso.datetime(),
  })
  .meta({ id: 'Order' });
export type Order = z.infer<typeof Order>;

/** RFC 9457 problem details with our `code` and `traceId` (API_GUIDELINES.md "Problem details shape"). */
export const Problem = z
  .object({
    type: z.string(),
    title: z.string(),
    status: z.int(),
    code: z.string(),
    detail: z.string().optional(),
    traceId: z.string(),
  })
  .meta({ id: 'Problem' });
export type Problem = z.infer<typeof Problem>;

export const FieldError = z
  .object({
    field: z.string(),
    code: z.string(),
    detail: z.string(),
  })
  .meta({ id: 'FieldError' });
export type FieldError = z.infer<typeof FieldError>;

export const ValidationProblem = Problem.extend({ errors: z.array(FieldError) }).meta({ id: 'ValidationProblem' });
export type ValidationProblem = z.infer<typeof ValidationProblem>;
