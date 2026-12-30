import { z } from 'zod';
import { id, limit, money, notNegativeRequestMoney, positiveRequestMoney, record, text, timestamp } from '../fields.ts';
import { operation } from '../operation.ts';
import * as shapes from '../shapes.ts';

/** A percentage off in basis points, up to all of the price (docs/architecture/DATA_SCHEMA_STAGE_A.md). */
const discountBps = z.int().min(1).max(10_000);

/** List promotions with their state. */
export const listPromotions = operation({
  id: 'listPromotions',
  method: 'GET',
  path: '/promotions',
  stage: 'A',
  module: 'promotions',
  auth: { kind: 'staff', permission: 'promotions.manage' },
  idempotencyKey: false,
  success: 200,
  query: z.strictObject({
    status: z.enum(['DRAFT', 'SCHEDULED', 'ACTIVE', 'PAUSED', 'ENDED']).optional(),
    type: z.enum(['PERCENTAGE', 'FIXED_AMOUNT', 'FREE_DELIVERY']).optional(),
    cursor: z.string().optional(),
    limit: limit.optional(),
  }),
  response: z.object({
    items: z.array(
      z.object({
        promotionId: id,
        name: z.string(),
        type: z.string(),
        percentBps: z.int().nullable(),
        amount: money.nullable(),
        status: z.string(),
        automatic: z.boolean(),
        scopeKind: z.string(),
        startsAt: timestamp,
        endsAt: timestamp.nullable(),
        codeCount: z.int(),
        usedCount: z.int(),
      }),
    ),
    nextCursor: z.string().nullable(),
  }),
  errors: ['VALIDATION_FAILED'],
});

/** Create a promotion in state DRAFT. */
export const createPromotion = operation({
  id: 'createPromotion',
  method: 'POST',
  path: '/promotions',
  stage: 'A',
  module: 'promotions',
  auth: { kind: 'staff', permission: 'promotions.manage' },
  idempotencyKey: true,
  success: 201,
  body: z.strictObject({
    name: text,
    type: z.enum(['PERCENTAGE', 'FIXED_AMOUNT', 'FREE_DELIVERY']),
    percentBps: discountBps.optional(),
    amount: positiveRequestMoney.optional(),
    scope: z.strictObject({ kind: z.enum(['ALL', 'CATEGORY', 'BRAND', 'COLOUR']), ids: z.array(id) }),
    startsAt: timestamp,
    endsAt: timestamp.optional(),
    minBasket: notNegativeRequestMoney.optional(),
    excludesSaleItems: z.boolean().optional(),
    automatic: z.boolean(),
  }),
  response: z.object({
    promotionId: id,
    status: z.enum(['DRAFT']),
  }),
  errors: ['VALIDATION_FAILED'],
});

/** One promotion with its scope, state and approval history. */
export const getPromotion = operation({
  id: 'getPromotion',
  method: 'GET',
  path: '/promotions/{promotionId}',
  stage: 'A',
  module: 'promotions',
  auth: { kind: 'staff', permission: 'promotions.manage' },
  idempotencyKey: false,
  success: 200,
  response: z.object({
    promotionId: id,
    name: z.string(),
    type: z.enum(['PERCENTAGE', 'FIXED_AMOUNT', 'FREE_DELIVERY']),
    status: z.enum(['DRAFT', 'SCHEDULED', 'ACTIVE', 'PAUSED', 'ENDED']),
    scope: z.object({ kind: z.string(), ids: z.array(id), names: z.array(z.string()) }),
    startsAt: timestamp,
    endsAt: timestamp.nullable(),
    marginCheck: z.object({ belowFloor: z.int(), checked: z.int(), floorBps: z.int() }).nullable(),
    approvalId: id.nullable(),
    percentBps: z.int().nullable(),
    amount: money.nullable(),
    minBasket: money.nullable(),
    excludesSaleItems: z.boolean(),
    automatic: z.boolean(),
    limits: z.object({ segmentId: id.nullable(), budget: money.nullable() }).nullable(),
  }),
  errors: ['RESOURCE_NOT_FOUND'],
});

/** Change a DRAFT or PAUSED promotion. An ACTIVE promotion can only change `endsAt`. */
export const updatePromotion = operation({
  id: 'updatePromotion',
  method: 'PATCH',
  path: '/promotions/{promotionId}',
  stage: 'A',
  module: 'promotions',
  auth: { kind: 'staff', permission: 'promotions.manage' },
  idempotencyKey: true,
  success: 200,
  body: z.strictObject({
    name: text.optional(),
    percentBps: discountBps.optional(),
    amount: positiveRequestMoney.optional(),
    scope: z.strictObject({ kind: z.enum(['ALL', 'CATEGORY', 'BRAND', 'COLOUR']), ids: z.array(id) }).optional(),
    startsAt: timestamp.optional(),
    endsAt: timestamp.optional(),
    minBasket: notNegativeRequestMoney.optional(),
  }),
  response: z.object({
    promotionId: id,
    status: z.enum(['DRAFT', 'SCHEDULED', 'ACTIVE', 'PAUSED', 'ENDED']),
  }),
  errors: ['VALIDATION_FAILED', 'STATE_INVALID_TRANSITION', 'RESOURCE_NOT_FOUND'],
});

