import { z } from 'zod';
import { id, limit, money, picture, record, sortBy, text, timestamp } from '../fields.ts';
import { operation } from '../operation.ts';

/** First step of staff sign-in: work email and password, from an allowed network (`BACKOFFICE_ALLOWED_CIDRS`). No session is issued yet; the response carries a challenge for the authenticator-app code. After five consecutive failures the account locks for 15 minutes. */
export const createStaffSession = operation({
  id: 'createStaffSession',
  method: 'POST',
  path: '/staff-sessions',
  stage: '0',
  module: 'identity',
  auth: { kind: 'public' },
  idempotencyKey: true,
  success: 202,
  body: z.strictObject({
    email: text,
    password: text,
  }),
  response: z.looseObject({
    mfaChallengeId: id,
    expiresAt: timestamp,
    demoCode: z.string().optional(),
  }),
  errors: ['AUTH_FORBIDDEN', 'AUTH_OTP_INVALID', 'RATE_LIMIT_EXCEEDED'],
});

/** Second step: the six-digit authenticator code. Sessions last 8 hours and are tied to the network check. */
export const completeStaffSession = operation({
  id: 'completeStaffSession',
  method: 'POST',
  path: '/staff-sessions/mfa',
  stage: '0',
  module: 'identity',
  auth: { kind: 'public' },
  idempotencyKey: true,
  success: 201,
  body: z.strictObject({
    mfaChallengeId: id,
    totpCode: text,
  }),
  response: z.looseObject({
    staffId: id,
    sessionToken: z.string().nullable(),
    expiresAt: timestamp,
    permissions: z.array(z.string()),
  }),
  errors: ['AUTH_OTP_INVALID', 'AUTH_OTP_EXPIRED', 'AUTH_FORBIDDEN'],
});

/** Sign out of the back-office. */
export const revokeStaffSession = operation({
  id: 'revokeStaffSession',
  method: 'DELETE',
  path: '/staff-sessions/current',
  stage: '0',
  module: 'identity',
  auth: { kind: 'staff' },
  idempotencyKey: false,
  success: 204,
  errors: [],
});

/** Staff accounts with status and roles. Names and emails are shown only to holders of this permission. */
export const listStaffUsers = operation({
  id: 'listStaffUsers',
  method: 'GET',
  path: '/staff-users',
  stage: 'A',
  module: 'identity',
  auth: { kind: 'staff', permission: 'admin.staff' },
  idempotencyKey: false,
  success: 200,
  query: z.strictObject({
    status: z.enum(['ACTIVE', 'DISABLED']).optional(),
    cursor: z.string().optional(),
    limit: limit.optional(),
  }),
  response: z.looseObject({
    items: z.array(
      z.looseObject({
        staffId: id,
        name: z.string(),
        picture,
        email: z.string(),
        staffCode: z.string(),
        status: z.string(),
        roles: z.array(z.looseObject({ roleId: id, key: z.string(), name: z.string() })),
        mfaEnrolled: z.boolean(),
        lastLoginAt: timestamp.nullable(),
      }),
    ),
    nextCursor: z.string().nullable(),
  }),
  errors: [],
});

/** Invite a staff member. The invitation link lets them set a password and enrol an authenticator app once; no shared accounts (IDENTITY_AND_SESSIONS). */
export const inviteStaffUser = operation({
  id: 'inviteStaffUser',
  method: 'POST',
  path: '/staff-users',
  stage: 'A',
  module: 'identity',
  auth: { kind: 'staff', permission: 'admin.staff' },
  idempotencyKey: true,
  success: 201,
  body: z.strictObject({
    name: text,
    email: text,
    roleIds: z.array(id),
  }),
  response: z.looseObject({
    staffId: id,
    invitationExpiresAt: timestamp,
  }),
  errors: ['VALIDATION_FAILED', 'CONFLICT_DUPLICATE'],
});

/** Disable or re-enable an account. Disabling revokes all sessions at once. */
export const updateStaffUser = operation({
  id: 'updateStaffUser',
  method: 'PATCH',
  path: '/staff-users/{staffId}',
  stage: 'A',
  module: 'identity',
  auth: { kind: 'staff', permission: 'admin.staff' },
  idempotencyKey: true,
  success: 200,
  body: z.strictObject({
    status: z.enum(['ACTIVE', 'DISABLED']),
  }),
  response: z.looseObject({
    staffId: id,
    status: z.enum(['ACTIVE', 'DISABLED']),
  }),
  errors: ['RESOURCE_NOT_FOUND'],
});

/** Staff-assisted recovery for a lost phone or suspected SIM swap, after an identity check recorded in the case. Revokes all the customer's sessions and starts the cooling period for risky actions (IDN-009). */
export const startCustomerRecovery = operation({
  id: 'startCustomerRecovery',
  method: 'POST',
  path: '/customer-recoveries',
  stage: 'A',
  module: 'identity',
  auth: { kind: 'staff', permission: 'support.pii.reveal' },
  idempotencyKey: true,
  success: 202,
  body: z.strictObject({
    caseId: id,
    customerId: id,
    verificationNote: text,
    newPhone: text.optional(),
  }),
  response: z.looseObject({
    stateCode: z.enum(['APPROVAL_REQUIRED']),
  }),
  errors: ['APPROVAL_REQUIRED', 'RESOURCE_NOT_FOUND', 'VALIDATION_FAILED'],
});

