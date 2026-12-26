import { z } from 'zod';
import { id, limit, money, picture, record, text, timestamp } from '../fields.ts';
import { operation } from '../operation.ts';

/** The named signals a rule may use, with type, source and an example value. Signals contain no personal data. */
export const listRiskSignals = operation({
  id: 'listRiskSignals',
  method: 'GET',
  path: '/risk-signals',
  stage: 'A',
  module: 'risk',
  auth: { kind: 'staff', permission: 'risk.rules.edit' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    items: z.array(
      z.looseObject({ name: z.string(), type: z.string(), sourceModule: z.string(), description: z.string() }),
    ),
  }),
  errors: [],
});

/** List rules with their active version. */
export const listRiskRules = operation({
  id: 'listRiskRules',
  method: 'GET',
  path: '/risk-rules',
  stage: 'A',
  module: 'risk',
  auth: { kind: 'staff', permission: 'risk.rules.edit' },
  idempotencyKey: false,
  success: 200,
  query: z.strictObject({
    action: z.enum(['ALLOW', 'STEP_UP', 'REVIEW', 'BLOCK']).optional(),
    status: z.enum(['ACTIVE', 'INACTIVE']).optional(),
    cursor: z.string().optional(),
    limit: limit.optional(),
  }),
  response: z.looseObject({
    items: z.array(
      z.looseObject({
        ruleId: id,
        name: z.string(),
        action: z.string(),
        weight: z.int(),
        activeVersion: z.int().nullable(),
        status: z.string(),
        hits30d: z.int(),
      }),
    ),
    nextCursor: z.string().nullable(),
  }),
  errors: ['VALIDATION_FAILED'],
});

/** Create a rule identity with its first draft version. */
export const createRiskRule = operation({
  id: 'createRiskRule',
  method: 'POST',
  path: '/risk-rules',
  stage: 'A',
  module: 'risk',
  auth: { kind: 'staff', permission: 'risk.rules.edit' },
  idempotencyKey: true,
  success: 201,
  body: z.strictObject({
    name: text,
    action: z.enum(['ALLOW', 'STEP_UP', 'REVIEW', 'BLOCK']),
    weight: z.int(),
    condition: record,
  }),
  response: z.looseObject({
    ruleId: id,
    versionId: id,
    status: z.enum(['DRAFT']),
  }),
  errors: ['VALIDATION_FAILED'],
});

/** A rule with all its versions. */
export const getRiskRule = operation({
  id: 'getRiskRule',
  method: 'GET',
  path: '/risk-rules/{ruleId}',
  stage: 'A',
  module: 'risk',
  auth: { kind: 'staff', permission: 'risk.rules.edit' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    ruleId: id,
    name: z.string(),
    versions: z.array(
      z.looseObject({
        versionId: id,
        number: z.int(),
        status: z.string(),
        action: z.string(),
        weight: z.int(),
        createdBy: z.string(),
        createdAt: timestamp,
        condition: record,
        dryRun: z
          .looseObject({
            dryRunId: id,
            status: z.string(),
            hits: z.int(),
            falsePositives: z.int(),
            missedFraud: z.int(),
            sampleSize: z.int(),
          })
          .nullable(),
      }),
    ),
  }),
  errors: ['RESOURCE_NOT_FOUND'],
});

/** Create a new draft version. Versions are immutable once created. */
export const createRiskRuleVersion = operation({
  id: 'createRiskRuleVersion',
  method: 'POST',
  path: '/risk-rules/{ruleId}/versions',
  stage: 'A',
  module: 'risk',
  auth: { kind: 'staff', permission: 'risk.rules.edit' },
  idempotencyKey: true,
  success: 201,
  body: z.strictObject({
    condition: record,
    action: z.enum(['ALLOW', 'STEP_UP', 'REVIEW', 'BLOCK']).optional(),
    weight: z.int().optional(),
  }),
  response: z.looseObject({
    versionId: id,
    number: z.int(),
  }),
  errors: ['VALIDATION_FAILED', 'RESOURCE_NOT_FOUND'],
});

