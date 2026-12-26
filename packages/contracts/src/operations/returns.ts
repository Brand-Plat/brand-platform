import { z } from 'zod';
import { id, limit, money, picture, text, timestamp } from '../fields.ts';
import { operation } from '../operation.ts';

/** Staff queue of return cases. */
export const listReturnCases = operation({
  id: 'listReturnCases',
  method: 'GET',
  path: '/returns',
  stage: 'A',
  module: 'returns',
  auth: { kind: 'staff', permission: 'returns.manage' },
  idempotencyKey: false,
  success: 200,
  query: z.strictObject({
    status: z.enum(['REQUESTED', 'APPROVED', 'RECEIVED', 'INSPECTED', 'REFUNDED', 'REJECTED']).optional(),
    cursor: z.string().optional(),
    limit: limit.optional(),
  }),
  response: z.looseObject({
    items: z.array(
      z.looseObject({
        returnId: id,
        returnNo: z.string(),
        orderId: id,
        orderNo: z.string(),
        customerName: z.string(),
        customerPicture: picture,
        status: z.string(),
        reasonCode: z.string(),
        itemCount: z.int(),
        refundAmount: money,
        openedAt: timestamp,
        dueAt: timestamp,
        flagged: z.boolean(),
      }),
    ),
    nextCursor: z.string().nullable(),
  }),
  errors: ['VALIDATION_FAILED'],
});

/** Case with lines, reasons, evidence assets and history. */
export const getReturnCase = operation({
  id: 'getReturnCase',
  method: 'GET',
  path: '/returns/{returnId}',
  stage: 'A',
  module: 'returns',
  auth: { kind: 'staff', permission: 'returns.manage' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    returnId: id,
    status: z.string(),
    lines: z.array(
      z.looseObject({
        lineId: id,
        orderLineId: id,
        title: z.string(),
        brand: z.string(),
        sizeLabel: z.string(),
        image: z.string().nullable(),
        quantity: z.int(),
        reasonCode: z.string(),
        received: z.boolean().nullable(),
        grade: z.string().nullable(),
        disposition: z.string().nullable(),
        note: z.string().nullable(),
        photos: z.array(z.string()),
        refundAmount: money,
      }),
    ),
    history: z.array(
      z.looseObject({ status: z.string(), occurredAt: timestamp, actorName: z.string(), note: z.string().nullable() }),
    ),
    returnNo: z.string(),
    orderId: id,
    orderNo: z.string(),
    customer: z.looseObject({ customerId: id, name: z.string(), picture, phoneMasked: z.string() }),
    customerNote: z.string().nullable(),
    openedAt: timestamp,
    dueAt: timestamp,
    windowEndsAt: timestamp,
    countedQuantity: z.int().nullable(),
    refund: z.looseObject({ refundId: id, amount: money, status: z.string() }).nullable(),
    flagged: z.boolean(),
  }),
  errors: ['RESOURCE_NOT_FOUND'],
});

/** Approve or reject. Rejection needs a reason; statutory rights are never removed (RET-001). */
export const decideReturnCase = operation({
  id: 'decideReturnCase',
  method: 'POST',
  path: '/returns/{returnId}/decisions',
  stage: 'A',
  module: 'returns',
  auth: { kind: 'staff', permission: 'returns.manage' },
  idempotencyKey: true,
  success: 200,
  body: z.strictObject({
    decision: z.enum(['APPROVE', 'REJECT']),
    reason: text.optional(),
  }),
  response: z.looseObject({
    returnId: id,
    status: z.string(),
  }),
  errors: ['STATE_INVALID_TRANSITION', 'VALIDATION_FAILED', 'RESOURCE_NOT_FOUND'],
});

/** Record the grade per line (A as new, B minor imperfection, C needs cleaning, D damaged; BR-RET-006); the grade drives restock or write-off (INV-010). A line the customer did not send back is recorded with `received` false and no grade. Receipt scanning uses `POST /returns/{id}/receipts` (warehouse API); refunds use `POST /refunds`. */
export const inspectReturn = operation({
  id: 'inspectReturn',
  method: 'POST',
  path: '/returns/{returnId}/inspections',
  stage: 'A',
  module: 'returns',
  auth: { kind: 'staff', permission: 'returns.inspect' },
  idempotencyKey: true,
  success: 200,
  body: z.strictObject({
    lines: z.array(
      z.strictObject({
        lineId: id,
        received: z.boolean(),
        grade: z.enum(['A', 'B', 'C', 'D']).optional(),
        note: text.optional(),
        photoIds: z.array(id).max(6).optional(),
      }),
    ),
  }),
  response: z.looseObject({
    returnId: id,
    status: z.enum(['INSPECTED']),
  }),
  errors: ['STATE_INVALID_TRANSITION'],
});
