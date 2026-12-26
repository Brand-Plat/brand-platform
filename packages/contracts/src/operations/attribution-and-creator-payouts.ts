import { z } from 'zod';
import { id, limit, money, picture, text, timestamp } from '../fields.ts';
import { operation } from '../operation.ts';

/** Orders and net revenue by creator, look, code and period. Aggregated; no customer data. */
export const getAttributionReport = operation({
  id: 'getAttributionReport',
  method: 'GET',
  path: '/attribution-reports',
  stage: 'A',
  module: 'attribution',
  auth: { kind: 'staff', permission: 'attribution.view' },
  idempotencyKey: false,
  success: 200,
  query: z.strictObject({
    from: timestamp,
    to: timestamp,
    groupBy: z.enum(['CREATOR', 'LOOK', 'CODE', 'DAY']),
    cursor: z.string().optional(),
    limit: limit.optional(),
  }),
  response: z.looseObject({
    items: z.array(
      z.looseObject({
        key: z.string(),
        label: z.string(),
        touches: z.int(),
        orders: z.int(),
        netRevenue: money.nullable(),
        returnsRate: z.int().nullable(),
        commissionAccrued: money.nullable(),
        suppressed: z.boolean(),
      }),
    ),
    nextCursor: z.string().nullable(),
  }),
  errors: ['VALIDATION_FAILED'],
});

/** Codes assigned to creators. */
export const listCreatorCodes = operation({
  id: 'listCreatorCodes',
  method: 'GET',
  path: '/creator-codes',
  stage: 'A',
  module: 'attribution',
  auth: { kind: 'staff', permission: 'creators.manage' },
  idempotencyKey: false,
  success: 200,
  query: z.strictObject({
    creatorId: id.optional(),
    status: z.enum(['ACTIVE', 'SUSPENDED', 'EXPIRED']).optional(),
    cursor: z.string().optional(),
    limit: limit.optional(),
  }),
  response: z.looseObject({
    items: z.array(
      z.looseObject({
        codeId: id,
        code: z.string(),
        creatorId: id,
        creatorName: z.string(),
        creatorPicture: picture,
        status: z.string(),
        expiresAt: timestamp.nullable(),
        uses: z.int(),
      }),
    ),
    nextCursor: z.string().nullable(),
  }),
  errors: [],
});

/** Create a creator code. Codes are unique, case-insensitive and never reused. */
export const createCreatorCode = operation({
  id: 'createCreatorCode',
  method: 'POST',
  path: '/creator-codes',
  stage: 'A',
  module: 'attribution',
  auth: { kind: 'staff', permission: 'creators.manage' },
  idempotencyKey: true,
  success: 201,
  body: z.strictObject({
    creatorId: id,
    code: text,
    expiresAt: timestamp.optional(),
  }),
  response: z.looseObject({
    codeId: id,
  }),
  errors: ['VALIDATION_FAILED', 'CONFLICT_DUPLICATE'],
});

/** Suspend, reinstate or set expiry. Orders already attributed are unchanged. */
export const updateCreatorCode = operation({
  id: 'updateCreatorCode',
  method: 'PATCH',
  path: '/creator-codes/{codeId}',
  stage: 'A',
  module: 'attribution',
  auth: { kind: 'staff', permission: 'creators.manage' },
  idempotencyKey: true,
  success: 200,
  body: z.strictObject({
    status: z.enum(['ACTIVE', 'SUSPENDED']).optional(),
    expiresAt: timestamp.optional(),
  }),
  response: z.looseObject({
    codeId: id,
    status: z.string(),
  }),
  errors: ['RESOURCE_NOT_FOUND', 'STATE_INVALID_TRANSITION'],
});

/** Contracts with commission rates and effective dates. */
export const listCreatorContracts = operation({
  id: 'listCreatorContracts',
  method: 'GET',
  path: '/creator-contracts',
  stage: 'A',
  module: 'creators',
  auth: { kind: 'staff', permission: 'creators.manage' },
  idempotencyKey: false,
  success: 200,
  query: z.strictObject({
    creatorId: id.optional(),
    status: z.enum(['DRAFT', 'ACTIVE', 'ENDED']).optional(),
    cursor: z.string().optional(),
    limit: limit.optional(),
  }),
  response: z.looseObject({
    items: z.array(
      z.looseObject({
        contractId: id,
        creatorId: id,
        creatorName: z.string(),
        status: z.string(),
        rateBps: z.int(),
        cookieWindowDays: z.int(),
        effectiveFrom: timestamp,
        effectiveTo: timestamp.nullable(),
      }),
    ),
    nextCursor: z.string().nullable(),
  }),
  errors: [],
});