/** Evaluate a draft version against recent labelled decisions without affecting any order. Runs as a job. */
export const startRiskDryRun = operation({
  id: 'startRiskDryRun',
  method: 'POST',
  path: '/risk-rule-versions/{versionId}/dry-runs',
  stage: 'A',
  module: 'risk',
  auth: { kind: 'staff', permission: 'risk.rules.edit' },
  idempotencyKey: true,
  success: 202,
  body: z.strictObject({
    windowDays: z.int(),
  }),
  response: z.looseObject({
    dryRunId: id,
    status: z.enum(['QUEUED']),
  }),
  errors: ['VALIDATION_FAILED', 'RESOURCE_NOT_FOUND'],
});

/** Result of a dry run: hits, predicted outcomes and false positives against labels. */
export const getRiskDryRun = operation({
  id: 'getRiskDryRun',
  method: 'GET',
  path: '/risk-dry-runs/{dryRunId}',
  stage: 'A',
  module: 'risk',
  auth: { kind: 'staff', permission: 'risk.rules.edit' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    dryRunId: id,
    status: z.enum(['QUEUED', 'RUNNING', 'DONE', 'FAILED']),
    hits: z.int(),
    falsePositives: z.int(),
    missedFraud: z.int(),
    sampleSize: z.int(),
  }),
  errors: ['RESOURCE_NOT_FOUND'],
});

/** Make a version the active one. Requires a finished dry run for this version and a second person's approval. */
export const activateRiskRuleVersion = operation({
  id: 'activateRiskRuleVersion',
  method: 'POST',
  path: '/risk-rule-versions/{versionId}/activation',
  stage: 'A',
  module: 'risk',
  auth: { kind: 'staff', permission: 'risk.rules.edit' },
  idempotencyKey: true,
  success: 202,
  response: z.looseObject({
    versionId: id,
    stateCode: z.enum(['APPROVAL_REQUIRED']),
  }),
  errors: [
    'RISK_DRY_RUN_REQUIRED',
    'APPROVAL_REQUIRED',
    'APPROVAL_SELF_NOT_ALLOWED',
    'STATE_INVALID_TRANSITION',
    'RESOURCE_NOT_FOUND',
  ],
});

/** Stored decisions, newest first. Decisions are append-only. */
export const listRiskDecisions = operation({
  id: 'listRiskDecisions',
  method: 'GET',
  path: '/risk-decisions',
  stage: 'A',
  module: 'risk',
  auth: { kind: 'staff', permission: 'risk.review' },
  idempotencyKey: false,
  success: 200,
  query: z.strictObject({
    outcome: z.enum(['ALLOW', 'STEP_UP', 'REVIEW', 'BLOCK']).optional(),
    subjectType: z.enum(['CHECKOUT', 'PAYMENT', 'RETURN', 'LOGIN']).optional(),
    from: timestamp.optional(),
    to: timestamp.optional(),
    cursor: z.string().optional(),
    limit: limit.optional(),
  }),
  response: z.looseObject({
    items: z.array(
      z.looseObject({
        decisionId: id,
        subjectType: z.string(),
        subjectId: id,
        subjectRef: z.string(),
        outcome: z.string(),
        score: z.int(),
        label: z.string().nullable(),
        createdAt: timestamp,
      }),
    ),
    nextCursor: z.string().nullable(),
  }),
  errors: ['VALIDATION_FAILED'],
});

/** Why a decision was made: the rule versions that fired and the non-personal signal values. */
export const getRiskDecision = operation({
  id: 'getRiskDecision',
  method: 'GET',
  path: '/risk-decisions/{decisionId}',
  stage: 'A',
  module: 'risk',
  auth: { kind: 'staff', permission: 'risk.review' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    decisionId: id,
    outcome: z.enum(['ALLOW', 'STEP_UP', 'REVIEW', 'BLOCK']),
    rules: z.array(z.looseObject({ ruleId: id, name: z.string(), versionId: id, weight: z.int() })),
    signals: record,
    label: z.enum(['GOOD', 'FRAUD', 'ABUSE', 'UNKNOWN']).nullable(),
  }),
  errors: ['RESOURCE_NOT_FOUND'],
});

