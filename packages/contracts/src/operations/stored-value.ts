import { z } from 'zod';
import {
  id,
  limit,
  money,
  nonZeroRequestMoney,
  notNegativeRequestMoney,
  positiveRequestMoney,
  text,
  timestamp,
} from '../fields.ts';
import { operation } from '../operation.ts';

/** Add or replace a gift-card purchase line. Gift cards are bought only with money, never with other gift cards. */
export const setGiftCardLine = operation({
  id: 'setGiftCardLine',
  method: 'PUT',
  path: '/carts/current/gift-card-lines/{lineId}',
  stage: 'B',
  module: 'stored-value',
  auth: { kind: 'customer' },
  idempotencyKey: true,
  success: 200,
  body: z.strictObject({
    amount: positiveRequestMoney,
    recipientPhone: text,
    message: text.optional(),
    deliverAt: timestamp.optional(),
  }),
  response: z.object({
    lineId: id,
    amount: money,
  }),
  errors: ['VALIDATION_FAILED', 'VALIDATION_INVALID_PHONE_ET'],
});

/** Remove a gift-card line. */
export const removeGiftCardLine = operation({
  id: 'removeGiftCardLine',
  method: 'DELETE',
  path: '/carts/current/gift-card-lines/{lineId}',
  stage: 'B',
  module: 'stored-value',
  auth: { kind: 'customer' },
  idempotencyKey: false,
  success: 204,
  errors: ['RESOURCE_NOT_FOUND'],
});

/** Cards the caller owns or redeemed, with balances. Codes are masked. */
export const listMyGiftCards = operation({
  id: 'listMyGiftCards',
  method: 'GET',
  path: '/me/gift-cards',
  stage: 'B',
  module: 'stored-value',
  auth: { kind: 'customer' },
  idempotencyKey: false,
  success: 200,
  response: z.object({
    items: z.array(
      z.object({
        giftCardId: id,
        maskedCode: z.string(),
        balance: money,
        initial: money,
        status: z.string(),
        expiresAt: timestamp,
      }),
    ),
  }),
  errors: [],
});

/** Add a card to the caller's wallet by code. Attempts are rate-limited; wrong codes never reveal whether a code exists. */
export const redeemGiftCard = operation({
  id: 'redeemGiftCard',
  method: 'POST',
  path: '/gift-card-redemptions',
  stage: 'B',
  module: 'stored-value',
  auth: { kind: 'customer' },
  idempotencyKey: true,
  success: 200,
  body: z.strictObject({
    code: text,
  }),
  response: z.object({
    giftCardId: id,
    balance: money,
  }),
  errors: ['STORED_VALUE_CODE_INVALID', 'RATE_LIMIT_EXCEEDED'],
});

/** Apply a wallet card to the cart as tender, up to the balance. */
export const applyGiftCardPayment = operation({
  id: 'applyGiftCardPayment',
  method: 'PUT',
  path: '/carts/current/gift-card-payment',
  stage: 'B',
  module: 'stored-value',
  auth: { kind: 'customer' },
  idempotencyKey: true,
  success: 200,
  body: z.strictObject({
    giftCardId: id,
    amount: notNegativeRequestMoney.optional(),
  }),
  response: z.object({
    applied: money,
    remainingDue: money,
  }),
  errors: ['STORED_VALUE_INSUFFICIENT', 'RESOURCE_NOT_FOUND'],
});

/** Staff lookup by masked code or giftCardId. Full code is never shown. */
export const searchGiftCards = operation({
  id: 'searchGiftCards',
  method: 'GET',
  path: '/gift-cards',
  stage: 'B',
  module: 'stored-value',
  auth: { kind: 'staff', permission: 'storedvalue.view' },
  idempotencyKey: false,
  success: 200,
  query: z.strictObject({
    giftCardId: id.optional(),
    maskedCode: z.string().optional(),
    cursor: z.string().optional(),
    limit: limit.optional(),
  }),
  response: z.object({
    items: z.array(
      z.object({
        giftCardId: id,
        maskedCode: z.string(),
        status: z.string(),
        balance: money,
        initial: money,
        buyerName: z.string().nullable(),
        createdAt: timestamp,
        expiresAt: timestamp,
      }),
    ),
    nextCursor: z.string().nullable(),
  }),
  errors: [],
});

/** Append-only ledger of issues, redemptions, voids and adjustments. */
export const getGiftCardLedger = operation({
  id: 'getGiftCardLedger',
  method: 'GET',
  path: '/gift-cards/{giftCardId}/ledger',
  stage: 'B',
  module: 'stored-value',
  auth: { kind: 'staff', permission: 'storedvalue.view' },
  idempotencyKey: false,
  success: 200,
  response: z.object({
    items: z.array(
      z.object({
        entryId: id,
        kind: z.string(),
        amount: money,
        balanceAfter: money,
        createdAt: timestamp,
        actor: z.string(),
        note: z.string().nullable(),
      }),
    ),
  }),
  errors: ['RESOURCE_NOT_FOUND'],
});

/** Void a card. Requires a second approver and a reason. */
export const voidGiftCard = operation({
  id: 'voidGiftCard',
  method: 'POST',
  path: '/gift-cards/{giftCardId}/voids',
  stage: 'B',
  module: 'stored-value',
  auth: { kind: 'staff', permission: 'storedvalue.void' },
  idempotencyKey: true,
  success: 202,
  body: z.strictObject({
    reason: text,
  }),
  response: z.object({
    stateCode: z.enum(['APPROVAL_REQUIRED']),
  }),
  errors: ['APPROVAL_REQUIRED', 'STATE_INVALID_TRANSITION'],
});

/** Manual balance adjustment. Requires a second approver. */
export const adjustGiftCard = operation({
  id: 'adjustGiftCard',
  method: 'POST',
  path: '/gift-cards/{giftCardId}/adjustments',
  stage: 'B',
  module: 'stored-value',
  auth: { kind: 'staff', permission: 'storedvalue.adjust' },
  idempotencyKey: true,
  success: 202,
  body: z.strictObject({
    amount: nonZeroRequestMoney,
    reason: text,
  }),
  response: z.object({
    stateCode: z.enum(['APPROVAL_REQUIRED']),
  }),
  errors: ['APPROVAL_REQUIRED', 'VALIDATION_FAILED'],
});