/** Draft a contract. Terms are versioned; an active version is never edited. */
export const createCreatorContract = operation({
  id: 'createCreatorContract',
  method: 'POST',
  path: '/creator-contracts',
  stage: 'A',
  module: 'creators',
  auth: { kind: 'staff', permission: 'creators.manage' },
  idempotencyKey: true,
  success: 201,
  body: z.strictObject({
    creatorId: id,
    rateBps: z.int(),
    cookieWindowDays: z.int(),
    effectiveFrom: timestamp,
    documentAssetId: id.optional(),
  }),
  response: z.looseObject({
    contractId: id,
    status: z.enum(['DRAFT']),
  }),
  errors: ['VALIDATION_FAILED'],
});

/** Activate. Needs a second approver. */
export const activateCreatorContract = operation({
  id: 'activateCreatorContract',
  method: 'POST',
  path: '/creator-contracts/{contractId}/activation',
  stage: 'A',
  module: 'creators',
  auth: { kind: 'staff', permission: 'creators.manage' },
  idempotencyKey: true,
  success: 202,
  response: z.looseObject({
    contractId: id,
    stateCode: z.enum(['APPROVAL_REQUIRED']),
  }),
  errors: ['APPROVAL_REQUIRED', 'APPROVAL_SELF_NOT_ALLOWED', 'STATE_INVALID_TRANSITION', 'RESOURCE_NOT_FOUND'],
});

/** Identity and tax verification state per creator. */
export const listCreatorVerifications = operation({
  id: 'listCreatorVerifications',
  method: 'GET',
  path: '/creator-verifications',
  stage: 'B',
  module: 'creators',
  auth: { kind: 'staff', permission: 'creators.manage' },
  idempotencyKey: false,
  success: 200,
  query: z.strictObject({
    status: z.enum(['PENDING', 'VERIFIED', 'REJECTED']).optional(),
    cursor: z.string().optional(),
    limit: limit.optional(),
  }),
  response: z.looseObject({
    items: z.array(
      z.looseObject({
        verificationId: id,
        creatorId: id,
        creatorName: z.string(),
        status: z.string(),
        submittedAt: timestamp,
        decidedAt: timestamp.nullable(),
        note: z.string().nullable(),
      }),
    ),
    nextCursor: z.string().nullable(),
  }),
  errors: [],
});

/** Approve or reject. Payout is blocked until VERIFIED. */
export const decideCreatorVerification = operation({
  id: 'decideCreatorVerification',
  method: 'POST',
  path: '/creator-verifications/{verificationId}/decisions',
  stage: 'B',
  module: 'creators',
  auth: { kind: 'staff', permission: 'creators.manage' },
  idempotencyKey: true,
  success: 200,
  body: z.strictObject({
    decision: z.enum(['APPROVE', 'REJECT']),
    note: text.optional(),
  }),
  response: z.looseObject({
    verificationId: id,
    status: z.enum(['VERIFIED', 'REJECTED']),
  }),
  errors: ['STATE_INVALID_TRANSITION', 'RESOURCE_NOT_FOUND'],
});

/** Ledger entries: accrual, reversal on return, adjustment. */
export const listCommissionEntries = operation({
  id: 'listCommissionEntries',
  method: 'GET',
  path: '/commission-entries',
  stage: 'B',
  module: 'attribution',
  auth: { kind: 'staff', permission: 'finance.view' },
  idempotencyKey: false,
  success: 200,
  query: z.strictObject({
    creatorId: id.optional(),
    period: z.string().optional(),
    cursor: z.string().optional(),
    limit: limit.optional(),
  }),
  response: z.looseObject({
    items: z.array(
      z.looseObject({
        entryId: id,
        creatorId: id,
        creatorName: z.string(),
        orderId: id,
        orderNo: z.string(),
        kind: z.string(),
        status: z.string(),
        amount: money,
        createdAt: timestamp,
        holdUntil: timestamp.nullable(),
      }),
    ),
    nextCursor: z.string().nullable(),
  }),
  errors: [],
});

/** Manual adjustment with reason; requires a second approver. */
export const createCommissionAdjustment = operation({
  id: 'createCommissionAdjustment',
  method: 'POST',
  path: '/commission-adjustments',
  stage: 'B',
  module: 'attribution',
  auth: { kind: 'staff', permission: 'creators.manage' },
  idempotencyKey: true,
  success: 202,
  body: z.strictObject({
    creatorId: id,
    amount: money,
    reason: text,
  }),
  response: z.looseObject({
    stateCode: z.enum(['APPROVAL_REQUIRED']),
  }),
  errors: ['APPROVAL_REQUIRED', 'VALIDATION_FAILED'],
});