/** The review queue, oldest due first. */
export const listRiskReviews = operation({
  id: 'listRiskReviews',
  method: 'GET',
  path: '/risk-reviews',
  stage: 'A',
  module: 'risk',
  auth: { kind: 'staff', permission: 'risk.review' },
  idempotencyKey: false,
  success: 200,
  query: z.strictObject({
    status: z.enum(['OPEN', 'APPROVED', 'REJECTED', 'INFO_REQUESTED']).optional(),
    overdue: z.stringbool().optional(),
    cursor: z.string().optional(),
    limit: limit.optional(),
  }),
  response: z.looseObject({
    items: z.array(
      z.looseObject({
        reviewId: id,
        subjectType: z.string(),
        subjectId: id,
        subjectRef: z.string(),
        customerName: z.string(),
        customerPicture: picture,
        amount: money.nullable(),
        openedAt: timestamp,
        dueAt: timestamp,
        overdue: z.boolean(),
        status: z.string(),
      }),
    ),
    nextCursor: z.string().nullable(),
  }),
  errors: ['VALIDATION_FAILED'],
});

/** A queued review with its decision and context (order summary without contact details). */
export const getRiskReview = operation({
  id: 'getRiskReview',
  method: 'GET',
  path: '/risk-reviews/{reviewId}',
  stage: 'A',
  module: 'risk',
  auth: { kind: 'staff', permission: 'risk.review' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    reviewId: id,
    decisionId: id,
    subjectType: z.string(),
    subjectId: id,
    status: z.enum(['OPEN', 'APPROVED', 'REJECTED', 'INFO_REQUESTED']),
    dueAt: timestamp,
    context: z.looseObject({
      orderNo: z.string().nullable(),
      customerId: id,
      customerName: z.string(),
      customerPicture: picture,
      phoneMasked: z.string(),
      customerSince: timestamp,
      orderCount: z.int(),
      amount: money.nullable(),
      signals: record,
      rules: z.array(z.looseObject({ name: z.string(), weight: z.int() })),
    }),
    openedAt: timestamp,
  }),
  errors: ['RESOURCE_NOT_FOUND'],
});

/** Record the outcome. Each outcome stores a label. Rejecting a return review never removes a statutory right; it routes the case to a person. */
export const decideRiskReview = operation({
  id: 'decideRiskReview',
  method: 'POST',
  path: '/risk-reviews/{reviewId}/outcomes',
  stage: 'A',
  module: 'risk',
  auth: { kind: 'staff', permission: 'risk.review' },
  idempotencyKey: true,
  success: 200,
  body: z.strictObject({
    outcome: z.enum(['APPROVE', 'REJECT', 'REQUEST_INFO']),
    label: z.enum(['GOOD', 'FRAUD', 'ABUSE', 'UNKNOWN']),
    note: text.optional(),
  }),
  response: z.looseObject({
    reviewId: id,
    status: z.enum(['APPROVED', 'REJECTED', 'INFO_REQUESTED']),
    label: z.enum(['GOOD', 'FRAUD', 'ABUSE', 'UNKNOWN']),
  }),
  errors: ['STATE_INVALID_TRANSITION', 'VALIDATION_FAILED', 'RESOURCE_NOT_FOUND'],
});

/** Complete a STEP_UP decision. The customer first requests an OTP with `POST /otp-challenges` using purpose `STEP_UP`, then submits the code here. */
export const verifyStepUp = operation({
  id: 'verifyStepUp',
  method: 'POST',
  path: '/step-up-verifications',
  stage: 'A',
  module: 'risk',
  auth: { kind: 'customer' },
  idempotencyKey: true,
  success: 200,
  body: z.strictObject({
    checkoutSessionId: id,
    challengeId: id,
    code: text,
  }),
  response: z.looseObject({
    checkoutSessionId: id,
    stepUp: z.enum(['PASSED']),
  }),
  errors: ['AUTH_OTP_INVALID', 'AUTH_OTP_EXPIRED', 'AUTH_OTP_RATE_LIMITED', 'RISK_STEP_UP_REQUIRED'],
});