/** Staff queue of privacy requests with due dates and holds. */
export const listPrivacyRequests = operation({
  id: 'listPrivacyRequests',
  method: 'GET',
  path: '/privacy-requests',
  stage: 'A',
  module: 'identity',
  auth: { kind: 'staff', permission: 'support.pii.reveal' },
  idempotencyKey: false,
  success: 200,
  query: z.strictObject({
    status: z.enum(['RECEIVED', 'VERIFIED', 'ON_HOLD', 'PROCESSING', 'COMPLETED', 'REJECTED']).optional(),
    cursor: z.string().optional(),
    limit: limit.optional(),
  }),
  response: z.looseObject({
    items: z.array(
      z.looseObject({
        requestId: id,
        customerId: id,
        customerName: z.string(),
        customerPicture: picture,
        kind: z.string(),
        status: z.string(),
        receivedAt: timestamp,
        dueAt: timestamp,
        onHold: z.boolean(),
        note: z.string().nullable(),
      }),
    ),
    nextCursor: z.string().nullable(),
  }),
  errors: [],
});

/** Verify, reject (with a reason) or execute a request. Deletion executes by key destruction only after approval (PRM-003) and never while a legal hold exists. */
export const decidePrivacyRequest = operation({
  id: 'decidePrivacyRequest',
  method: 'POST',
  path: '/privacy-requests/{requestId}/decisions',
  stage: 'A',
  module: 'identity',
  auth: { kind: 'staff', permission: 'support.pii.reveal' },
  idempotencyKey: true,
  success: 202,
  body: z.strictObject({
    decision: z.enum(['VERIFY', 'REJECT', 'EXECUTE']),
    reason: text.optional(),
  }),
  response: z.looseObject({
    stateCode: z.enum(['APPROVAL_REQUIRED']).nullable(),
    status: z.string(),
  }),
  errors: [
    'PRIVACY_REQUEST_ON_HOLD',
    'APPROVAL_REQUIRED',
    'STATE_INVALID_TRANSITION',
    'VALIDATION_FAILED',
    'RESOURCE_NOT_FOUND',
  ],
});

/** Place a hold that blocks erasure of a customer's data. */
export const placeLegalHold = operation({
  id: 'placeLegalHold',
  method: 'POST',
  path: '/legal-holds',
  stage: 'A',
  module: 'identity',
  auth: { kind: 'staff', permission: 'support.pii.reveal' },
  idempotencyKey: true,
  success: 201,
  body: z.strictObject({
    customerId: id,
    reason: text,
  }),
  response: z.looseObject({
    holdId: id,
  }),
  errors: ['RESOURCE_NOT_FOUND'],
});

/** Release a hold; audited. */
export const releaseLegalHold = operation({
  id: 'releaseLegalHold',
  method: 'DELETE',
  path: '/legal-holds/{holdId}',
  stage: 'A',
  module: 'identity',
  auth: { kind: 'staff', permission: 'support.pii.reveal' },
  idempotencyKey: false,
  success: 204,
  errors: ['RESOURCE_NOT_FOUND'],
});

/** Roles with their permissions. */
export const listRoles = operation({
  id: 'listRoles',
  method: 'GET',
  path: '/roles',
  stage: '0',
  module: 'permissions',
  auth: { kind: 'staff', permission: 'admin.roles' },
  idempotencyKey: false,
  success: 200,
  query: z.strictObject({
    cursor: z.string().optional(),
    limit: limit.optional(),
  }),
  response: z.looseObject({
    items: z.array(
      z.looseObject({
        roleId: id,
        key: z.string(),
        name: z.string(),
        permissions: z.array(z.string()),
        memberCount: z.int(),
      }),
    ),
    nextCursor: z.string().nullable(),
  }),
  errors: [],
});

/** Create a role. Role changes need approval. */
export const createRole = operation({
  id: 'createRole',
  method: 'POST',
  path: '/roles',
  stage: '0',
  module: 'permissions',
  auth: { kind: 'staff', permission: 'admin.roles' },
  idempotencyKey: true,
  success: 202,
  body: z.strictObject({
    key: text,
    name: text,
    permissions: z.array(z.string()),
  }),
  response: z.looseObject({
    stateCode: z.enum(['APPROVAL_REQUIRED']),
  }),
  errors: ['APPROVAL_REQUIRED', 'VALIDATION_FAILED', 'CONFLICT_DUPLICATE'],
});

/** Replace the permissions of a role. Needs approval; writes an audit entry with before and after. */
export const setRolePermissions = operation({
  id: 'setRolePermissions',
  method: 'PUT',
  path: '/roles/{roleId}/permissions',
  stage: '0',
  module: 'permissions',
  auth: { kind: 'staff', permission: 'admin.roles' },
  idempotencyKey: true,
  success: 202,
  body: z.strictObject({
    permissions: z.array(z.string()),
  }),
  response: z.looseObject({
    stateCode: z.enum(['APPROVAL_REQUIRED']),
  }),
  errors: ['APPROVAL_REQUIRED', 'VALIDATION_FAILED', 'RESOURCE_NOT_FOUND'],
});