/** Monthly statements. */
export const listCommissionStatements = operation({
  id: 'listCommissionStatements',
  method: 'GET',
  path: '/commission-statements',
  stage: 'B',
  module: 'attribution',
  auth: { kind: 'staff', permission: 'finance.view' },
  idempotencyKey: false,
  success: 200,
  query: z.strictObject({
    creatorId: id.optional(),
    cursor: z.string().optional(),
    limit: limit.optional(),
  }),
  response: z.looseObject({
    items: z.array(
      z.looseObject({
        statementId: id,
        creatorId: id,
        creatorName: z.string(),
        period: z.string(),
        gross: money,
        withheld: money,
        net: money,
        status: z.string(),
      }),
    ),
    nextCursor: z.string().nullable(),
  }),
  errors: [],
});

/** Lines, withholding applied and rule version. */
export const getCommissionStatement = operation({
  id: 'getCommissionStatement',
  method: 'GET',
  path: '/commission-statements/{statementId}',
  stage: 'B',
  module: 'attribution',
  auth: { kind: 'staff', permission: 'finance.view' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    statementId: id,
    lines: z.array(z.looseObject({ orderNo: z.string(), kind: z.string(), amount: money, createdAt: timestamp })),
    withholdingRuleVersion: z.string(),
    totals: z.looseObject({ gross: money, withheld: money, net: money }),
    creatorName: z.string(),
    period: z.string(),
  }),
  errors: ['RESOURCE_NOT_FOUND'],
});

/** A creator's own statements. Returns only the caller's rows. */
export const listMyCommissionStatements = operation({
  id: 'listMyCommissionStatements',
  method: 'GET',
  path: '/me/commission-statements',
  stage: 'B',
  module: 'attribution',
  auth: { kind: 'customer' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    items: z.array(z.looseObject({ statementId: id, period: z.string(), net: money, status: z.string() })),
  }),
  errors: [],
});

/** Build a batch from approved statements of VERIFIED creators. Requires second approval before release. */
export const createPayoutBatch = operation({
  id: 'createPayoutBatch',
  method: 'POST',
  path: '/payout-batches',
  stage: 'B',
  module: 'attribution',
  auth: { kind: 'staff', permission: 'creators.manage' },
  idempotencyKey: true,
  success: 202,
  body: z.strictObject({
    period: text,
  }),
  response: z.looseObject({
    batchId: id,
    stateCode: z.enum(['APPROVAL_REQUIRED']),
  }),
  errors: ['APPROVAL_REQUIRED', 'VALIDATION_FAILED'],
});

/** Batch lines and per-line state. */
export const getPayoutBatch = operation({
  id: 'getPayoutBatch',
  method: 'GET',
  path: '/payout-batches/{batchId}',
  stage: 'B',
  module: 'attribution',
  auth: { kind: 'staff', permission: 'finance.view' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    batchId: id,
    status: z.enum(['DRAFT', 'APPROVED', 'RELEASED', 'PARTIAL', 'FAILED']),
    lines: z.array(
      z.looseObject({ statementId: id, creatorId: id, creatorName: z.string(), net: money, status: z.string() }),
    ),
    period: z.string(),
    total: money,
  }),
  errors: ['RESOURCE_NOT_FOUND'],
});

/** Versioned withholding rules. Rates are data, not code. */
export const listWithholdingRules = operation({
  id: 'listWithholdingRules',
  method: 'GET',
  path: '/withholding-rules',
  stage: 'B',
  module: 'attribution',
  auth: { kind: 'staff', permission: 'finance.view' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    items: z.array(
      z.looseObject({
        ruleId: id,
        version: z.string(),
        rateBps: z.int(),
        effectiveFrom: timestamp,
        note: z.string().nullable(),
      }),
    ),
  }),
  errors: [],
});

/** Add a rule version; requires approval and accountant confirmation recorded in the note. */
export const createWithholdingRule = operation({
  id: 'createWithholdingRule',
  method: 'POST',
  path: '/withholding-rules',
  stage: 'B',
  module: 'attribution',
  auth: { kind: 'staff', permission: 'finance.rules.edit' },
  idempotencyKey: true,
  success: 202,
  body: z.strictObject({
    rateBps: z.int(),
    effectiveFrom: timestamp,
    note: text,
  }),
  response: z.looseObject({
    stateCode: z.enum(['APPROVAL_REQUIRED']),
  }),
  errors: ['APPROVAL_REQUIRED', 'VALIDATION_FAILED'],
});