/** Schedule or start a promotion. The margin guard compares discounted prices with landed cost; a promotion that would push any line below `MARGIN_FLOOR_BPS` returns a pending approval instead. */
export const activatePromotion = operation({
  id: 'activatePromotion',
  method: 'POST',
  path: '/promotions/{promotionId}/activation',
  stage: 'A',
  module: 'promotions',
  auth: { kind: 'staff', permission: 'promotions.manage' },
  idempotencyKey: true,
  success: 200,
  response: z.object({
    promotionId: id,
    status: z.enum(['DRAFT', 'SCHEDULED', 'ACTIVE', 'PAUSED']),
    approvalId: id.nullable(),
    stateCode: z.enum(['APPROVAL_REQUIRED']).nullable(),
  }),
  errors: ['APPROVAL_REQUIRED', 'STATE_INVALID_TRANSITION', 'RESOURCE_NOT_FOUND'],
});

/** Pause or end a promotion immediately. Carts that hold it are revalidated at their next change. */
export const deactivatePromotion = operation({
  id: 'deactivatePromotion',
  method: 'POST',
  path: '/promotions/{promotionId}/deactivation',
  stage: 'A',
  module: 'promotions',
  auth: { kind: 'staff', permission: 'promotions.manage' },
  idempotencyKey: true,
  success: 200,
  body: z.strictObject({
    mode: z.enum(['PAUSE', 'END']),
  }),
  response: z.object({
    promotionId: id,
    status: z.enum(['PAUSED', 'ENDED']),
  }),
  errors: ['STATE_INVALID_TRANSITION', 'RESOURCE_NOT_FOUND'],
});

/** Codes of a promotion with usage counters. */
export const listPromotionCodes = operation({
  id: 'listPromotionCodes',
  method: 'GET',
  path: '/promotions/{promotionId}/codes',
  stage: 'A',
  module: 'promotions',
  auth: { kind: 'staff', permission: 'promotions.manage' },
  idempotencyKey: false,
  success: 200,
  query: z.strictObject({
    cursor: z.string().optional(),
    limit: limit.optional(),
  }),
  response: z.object({
    items: z.array(
      z.object({
        codeId: id,
        code: z.string(),
        status: z.string(),
        maxUses: z.int().nullable(),
        maxUsesPerCustomer: z.int().nullable(),
        used: z.int(),
        reserved: z.int(),
        expiresAt: timestamp.nullable(),
      }),
    ),
    nextCursor: z.string().nullable(),
  }),
  errors: ['RESOURCE_NOT_FOUND'],
});

/** Create one named code or generate a batch. Codes are case-insensitive and unique across the system. */
export const createPromotionCodes = operation({
  id: 'createPromotionCodes',
  method: 'POST',
  path: '/promotions/{promotionId}/codes',
  stage: 'A',
  module: 'promotions',
  auth: { kind: 'staff', permission: 'promotions.manage' },
  idempotencyKey: true,
  success: 201,
  body: z.strictObject({
    code: text.optional(),
    count: z.int().min(1).max(1000).optional(),
    maxUses: z.int().min(1).optional(),
    maxUsesPerCustomer: z.int().min(1).optional(),
    expiresAt: timestamp.optional(),
  }),
  response: z.object({
    items: z.array(z.object({ codeId: id, code: z.string() })),
  }),
  errors: ['VALIDATION_FAILED', 'RESOURCE_NOT_FOUND'],
});

/** Disable a code or change its limits and expiry. */
export const updatePromotionCode = operation({
  id: 'updatePromotionCode',
  method: 'PATCH',
  path: '/promotion-codes/{codeId}',
  stage: 'A',
  module: 'promotions',
  auth: { kind: 'staff', permission: 'promotions.manage' },
  idempotencyKey: true,
  success: 200,
  body: z.strictObject({
    status: z.enum(['ACTIVE', 'DISABLED']).optional(),
    maxUses: z.int().min(1).optional(),
    maxUsesPerCustomer: z.int().min(1).optional(),
    expiresAt: timestamp.optional(),
  }),
  response: z.object({
    codeId: id,
    status: z.enum(['ACTIVE', 'DISABLED']),
  }),
  errors: ['VALIDATION_FAILED', 'RESOURCE_NOT_FOUND'],
});