/** The permission catalogue. */
export const listPermissions = operation({
  id: 'listPermissions',
  method: 'GET',
  path: '/permissions',
  stage: '0',
  module: 'permissions',
  auth: { kind: 'staff', permission: 'admin.roles' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    items: z.array(z.looseObject({ key: z.string(), description: z.string(), stage: z.string() })),
  }),
  errors: [],
});

/** Assign roles to a staff member, each with an optional scope such as `{ "locationIds": [...] }` (PRM-005). Needs approval. */
export const setStaffRoles = operation({
  id: 'setStaffRoles',
  method: 'PUT',
  path: '/staff-users/{staffId}/roles',
  stage: '0',
  module: 'permissions',
  auth: { kind: 'staff', permission: 'admin.roles' },
  idempotencyKey: true,
  success: 202,
  body: z.strictObject({
    assignments: z.array(z.strictObject({ roleId: id, scope: record.optional() })),
  }),
  response: z.looseObject({
    stateCode: z.enum(['APPROVAL_REQUIRED']),
  }),
  errors: ['APPROVAL_REQUIRED', 'VALIDATION_FAILED', 'RESOURCE_NOT_FOUND'],
});

/** Approvals waiting for the signed-in staff member to decide, plus their own requests. A staff member only sees approvals they could decide. */
export const listApprovals = operation({
  id: 'listApprovals',
  method: 'GET',
  path: '/approvals',
  stage: '0',
  module: 'permissions',
  auth: { kind: 'staff' },
  idempotencyKey: false,
  success: 200,
  query: z.strictObject({
    status: z.enum(['PENDING', 'APPROVED', 'REJECTED', 'EXPIRED', 'EXECUTED']).optional(),
    cursor: z.string().optional(),
    limit: limit.optional(),
  }),
  response: z.looseObject({
    items: z.array(
      z.looseObject({
        approvalId: id,
        actionType: z.string(),
        summary: z.string(),
        payload: record,
        payloadHash: z.string(),
        entityType: z.string(),
        entityId: z.string(),
        requestedBy: z.string(),
        requestedById: id,
        requestedByPicture: picture,
        requestedAt: timestamp,
        expiresAt: timestamp,
        status: z.string(),
        decidedBy: z.string().nullable(),
        decidedAt: timestamp.nullable(),
        reason: z.string().nullable(),
        canDecide: z.boolean(),
        products: z.array(
          z.looseObject({
            variantId: id.nullable(),
            title: z.string(),
            brand: z.string(),
            colour: z.string(),
            sizeLabel: z.string().nullable(),
            sku: z.string().nullable(),
            image: z.string().nullable(),
            quantity: z.int().nullable(),
            price: money.nullable(),
            change: z.looseObject({ unit: z.enum(['STOCK', 'PRICE']), from: z.int(), to: z.int() }).nullable(),
          }),
        ),
      }),
    ),
    nextCursor: z.string().nullable(),
  }),
  errors: [],
});

/** Approve or reject. The signed-in staff member must hold the approve permission of the action and must not be the requester. Execution verifies the payload hash and is idempotent. */
export const decideApproval = operation({
  id: 'decideApproval',
  method: 'POST',
  path: '/approvals/{approvalId}/decisions',
  stage: '0',
  module: 'permissions',
  auth: { kind: 'staff' },
  idempotencyKey: true,
  success: 200,
  body: z.strictObject({
    decision: z.enum(['APPROVED', 'REJECTED']),
    reason: text.optional(),
  }),
  response: z.looseObject({
    approvalId: id,
    status: z.enum(['APPROVED', 'REJECTED', 'EXECUTED']),
  }),
  errors: ['APPROVAL_SELF_NOT_ALLOWED', 'AUTH_FORBIDDEN', 'STATE_INVALID_TRANSITION', 'RESOURCE_NOT_FOUND'],
});

/** The append-only audit log, newest first. Filter by actor, entity or action. */
export const listAuditLog = operation({
  id: 'listAuditLog',
  method: 'GET',
  path: '/audit-log',
  stage: '0',
  module: 'permissions',
  auth: { kind: 'staff', permission: 'audit.view' },
  idempotencyKey: false,
  success: 200,
  query: z.strictObject({
    actorId: id.optional(),
    entityType: z.string().optional(),
    entityId: id.optional(),
    action: z.string().optional(),
    from: timestamp.optional(),
    to: timestamp.optional(),
    cursor: z.string().optional(),
    limit: limit.optional(),
  }),
  response: z.looseObject({
    items: z.array(
      z.looseObject({
        auditId: id,
        occurredAt: timestamp,
        actorType: z.string(),
        actorId: id.nullable(),
        actorName: z.string(),
        actorPicture: picture,
        action: z.string(),
        entityType: z.string(),
        entityId: z.string(),
        reason: z.string().nullable(),
        requestId: z.string(),
        before: record.nullable(),
        after: record.nullable(),
      }),
    ),
    nextCursor: z.string().nullable(),
  }),
  errors: [],
});

/** Flags with stage tag, kind (CFG-010) and rollout. */
export const listFeatureFlags = operation({
  id: 'listFeatureFlags',
  method: 'GET',
  path: '/feature-flags',
  stage: '0',
  module: 'config',
  auth: { kind: 'staff', permission: 'admin.config' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    items: z.array(
      z.looseObject({
        key: z.string(),
        enabled: z.boolean(),
        stage: z.string(),
        kind: z.string(),
        rolloutBps: z.int(),
        description: z.string(),
        updatedAt: timestamp,
      }),
    ),
  }),
  errors: [],
});

/** Enable, disable or change the rollout of a flag. A flag whose stage is later than the current stage cannot be enabled (CFG-001). Kill switches (pause all looks, maintenance mode, disable a payment method) are flags. */
export const updateFeatureFlag = operation({
  id: 'updateFeatureFlag',
  method: 'PATCH',
  path: '/feature-flags/{key}',
  stage: '0',
  module: 'config',
  auth: { kind: 'staff', permission: 'admin.config' },
  idempotencyKey: true,
  success: 200,
  body: z.strictObject({
    enabled: z.boolean().optional(),
    rolloutBps: z.int().optional(),
  }),
  response: z.looseObject({
    key: z.string(),
    enabled: z.boolean(),
    rolloutBps: z.int(),
  }),
  errors: ['VALIDATION_FAILED', 'RESOURCE_NOT_FOUND'],
});

/** Typed configuration values with their catalogue description. */
export const listConfigValues = operation({
  id: 'listConfigValues',
  method: 'GET',
  path: '/config-values',
  stage: '0',
  module: 'config',
  auth: { kind: 'staff', permission: 'admin.config' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    items: z.array(
      z.looseObject({
        key: z.string(),
        value: z.unknown(),
        type: z.string(),
        stage: z.string(),
        description: z.string(),
        owner: z.string(),
        decision: z.string(),
        sensitive: z.boolean(),
        version: z.int(),
        updatedAt: timestamp,
      }),
    ),
  }),
  errors: [],
});

/** Set a value. Validated against the type in CONFIG_CATALOGUE.md, audited, and published as `config.changed`. */
export const setConfigValue = operation({
  id: 'setConfigValue',
  method: 'PUT',
  path: '/config-values/{key}',
  stage: '0',
  module: 'config',
  auth: { kind: 'staff', permission: 'admin.config' },
  idempotencyKey: true,
  success: 200,
  body: z.strictObject({
    value: z.unknown(),
  }),
  response: z.looseObject({
    key: z.string(),
    value: z.unknown(),
    version: z.int(),
  }),
  errors: ['VALIDATION_FAILED', 'RESOURCE_NOT_FOUND'],
});

/** Create a product model (the parent of colours). */
export const createProductModel = operation({
  id: 'createProductModel',
  method: 'POST',
  path: '/product-models',
  stage: '0',
  module: 'catalogue',
  auth: { kind: 'staff', permission: 'catalogue.edit' },
  idempotencyKey: true,
  success: 201,
  body: z.strictObject({
    brandId: id,
    categoryId: id,
    title: text,
    description: text.optional(),
    audience: z.enum(['WOMEN', 'MEN', 'UNISEX', 'GIRLS', 'BOYS']),
    ageGroup: z.enum(['ADULT', 'KIDS']),
    sizeChartId: id.optional(),
  }),
  response: z.looseObject({
    productId: id,
  }),
  errors: ['VALIDATION_FAILED', 'RESOURCE_NOT_FOUND'],
});

/** Staff list of product models. */
export const listProductModels = operation({
  id: 'listProductModels',
  method: 'GET',
  path: '/product-models',
  stage: '0',
  module: 'catalogue',
  auth: { kind: 'staff', permission: 'catalogue.edit' },
  idempotencyKey: false,
  success: 200,
  query: z.strictObject({
    categoryId: id.optional(),
    brandId: id.optional(),
    q: z.string().optional(),
    cursor: z.string().optional(),
    limit: limit.optional(),
  }),
  response: z.looseObject({
    items: z.array(
      z.looseObject({
        productId: id,
        title: z.string(),
        brand: z.string(),
        categoryId: id,
        categoryName: z.string(),
        audience: z.string(),
        variantCount: z.int(),
        activeCount: z.int(),
        image: z.string().nullable(),
      }),
    ),
    nextCursor: z.string().nullable(),
  }),
  errors: [],
});

/** One model with all its colours and sizes in any status. */
export const getProductModel = operation({
  id: 'getProductModel',
  method: 'GET',
  path: '/product-models/{productId}',
  stage: '0',
  module: 'catalogue',
  auth: { kind: 'staff', permission: 'catalogue.edit' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    productId: id,
    title: z.string(),
    description: z.string().nullable(),
    audience: z.string(),
    ageGroup: z.string(),
    variants: z.array(
      z.looseObject({
        variantId: id,
        slug: z.string(),
        shopColour: z.string(),
        status: z.string(),
        offerCount: z.int(),
        available: z.int(),
        price: money.nullable(),
        image: z.string().nullable(),
      }),
    ),
    brandId: id,
    brand: z.string(),
    categoryId: id,
    sizeChartId: id.nullable(),
  }),
  errors: ['RESOURCE_NOT_FOUND'],
});

/** Edit a model; every change publishes `catalogue.changed`. */
export const updateProductModel = operation({
  id: 'updateProductModel',
  method: 'PATCH',
  path: '/product-models/{productId}',
  stage: '0',
  module: 'catalogue',
  auth: { kind: 'staff', permission: 'catalogue.edit' },
  idempotencyKey: true,
  success: 200,
  body: z.strictObject({
    title: text.optional(),
    description: text.optional(),
    categoryId: id.optional(),
    sizeChartId: id.optional(),
  }),
  response: z.looseObject({
    productId: id,
  }),
  errors: ['VALIDATION_FAILED', 'RESOURCE_NOT_FOUND'],
});