/** Confirmed and reserved usage and total discount given, aggregated; no customer data. */
export const getPromotionUsage = operation({
  id: 'getPromotionUsage',
  method: 'GET',
  path: '/promotions/{promotionId}/usage',
  stage: 'A',
  module: 'promotions',
  auth: { kind: 'staff', permission: 'promotions.manage' },
  idempotencyKey: false,
  success: 200,
  response: z.object({
    confirmed: z.int(),
    reserved: z.int(),
    discountTotal: money,
    orders: z.int(),
  }),
  errors: ['RESOURCE_NOT_FOUND'],
});

/** Dry run: evaluate a hypothetical cart against all live promotions and an optional code. Pure; stores nothing and reserves nothing. */
export const evaluatePromotions = operation({
  id: 'evaluatePromotions',
  method: 'POST',
  path: '/promotion-evaluations',
  stage: 'A',
  module: 'promotions',
  auth: { kind: 'staff', permission: 'promotions.manage' },
  idempotencyKey: false,
  success: 200,
  body: z.strictObject({
    lines: z.array(z.strictObject({ offerId: id, quantity: z.int() })),
    code: text.optional(),
    at: timestamp.optional(),
  }),
  response: z.object({
    lines: z.array(
      z.object({
        offerId: id,
        title: z.string(),
        quantity: z.int(),
        gross: money,
        discount: money,
        net: money,
        vat: money,
      }),
    ),
    deliveryDiscount: money,
    explanation: z.array(z.string()),
    marginFlags: z.array(z.string()),
  }),
  errors: ['VALIDATION_FAILED', 'CATALOGUE_OFFER_NOT_FOUND'],
});

/** Apply a code to the current cart. The cart is re-priced and the full cart is returned. */
export const applyPromoCode = operation({
  id: 'applyPromoCode',
  method: 'PUT',
  path: '/carts/current/promo-code',
  stage: 'A',
  module: 'promotions',
  auth: { kind: 'cart' },
  idempotencyKey: true,
  success: 200,
  body: z.strictObject({
    code: text,
  }),
  response: z.object({
    cart: shapes.cart,
  }),
  errors: ['PROMO_CODE_INVALID', 'PROMO_CODE_LIMIT_REACHED', 'CART_PROMO_EXPIRED'],
});

/** Remove the code from the current cart and return the re-priced cart. */
export const removePromoCode = operation({
  id: 'removePromoCode',
  method: 'DELETE',
  path: '/carts/current/promo-code',
  stage: 'A',
  module: 'promotions',
  auth: { kind: 'cart' },
  idempotencyKey: false,
  success: 200,
  response: z.object({
    cart: shapes.cart,
  }),
  errors: ['CART_EMPTY'],
});

/** Customer segments used by promotions. Criteria are limited to non-personal facts the platform already holds. */
export const listPromotionSegments = operation({
  id: 'listPromotionSegments',
  method: 'GET',
  path: '/promotion-segments',
  stage: 'B',
  module: 'promotions',
  auth: { kind: 'staff', permission: 'promotions.manage' },
  idempotencyKey: false,
  success: 200,
  query: z.strictObject({
    cursor: z.string().optional(),
    limit: limit.optional(),
  }),
  response: z.object({
    items: z.array(z.object({ segmentId: id, name: z.string(), criteria: record, size: z.int() })),
    nextCursor: z.string().nullable(),
  }),
  errors: ['VALIDATION_FAILED'],
});

/** Create a segment from a closed list of criteria. */
export const createPromotionSegment = operation({
  id: 'createPromotionSegment',
  method: 'POST',
  path: '/promotion-segments',
  stage: 'B',
  module: 'promotions',
  auth: { kind: 'staff', permission: 'promotions.manage' },
  idempotencyKey: true,
  success: 201,
  body: z.strictObject({
    name: text,
    criteria: record,
  }),
  response: z.object({
    segmentId: id,
  }),
  errors: ['VALIDATION_FAILED'],
});

/** Set segment, budget, tiered discounts, bundle rule and compare-at display rule for a promotion. */
export const setPromotionLimits = operation({
  id: 'setPromotionLimits',
  method: 'PUT',
  path: '/promotions/{promotionId}/limits',
  stage: 'B',
  module: 'promotions',
  auth: { kind: 'staff', permission: 'promotions.manage' },
  idempotencyKey: true,
  success: 200,
  body: z.strictObject({
    segmentId: id.optional(),
    budget: positiveRequestMoney.optional(),
    tiers: z.array(z.strictObject({ minQuantity: z.int().min(1), percentBps: discountBps })).optional(),
    bundle: record.optional(),
    compareAtMinDays: z.int().optional(),
  }),
  response: z.object({
    promotionId: id,
  }),
  errors: ['VALIDATION_FAILED', 'STATE_INVALID_TRANSITION', 'RESOURCE_NOT_FOUND'],
});