/** Create a colour (a variant) of a model in DRAFT. Slug is unique. Origin defaults to UNKNOWN and an UNKNOWN origin blocks activation (CAT-006). */
export const createProductColour = operation({
  id: 'createProductColour',
  method: 'POST',
  path: '/product-colours',
  stage: '0',
  module: 'catalogue',
  auth: { kind: 'staff', permission: 'catalogue.edit' },
  idempotencyKey: true,
  success: 201,
  body: z.strictObject({
    productId: id,
    slug: text,
    shopColour: text,
    supplierColour: text.optional(),
    seasonCode: text.optional(),
    originClass: z.enum(['ETHIOPIA_MADE', 'ETHIOPIA_FINISHED', 'IMPORTED', 'UNKNOWN']),
    originCountry: text.optional(),
  }),
  response: z.looseObject({
    variantId: id,
    status: z.enum(['DRAFT']),
  }),
  errors: ['VALIDATION_FAILED', 'CONFLICT_DUPLICATE', 'RESOURCE_NOT_FOUND'],
});

/** Staff list of colours in any status. Served under `/staff` because the public search owns `GET /product-colours`. */
export const listStaffVariants = operation({
  id: 'listStaffVariants',
  method: 'GET',
  path: '/staff/product-colours',
  stage: '0',
  module: 'catalogue',
  auth: { kind: 'staff', permission: 'catalogue.edit' },
  idempotencyKey: false,
  success: 200,
  query: z.strictObject({
    status: z.enum(['DRAFT', 'READY', 'ACTIVE', 'HIDDEN', 'RETIRED']).optional(),
    productId: id.optional(),
    q: z.string().optional(),
    sort: sortBy('title', 'price', 'available', 'activated').optional(),
    cursor: z.string().optional(),
    limit: limit.optional(),
  }),
  response: z.looseObject({
    items: z.array(
      z.looseObject({
        variantId: id,
        productId: id,
        title: z.string(),
        brand: z.string(),
        slug: z.string(),
        shopColour: z.string(),
        status: z.string(),
        image: z.string().nullable(),
        price: money.nullable(),
        available: z.int(),
        activatedAt: timestamp.nullable(),
      }),
    ),
    nextCursor: z.string().nullable(),
  }),
  errors: [],
});

/** One colour in any status with its offers, media and price history summary. */
export const getStaffVariant = operation({
  id: 'getStaffVariant',
  method: 'GET',
  path: '/staff/product-colours/{variantId}',
  stage: '0',
  module: 'catalogue',
  auth: { kind: 'staff', permission: 'catalogue.edit' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    variantId: id,
    productId: id,
    slug: z.string(),
    status: z.string(),
    originClass: z.string(),
    offers: z.array(
      z.looseObject({
        offerId: id,
        sizeLabel: z.string(),
        sku: z.string(),
        gtin: z.string().nullable(),
        status: z.string(),
        available: z.int(),
        reserved: z.int(),
      }),
    ),
    media: z.array(
      z.looseObject({ assetId: id, url: z.string(), shotType: z.string(), position: z.int(), status: z.string() }),
    ),
    title: z.string(),
    brand: z.string(),
    shopColour: z.string(),
    supplierColour: z.string().nullable(),
    seasonCode: z.string().nullable(),
    originCountry: z.string().nullable(),
    price: money.nullable(),
    compareAt: money.nullable(),
    activatedAt: timestamp.nullable(),
  }),
  errors: ['RESOURCE_NOT_FOUND'],
});

/** Edit a colour. */
export const updateProductColour = operation({
  id: 'updateProductColour',
  method: 'PATCH',
  path: '/product-colours/{variantId}',
  stage: '0',
  module: 'catalogue',
  auth: { kind: 'staff', permission: 'catalogue.edit' },
  idempotencyKey: true,
  success: 200,
  body: z.strictObject({
    slug: text.optional(),
    shopColour: text.optional(),
    supplierColour: text.optional(),
    seasonCode: text.optional(),
    originClass: z.enum(['ETHIOPIA_MADE', 'ETHIOPIA_FINISHED', 'IMPORTED', 'UNKNOWN']).optional(),
    originCountry: text.optional(),
  }),
  response: z.looseObject({
    variantId: id,
  }),
  errors: ['VALIDATION_FAILED', 'CONFLICT_DUPLICATE', 'RESOURCE_NOT_FOUND'],
});

/** Create an offer (a size) of a colour. A colour without sizes gets exactly one `ONE_SIZE` row; SKU is unique. */
export const createProductSize = operation({
  id: 'createProductSize',
  method: 'POST',
  path: '/product-sizes',
  stage: '0',
  module: 'catalogue',
  auth: { kind: 'staff', permission: 'catalogue.edit' },
  idempotencyKey: true,
  success: 201,
  body: z.strictObject({
    variantId: id,
    sizeLabel: text,
    sku: text,
    gtin: text.optional(),
  }),
  response: z.looseObject({
    offerId: id,
  }),
  errors: ['VALIDATION_FAILED', 'CONFLICT_DUPLICATE', 'RESOURCE_NOT_FOUND'],
});

/** Change label, GTIN or status. Rows are never deleted; RETIRED stays resolvable (CAT-014). */
export const updateProductSize = operation({
  id: 'updateProductSize',
  method: 'PATCH',
  path: '/product-sizes/{offerId}',
  stage: '0',
  module: 'catalogue',
  auth: { kind: 'staff', permission: 'catalogue.edit' },
  idempotencyKey: true,
  success: 200,
  body: z.strictObject({
    sizeLabel: text.optional(),
    gtin: text.optional(),
    status: z.enum(['ACTIVE', 'HIDDEN', 'RETIRED']).optional(),
  }),
  response: z.looseObject({
    offerId: id,
    status: z.enum(['ACTIVE', 'HIDDEN', 'RETIRED']),
  }),
  errors: ['VALIDATION_FAILED', 'RESOURCE_NOT_FOUND'],
});

/** The activation gate as a checklist: accepted batch, approved real photos with the required shots, verified measurements, known origin, reviewed record. Each blocker has a code and a link target. */
export const getActivationChecks = operation({
  id: 'getActivationChecks',
  method: 'GET',
  path: '/product-colours/{variantId}/activation-checks',
  stage: 'A',
  module: 'catalogue',
  auth: { kind: 'staff', permission: 'catalogue.edit' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    variantId: id,
    canActivate: z.boolean(),
    blockers: z.array(z.looseObject({ code: z.string(), message: z.string() })),
    checks: z.array(z.looseObject({ code: z.string(), label: z.string(), ok: z.boolean(), detail: z.string() })),
  }),
  errors: ['RESOURCE_NOT_FOUND'],
});

/** Activate a READY colour when the gate passes. Returns the blockers when it does not. */
export const activateProductColour = operation({
  id: 'activateProductColour',
  method: 'POST',
  path: '/product-colours/{variantId}/activation',
  stage: '0',
  module: 'catalogue',
  auth: { kind: 'staff', permission: 'catalogue.activate' },
  idempotencyKey: true,
  success: 200,
  response: z.looseObject({
    variantId: id,
    status: z.enum(['ACTIVE']),
    activatedAt: timestamp,
  }),
  errors: ['QC_BATCH_NOT_ACCEPTED', 'STATE_INVALID_TRANSITION', 'VALIDATION_FAILED', 'RESOURCE_NOT_FOUND'],
});

/** Move a colour between DRAFT, READY, HIDDEN and RETIRED. Activation uses the route above. Illegal moves are rejected and change nothing. */
export const transitionProductColour = operation({
  id: 'transitionProductColour',
  method: 'POST',
  path: '/product-colours/{variantId}/transitions',
  stage: '0',
  module: 'catalogue',
  auth: { kind: 'staff', permission: 'catalogue.edit' },
  idempotencyKey: true,
  success: 200,
  body: z.strictObject({
    to: z.enum(['READY', 'HIDDEN', 'RETIRED']),
    reason: text.optional(),
  }),
  response: z.looseObject({
    variantId: id,
    status: z.string(),
  }),
  errors: ['STATE_INVALID_TRANSITION', 'RESOURCE_NOT_FOUND'],
});

/** Size charts with rows in centimetres and their measurement basis. */
export const listSizeCharts = operation({
  id: 'listSizeCharts',
  method: 'GET',
  path: '/size-charts',
  stage: 'A',
  module: 'catalogue',
  auth: { kind: 'staff', permission: 'catalogue.edit' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    items: z.array(
      z.looseObject({
        chartId: id,
        key: z.string(),
        name: z.string(),
        basis: z.string(),
        rows: z.array(z.looseObject({ sizeLabel: z.string(), measurements: record })),
      }),
    ),
  }),
  errors: [],
});

/** Replace the rows of a chart. Values are in centimetres with the basis recorded. */
export const setSizeChart = operation({
  id: 'setSizeChart',
  method: 'PUT',
  path: '/size-charts/{chartId}',
  stage: 'A',
  module: 'catalogue',
  auth: { kind: 'staff', permission: 'catalogue.edit' },
  idempotencyKey: true,
  success: 200,
  body: z.strictObject({
    name: text,
    basis: z.enum(['FLAT', 'BODY', 'GARMENT_CIRCUMFERENCE']),
    rows: z.array(z.strictObject({ sizeLabel: text, measurements: record })),
  }),
  response: z.looseObject({
    chartId: id,
  }),
  errors: ['VALIDATION_FAILED', 'RESOURCE_NOT_FOUND'],
});

/** Create a category; `vatClass` defaults to STANDARD. */
export const createCategory = operation({
  id: 'createCategory',
  method: 'POST',
  path: '/categories',
  stage: 'A',
  module: 'catalogue',
  auth: { kind: 'staff', permission: 'catalogue.edit' },
  idempotencyKey: true,
  success: 201,
  body: z.strictObject({
    parentId: id.optional(),
    key: text,
    name: text,
    vatClass: text.optional(),
  }),
  response: z.looseObject({
    categoryId: id,
  }),
  errors: ['VALIDATION_FAILED', 'CONFLICT_DUPLICATE'],
});

/** Rename, move or change the VAT class of a category. */
export const updateCategory = operation({
  id: 'updateCategory',
  method: 'PATCH',
  path: '/categories/{categoryId}',
  stage: 'A',
  module: 'catalogue',
  auth: { kind: 'staff', permission: 'catalogue.edit' },
  idempotencyKey: true,
  success: 200,
  body: z.strictObject({
    parentId: id.nullable().optional(),
    name: text.optional(),
    vatClass: text.optional(),
  }),
  response: z.looseObject({
    categoryId: id,
  }),
  errors: ['VALIDATION_FAILED', 'RESOURCE_NOT_FOUND'],
});

/** Bulk CSV import as a job. Always run with `dryRun` true first; errors list the row and nothing is written. Idempotent by SKU. */
export const createCatalogueImport = operation({
  id: 'createCatalogueImport',
  method: 'POST',
  path: '/catalogue-imports',
  stage: 'A',
  module: 'catalogue',
  auth: { kind: 'staff', permission: 'catalogue.edit' },
  idempotencyKey: true,
  success: 202,
  body: z.strictObject({
    fileAssetId: id.optional(),
    dryRun: z.boolean(),
    csv: text.optional(),
  }),
  response: z.looseObject({
    importId: id,
    status: z.enum(['QUEUED']),
  }),
  errors: ['VALIDATION_FAILED'],
});

/** Job status and row-level errors. */
export const getCatalogueImport = operation({
  id: 'getCatalogueImport',
  method: 'GET',
  path: '/catalogue-imports/{importId}',
  stage: 'A',
  module: 'catalogue',
  auth: { kind: 'staff', permission: 'catalogue.edit' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    importId: id,
    status: z.enum(['QUEUED', 'RUNNING', 'DONE', 'FAILED']),
    rowCount: z.int(),
    errorCount: z.int(),
    errors: z.array(z.looseObject({ row: z.int(), field: z.string(), code: z.string(), detail: z.string() })),
    dryRun: z.boolean(),
    appliedCount: z.int(),
  }),
  errors: ['RESOURCE_NOT_FOUND'],
});

/** Price history, including scheduled rows. History is immutable. */
export const listPrices = operation({
  id: 'listPrices',
  method: 'GET',
  path: '/product-colours/{variantId}/prices',
  stage: '0',
  module: 'pricing',
  auth: { kind: 'staff', permission: 'pricing.edit' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    items: z.array(
      z.looseObject({
        priceId: id,
        price: money,
        compareAt: money.nullable(),
        validFrom: timestamp,
        validTo: timestamp.nullable(),
        createdBy: z.string(),
      }),
    ),
    unitCost: money.nullable(),
  }),
  errors: ['RESOURCE_NOT_FOUND'],
});

/** Add a price row (never edits history). Whole birr when `PRICE_MUST_BE_WHOLE_BIRR` is true; periods never overlap. A price below landed cost plus the floor returns 202 and creates an approval (BR-PRC-004). A compare-at value must exceed the price and have been live for the minimum period (PRC-006). A future `validFrom` schedules the change (PRC-007). */
export const setPrice = operation({
  id: 'setPrice',
  method: 'PUT',
  path: '/product-colours/{variantId}/prices',
  stage: '0',
  module: 'pricing',
  auth: { kind: 'staff', permission: 'pricing.edit' },
  idempotencyKey: true,
  success: 200,
  body: z.strictObject({
    price: money,
    compareAt: money.optional(),
    validFrom: timestamp.optional(),
    validTo: timestamp.optional(),
  }),
  response: z.looseObject({
    priceId: id.nullable(),
    stateCode: z.enum(['APPROVAL_REQUIRED']).nullable(),
  }),
  errors: ['APPROVAL_REQUIRED', 'VALIDATION_FAILED', 'RESOURCE_NOT_FOUND'],
});

/** VAT rates per class with validity dates. */
export const listVatRates = operation({
  id: 'listVatRates',
  method: 'GET',
  path: '/vat-rates',
  stage: '0',
  module: 'pricing',
  auth: { kind: 'staff', permission: 'admin.config' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    items: z.array(
      z.looseObject({ vatClass: z.string(), rateBps: z.int(), validFrom: z.string(), validTo: z.string().nullable() }),
    ),
  }),
  errors: [],
});

/** Add a rate for a class from a date. Orders before the date keep the old rate. */
export const createVatRate = operation({
  id: 'createVatRate',
  method: 'POST',
  path: '/vat-rates',
  stage: '0',
  module: 'pricing',
  auth: { kind: 'staff', permission: 'admin.config' },
  idempotencyKey: true,
  success: 201,
  body: z.strictObject({
    vatClass: text,
    rateBps: z.int(),
    validFrom: text,
  }),
  response: z.looseObject({
    vatClass: z.string(),
    validFrom: z.string(),
  }),
  errors: ['VALIDATION_FAILED', 'CONFLICT_DUPLICATE'],
});

/** Stock by offer and location with every bucket. Read access follows `inventory.adjust`; everyone else uses availability flags. */
export const listStockLevels = operation({
  id: 'listStockLevels',
  method: 'GET',
  path: '/stock-levels',
  stage: '0',
  module: 'inventory',
  auth: { kind: 'staff', permission: 'inventory.adjust' },
  idempotencyKey: false,
  success: 200,
  query: z.strictObject({
    locationId: id.optional(),
    offerId: id.optional(),
    variantId: id.optional(),
    lowStock: z.stringbool().optional(),
    cursor: z.string().optional(),
    limit: limit.optional(),
    q: z.string().optional(),
    sort: sortBy('title', 'available', 'reserved', 'allocated').optional(),
  }),
  response: z.looseObject({
    items: z.array(
      z.looseObject({
        offerId: id,
        variantId: id,
        title: z.string(),
        brand: z.string(),
        sizeLabel: z.string(),
        sku: z.string(),
        image: z.string().nullable(),
        binCode: z.string().nullable(),
        locationId: id,
        available: z.int(),
        reserved: z.int(),
        allocated: z.int(),
        inQc: z.int(),
        bGrade: z.int(),
        quarantined: z.int(),
        loaned: z.int(),
        returnedPending: z.int(),
        safetyStock: z.int(),
        unitCost: money.nullable(),
      }),
    ),
    nextCursor: z.string().nullable(),
  }),
  errors: [],
});

/** The append-only movement ledger behind the levels. */
export const listStockMovements = operation({
  id: 'listStockMovements',
  method: 'GET',
  path: '/stock-movements',
  stage: '0',
  module: 'inventory',
  auth: { kind: 'staff', permission: 'inventory.adjust' },
  idempotencyKey: false,
  success: 200,
  query: z.strictObject({
    offerId: id.optional(),
    locationId: id.optional(),
    movementType: z.string().optional(),
    from: timestamp.optional(),
    to: timestamp.optional(),
    cursor: z.string().optional(),
    limit: limit.optional(),
  }),
  response: z.looseObject({
    items: z.array(
      z.looseObject({
        movementId: id,
        occurredAt: timestamp,
        offerId: id,
        title: z.string(),
        brand: z.string(),
        image: z.string().nullable(),
        sizeLabel: z.string(),
        sku: z.string(),
        locationId: id,
        movementType: z.string(),
        quantity: z.int(),
        fromBucket: z.string().nullable(),
        toBucket: z.string().nullable(),
        reasonCode: z.string().nullable(),
        actorId: id.nullable(),
        actorName: z.string(),
      }),
    ),
    nextCursor: z.string().nullable(),
  }),
  errors: [],
});

/** Adjust a bucket with a reason code. Above `STOCK_ADJUST_APPROVAL_QTY` it waits for approval; write-offs always do (approve permission `inventory.writeoff.approve`). */
export const createStockAdjustment = operation({
  id: 'createStockAdjustment',
  method: 'POST',
  path: '/stock-adjustments',
  stage: 'A',
  module: 'inventory',
  auth: { kind: 'staff', permission: 'inventory.adjust' },
  idempotencyKey: true,
  success: 201,
  body: z.strictObject({
    offerId: id,
    locationId: id,
    bucket: text,
    delta: z.int(),
    reasonCode: text,
    note: text.optional(),
  }),
  response: z.looseObject({
    movementId: id.nullable(),
    stateCode: z.enum(['APPROVAL_REQUIRED']).nullable(),
  }),
  errors: ['APPROVAL_REQUIRED', 'VALIDATION_FAILED', 'STOCK_INSUFFICIENT'],
});

/** Move creator samples to `loaned`. Overdue loans are flagged daily. */
export const createSampleLoan = operation({
  id: 'createSampleLoan',
  method: 'POST',
  path: '/sample-loans',
  stage: 'A',
  module: 'inventory',
  auth: { kind: 'staff', permission: 'inventory.adjust' },
  idempotencyKey: true,
  success: 201,
  body: z.strictObject({
    offerId: id,
    locationId: id,
    quantity: z.int(),
    creatorId: id,
    dueOn: text,
  }),
  response: z.looseObject({
    loanId: id,
  }),
  errors: ['STOCK_INSUFFICIENT', 'VALIDATION_FAILED'],
});

/** Move a loan back to available. */
export const returnSampleLoan = operation({
  id: 'returnSampleLoan',
  method: 'POST',
  path: '/sample-loans/{loanId}/returns',
  stage: 'A',
  module: 'inventory',
  auth: { kind: 'staff', permission: 'inventory.adjust' },
  idempotencyKey: true,
  success: 200,
  body: z.strictObject({
    quantity: z.int(),
  }),
  response: z.looseObject({
    loanId: id,
    status: z.enum(['OPEN', 'RETURNED']),
  }),
  errors: ['RESOURCE_NOT_FOUND', 'VALIDATION_FAILED'],
});

/** Exceptions raised by the nightly job that compares levels with movements, and low-stock alerts (INV-009). */
export const listInventoryExceptions = operation({
  id: 'listInventoryExceptions',
  method: 'GET',
  path: '/inventory-exceptions',
  stage: 'A',
  module: 'inventory',
  auth: { kind: 'staff', permission: 'inventory.adjust' },
  idempotencyKey: false,
  success: 200,
  query: z.strictObject({
    kind: z.enum(['LEVEL_DRIFT', 'LOW_STOCK', 'OUT_OF_STOCK', 'LOAN_OVERDUE']).optional(),
    cursor: z.string().optional(),
    limit: limit.optional(),
  }),
  response: z.looseObject({
    items: z.array(
      z.looseObject({
        exceptionId: id,
        kind: z.string(),
        offerId: id,
        title: z.string(),
        sizeLabel: z.string(),
        sku: z.string(),
        locationId: id,
        detail: z.string(),
        raisedAt: timestamp,
      }),
    ),
    nextCursor: z.string().nullable(),
  }),
  errors: [],
});
