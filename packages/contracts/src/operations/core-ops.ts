import { z } from 'zod';
import { id, limit, money, picture, record, text, timestamp } from '../fields.ts';
import { operation } from '../operation.ts';
import * as shapes from '../shapes.ts';

/** Create a creator record in status PROSPECT. Adults only; the adult confirmation is recorded with a date and the evidence reference. */
export const createCreator = operation({
  id: 'createCreator',
  method: 'POST',
  path: '/creators',
  stage: 'A',
  module: 'creators',
  auth: { kind: 'staff', permission: 'creators.manage' },
  idempotencyKey: true,
  success: 201,
  body: z.strictObject({
    displayName: text,
    handle: text,
    bio: text.optional(),
    links: z.array(record).optional(),
    adultConfirmedOn: text,
    contactPhone: text.optional(),
  }),
  response: z.looseObject({
    creatorId: id,
    handle: z.string(),
    status: z.enum(['PROSPECT']),
  }),
  errors: ['VALIDATION_FAILED', 'CONFLICT_DUPLICATE'],
});

/** Creators by status, including private fields. */
export const listStaffCreators = operation({
  id: 'listStaffCreators',
  method: 'GET',
  path: '/staff/creators',
  stage: 'A',
  module: 'creators',
  auth: { kind: 'staff', permission: 'creators.manage' },
  idempotencyKey: false,
  success: 200,
  query: z.strictObject({
    status: z.enum(['PROSPECT', 'ONBOARDING', 'ACTIVE', 'PAUSED', 'TERMINATED']).optional(),
    cursor: z.string().optional(),
    limit: limit.optional(),
  }),
  response: z.looseObject({
    items: z.array(
      z.looseObject({
        creatorId: id,
        handle: z.string(),
        displayName: z.string(),
        avatarUrl: z.string().nullable(),
        status: z.string(),
        lookCount: z.int(),
        publishedLookCount: z.int(),
        licenceStatus: z.enum(['VALID', 'EXPIRED', 'NONE']),
        verificationStatus: z.string().nullable(),
      }),
    ),
    nextCursor: z.string().nullable(),
  }),
  errors: [],
});

/** Edit profile fields. */
export const updateCreator = operation({
  id: 'updateCreator',
  method: 'PATCH',
  path: '/creators/{creatorId}',
  stage: 'A',
  module: 'creators',
  auth: { kind: 'staff', permission: 'creators.manage' },
  idempotencyKey: true,
  success: 200,
  body: z.strictObject({
    displayName: text.optional(),
    bio: text.optional(),
    links: z.array(record).optional(),
  }),
  response: z.looseObject({
    creatorId: id,
  }),
  errors: ['VALIDATION_FAILED', 'CREATOR_NOT_FOUND'],
});

/** Move along machine 13. Termination hides every look of the creator. */
export const transitionCreator = operation({
  id: 'transitionCreator',
  method: 'POST',
  path: '/creators/{creatorId}/transitions',
  stage: 'A',
  module: 'creators',
  auth: { kind: 'staff', permission: 'creators.manage' },
  idempotencyKey: true,
  success: 200,
  body: z.strictObject({
    to: z.enum(['ONBOARDING', 'ACTIVE', 'PAUSED', 'TERMINATED']),
    note: text.optional(),
  }),
  response: z.looseObject({
    creatorId: id,
    status: z.string(),
  }),
  errors: ['STATE_INVALID_TRANSITION', 'CREATOR_NOT_FOUND'],
});

/** Record a content licence: what, where, how long, territory and exclusivity. A look can publish only while a licence covers its photos. */
export const createContentLicence = operation({
  id: 'createContentLicence',
  method: 'POST',
  path: '/creators/{creatorId}/licences',
  stage: 'A',
  module: 'creators',
  auth: { kind: 'staff', permission: 'creators.manage' },
  idempotencyKey: true,
  success: 201,
  body: z.strictObject({
    scope: text,
    channels: z.array(z.string()),
    startsOn: text,
    endsOn: text.optional(),
    territory: text,
    exclusive: z.boolean(),
    documentAssetId: id.optional(),
  }),
  response: z.looseObject({
    licenceId: id,
  }),
  errors: ['VALIDATION_FAILED', 'CREATOR_NOT_FOUND'],
});

/** Assemble a look from approved photos and exact items. Items are `variantId` plus `offerId`; a look needs at least one purchasable item to publish. */
export const createLook = operation({
  id: 'createLook',
  method: 'POST',
  path: '/looks',
  stage: 'A',
  module: 'creators',
  auth: { kind: 'staff', permission: 'creators.look.edit' },
  idempotencyKey: true,
  success: 201,
  body: z.strictObject({
    creatorId: id,
    title: text,
    description: text.optional(),
    photoAssetIds: z.array(id),
    items: z.array(z.strictObject({ variantId: id, offerId: id.optional() })),
    disclosureLabel: z.enum(['STYLED_BY_CREATOR', 'SPONSORED', 'GIFTED', 'OWN_PICK']),
  }),
  response: z.looseObject({
    lookId: id,
    status: z.enum(['DRAFT']),
  }),
  errors: ['LOOK_NO_PURCHASABLE_ITEM', 'MEDIA_PROVENANCE_REQUIRED', 'VALIDATION_FAILED', 'CREATOR_NOT_FOUND'],
});

/** Edit a look while it is not published. Editing a published look returns it to IN_REVIEW. */
export const updateLook = operation({
  id: 'updateLook',
  method: 'PATCH',
  path: '/looks/{lookId}',
  stage: 'A',
  module: 'creators',
  auth: { kind: 'staff', permission: 'creators.look.edit' },
  idempotencyKey: true,
  success: 200,
  body: z.strictObject({
    title: text.optional(),
    description: text.optional(),
    photoAssetIds: z.array(id).optional(),
    items: z.array(z.strictObject({ variantId: id, offerId: id.optional() })).optional(),
    disclosureLabel: text.optional(),
  }),
  response: z.looseObject({
    lookId: id,
    status: z.string(),
  }),
  errors: ['VALIDATION_FAILED', 'RESOURCE_NOT_FOUND'],
});

/** Looks by status including hidden ones. */
export const listStaffLooks = operation({
  id: 'listStaffLooks',
  method: 'GET',
  path: '/staff/looks',
  stage: 'A',
  module: 'creators',
  auth: { kind: 'staff', permission: 'creators.look.edit' },
  idempotencyKey: false,
  success: 200,
  query: z.strictObject({
    status: z
      .enum([
        'DRAFT',
        'IN_REVIEW',
        'AWAITING_CREATOR',
        'APPROVED',
        'SCHEDULED',
        'PUBLISHED',
        'UNPUBLISHED',
        'ARCHIVED',
        'REJECTED',
      ])
      .optional(),
    creatorId: id.optional(),
    cursor: z.string().optional(),
    limit: limit.optional(),
  }),
  response: z.looseObject({
    items: z.array(
      z.looseObject({
        lookId: id,
        title: z.string(),
        creatorId: id,
        creatorName: z.string(),
        coverUrl: z.string().nullable(),
        status: z.string(),
        visible: z.boolean(),
        itemCount: z.int(),
        updatedAt: timestamp,
      }),
    ),
    nextCursor: z.string().nullable(),
  }),
  errors: [],
});

/** Record the creator's approval of the final look (link click or a staff-recorded approval with date and channel). */
export const recordLookCreatorApproval = operation({
  id: 'recordLookCreatorApproval',
  method: 'POST',
  path: '/looks/{lookId}/creator-approvals',
  stage: 'A',
  module: 'creators',
  auth: { kind: 'staff', permission: 'creators.look.edit' },
  idempotencyKey: true,
  success: 200,
  body: z.strictObject({
    method: z.enum(['LINK', 'STAFF_RECORDED']),
    approvedOn: text,
    evidenceRef: text.optional(),
  }),
  response: z.looseObject({
    lookId: id,
    status: z.enum(['APPROVED']),
  }),
  errors: ['STATE_INVALID_TRANSITION', 'RESOURCE_NOT_FOUND'],
});

/** Publish now or schedule. Requires creator approval and a valid licence on the publication date; the look auto-hides when no item is available. */
export const publishLook = operation({
  id: 'publishLook',
  method: 'POST',
  path: '/looks/{lookId}/publication',
  stage: 'A',
  module: 'creators',
  auth: { kind: 'staff', permission: 'creators.look.publish' },
  idempotencyKey: true,
  success: 200,
  body: z.strictObject({
    publishAt: timestamp.optional(),
    action: z.enum(['PUBLISH', 'UNPUBLISH']).optional(),
  }),
  response: z.looseObject({
    lookId: id,
    status: z.string(),
  }),
  errors: ['LOOK_LICENCE_INVALID', 'LOOK_NO_PURCHASABLE_ITEM', 'STATE_INVALID_TRANSITION', 'RESOURCE_NOT_FOUND'],
});

/** Replace the creator's closet picks, in order. */
export const setCreatorCloset = operation({
  id: 'setCreatorCloset',
  method: 'PUT',
  path: '/creators/{creatorId}/closet',
  stage: 'A',
  module: 'creators',
  auth: { kind: 'staff', permission: 'creators.manage' },
  idempotencyKey: true,
  success: 200,
  body: z.strictObject({
    items: z.array(record),
  }),
  response: z.looseObject({
    creatorId: id,
    count: z.int(),
  }),
  errors: ['VALIDATION_FAILED', 'CREATOR_NOT_FOUND'],
});

/** Create a page in DRAFT. */
export const createPage = operation({
  id: 'createPage',
  method: 'POST',
  path: '/pages',
  stage: 'A',
  module: 'content',
  auth: { kind: 'staff', permission: 'content.edit' },
  idempotencyKey: true,
  success: 201,
  body: z.strictObject({
    pageType: z.enum(['HOME', 'LANDING', 'POLICY', 'HELP', 'SIZE_GUIDE']),
    slug: text,
    title: text,
    effectiveFrom: text.optional(),
  }),
  response: z.looseObject({
    pageId: id,
    version: z.int(),
    status: z.enum(['DRAFT']),
  }),
  errors: ['VALIDATION_FAILED', 'CONFLICT_DUPLICATE'],
});

/** Pages with latest version and status. */
export const listStaffPages = operation({
  id: 'listStaffPages',
  method: 'GET',
  path: '/staff/pages',
  stage: 'A',
  module: 'content',
  auth: { kind: 'staff', permission: 'content.edit' },
  idempotencyKey: false,
  success: 200,
  query: z.strictObject({
    pageType: z.string().optional(),
    status: z.enum(['DRAFT', 'SCHEDULED', 'PUBLISHED', 'UNPUBLISHED']).optional(),
    cursor: z.string().optional(),
    limit: limit.optional(),
  }),
  response: z.looseObject({
    items: z.array(
      z.looseObject({
        pageId: id,
        slug: z.string(),
        title: z.string(),
        pageType: z.string(),
        status: z.string(),
        version: z.int(),
        publishedVersion: z.int().nullable(),
        weightKb: z.int(),
        scheduledAt: timestamp.nullable(),
        updatedAt: timestamp,
      }),
    ),
    nextCursor: z.string().nullable(),
  }),
  errors: [],
});

/** Replace the ordered blocks of the draft version. Each payload is validated against its block type; rails store references only. The response warns when image weight exceeds the page budget. */
export const setPageBlocks = operation({
  id: 'setPageBlocks',
  method: 'PUT',
  path: '/pages/{pageId}/blocks',
  stage: 'A',
  module: 'content',
  auth: { kind: 'staff', permission: 'content.edit' },
  idempotencyKey: true,
  success: 200,
  body: z.strictObject({
    blocks: z.array(z.strictObject({ type: text, payload: record })),
  }),
  response: z.looseObject({
    pageId: id,
    version: z.int(),
    weightKb: z.int(),
    warnings: z.array(z.string()),
  }),
  errors: ['VALIDATION_FAILED', 'RESOURCE_NOT_FOUND'],
});

/** Signed preview link that shows drafts; it expires after `CONTENT_PREVIEW_TTL_MINUTES`. */
export const createPagePreview = operation({
  id: 'createPagePreview',
  method: 'POST',
  path: '/pages/{pageId}/previews',
  stage: 'A',
  module: 'content',
  auth: { kind: 'staff', permission: 'content.edit' },
  idempotencyKey: true,
  success: 201,
  response: z.looseObject({
    previewUrl: z.string(),
    expiresAt: timestamp,
  }),
  errors: ['RESOURCE_NOT_FOUND'],
});

/** Publish now or at a scheduled Africa/Addis_Ababa time (stored UTC). Policy pages need `effectiveFrom` and keep history. Publishing emits `content.published` and invalidates caches. */
export const publishPage = operation({
  id: 'publishPage',
  method: 'POST',
  path: '/pages/{pageId}/publication',
  stage: 'A',
  module: 'content',
  auth: { kind: 'staff', permission: 'content.publish' },
  idempotencyKey: true,
  success: 200,
  body: z.strictObject({
    action: z.enum(['PUBLISH', 'UNPUBLISH']),
    scheduledForLocal: text.optional(),
  }),
  response: z.looseObject({
    pageId: id,
    status: z.string(),
    publishedVersion: z.int().nullable(),
  }),
  errors: ['STATE_INVALID_TRANSITION', 'VALIDATION_FAILED', 'RESOURCE_NOT_FOUND'],
});

/** Assign content to a slot (homepage hero, category banner) with start, end and priority. */
export const setCampaignSlot = operation({
  id: 'setCampaignSlot',
  method: 'PUT',
  path: '/campaign-slots/{slotKey}',
  stage: 'A',
  module: 'content',
  auth: { kind: 'staff', permission: 'content.publish' },
  idempotencyKey: true,
  success: 200,
  body: z.strictObject({
    entries: z.array(
      z.strictObject({
        pageId: id.optional(),
        blockRef: text.optional(),
        startsAt: timestamp,
        endsAt: timestamp,
        priority: z.int(),
      }),
    ),
  }),
  response: z.looseObject({
    slotKey: z.string(),
    activeEntry: record.nullable(),
  }),
  errors: ['VALIDATION_FAILED'],
});

/** Cases by status, category, assignee and SLA. Free-text search covers only notes that contain no personal data. */
export const listSupportCases = operation({
  id: 'listSupportCases',
  method: 'GET',
  path: '/staff/support-cases',
  stage: 'A',
  module: 'support',
  auth: { kind: 'staff', permission: 'support.case' },
  idempotencyKey: false,
  success: 200,
  query: z.strictObject({
    status: z.enum(['OPEN', 'PENDING_CUSTOMER', 'PENDING_INTERNAL', 'RESOLVED', 'CLOSED']).optional(),
    category: z.string().optional(),
    assigneeId: id.optional(),
    sla: z.enum(['DUE_SOON', 'BREACHED']).optional(),
    orderNo: z.string().optional(),
    cursor: z.string().optional(),
    limit: limit.optional(),
  }),
  response: z.looseObject({
    items: z.array(
      z.looseObject({
        caseId: id,
        caseNo: z.string(),
        subject: z.string(),
        category: z.string(),
        priority: z.string(),
        status: z.string(),
        assigneeId: id.nullable(),
        assigneeName: z.string().nullable(),
        customerName: z.string(),
        customerPicture: picture,
        orderNo: z.string().nullable(),
        firstResponseDueAt: timestamp,
        firstRespondedAt: timestamp.nullable(),
        sla: z.enum(['ON_TIME', 'DUE_SOON', 'BREACHED', 'MET']),
        openedAt: timestamp,
      }),
    ),
    nextCursor: z.string().nullable(),
  }),
  errors: [],
});

/** One case with messages, notes (append-only) and linked order or return. Contact fields stay masked until revealed. */
export const getStaffSupportCase = operation({
  id: 'getStaffSupportCase',
  method: 'GET',
  path: '/staff/support-cases/{caseId}',
  stage: 'A',
  module: 'support',
  auth: { kind: 'staff', permission: 'support.case' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    caseId: id,
    status: z.string(),
    messages: z.array(
      z.looseObject({
        noteId: id,
        authorKind: z.string(),
        authorName: z.string(),
        body: z.string(),
        createdAt: timestamp,
      }),
    ),
    notes: z.array(
      z.looseObject({
        noteId: id,
        authorName: z.string(),
        body: z.string(),
        correctsNoteId: id.nullable(),
        createdAt: timestamp,
      }),
    ),
    orderId: id.nullable(),
    returnId: id.nullable(),
    privacyFlags: z.looseObject({ requestOpen: z.boolean(), legalHold: z.boolean() }),
    caseNo: z.string(),
    subject: z.string(),
    category: z.string(),
    priority: z.string(),
    customer: z.looseObject({
      customerId: id,
      name: z.string(),
      picture,
      phoneMasked: z.string(),
      orderCount: z.int(),
    }),
    orderNo: z.string().nullable(),
    assigneeId: id.nullable(),
    openedAt: timestamp,
    firstResponseDueAt: timestamp,
    sla: z.string(),
  }),
  errors: ['RESOURCE_NOT_FOUND'],
});

/** Change status, assignee or priority. */
export const updateSupportCase = operation({
  id: 'updateSupportCase',
  method: 'PATCH',
  path: '/staff/support-cases/{caseId}',
  stage: 'A',
  module: 'support',
  auth: { kind: 'staff', permission: 'support.case' },
  idempotencyKey: true,
  success: 200,
  body: z.strictObject({
    status: z.enum(['PENDING_CUSTOMER', 'PENDING_INTERNAL', 'RESOLVED', 'CLOSED']).optional(),
    assigneeId: id.optional(),
    priority: z.enum(['LOW', 'NORMAL', 'HIGH', 'URGENT']).optional(),
  }),
  response: z.looseObject({
    caseId: id,
    status: z.string(),
  }),
  errors: ['STATE_INVALID_TRANSITION', 'RESOURCE_NOT_FOUND'],
});

/** Append a note. Notes are never edited; a correction is a new note with `correctsNoteId`. */
export const addSupportNote = operation({
  id: 'addSupportNote',
  method: 'POST',
  path: '/staff/support-cases/{caseId}/notes',
  stage: 'A',
  module: 'support',
  auth: { kind: 'staff', permission: 'support.case' },
  idempotencyKey: true,
  success: 201,
  body: z.strictObject({
    body: text,
    correctsNoteId: id.optional(),
  }),
  response: z.looseObject({
    noteId: id,
  }),
  errors: ['VALIDATION_FAILED', 'RESOURCE_NOT_FOUND'],
});

/** Apply a versioned macro: sends the canned reply and runs its actions (a refund action creates a refund request, never a refund). */
export const applySupportMacro = operation({
  id: 'applySupportMacro',
  method: 'POST',
  path: '/staff/support-cases/{caseId}/macros',
  stage: 'A',
  module: 'support',
  auth: { kind: 'staff', permission: 'support.case' },
  idempotencyKey: true,
  success: 200,
  body: z.strictObject({
    macroKey: text,
    macroVersion: z.int(),
  }),
  response: z.looseObject({
    caseId: id,
    actions: z.array(z.looseObject({ action: z.string(), result: z.string() })),
  }),
  errors: ['VALIDATION_FAILED', 'RESOURCE_NOT_FOUND'],
});

/** Find a customer by order number or by phone (hash lookup). Results are masked; revealing a field needs `support.pii.reveal` and is audited. */
export const lookupCustomer = operation({
  id: 'lookupCustomer',
  method: 'POST',
  path: '/customer-lookups',
  stage: 'A',
  module: 'support',
  auth: { kind: 'staff', permission: 'support.case' },
  idempotencyKey: true,
  success: 200,
  body: z.strictObject({
    orderNo: text.optional(),
    phone: text.optional(),
  }),
  response: z.looseObject({
    matches: z.array(
      z.looseObject({ customerId: id, name: z.string(), picture, maskedPhone: z.string(), orderCount: z.int() }),
    ),
  }),
  errors: ['VALIDATION_FAILED'],
});

/** Read-only view of the account as the customer sees it, for at most `SUPPORT_VIEW_AS_MAX_MINUTES`. Blocked while a privacy request or legal hold bars it. */
export const startViewAsSession = operation({
  id: 'startViewAsSession',
  method: 'POST',
  path: '/view-as-sessions',
  stage: 'A',
  module: 'support',
  auth: { kind: 'staff', permission: 'support.view_as' },
  idempotencyKey: true,
  success: 201,
  body: z.strictObject({
    customerId: id,
    reason: text,
    caseId: id.optional(),
  }),
  response: z.looseObject({
    sessionId: id,
    expiresAt: timestamp,
    viewUrl: z.string(),
  }),
  errors: ['PRIVACY_REQUEST_ON_HOLD', 'VALIDATION_FAILED'],
});

/** Normalised zero-result queries with counts, newest and highest first. */
export const listZeroResultQueries = operation({
  id: 'listZeroResultQueries',
  method: 'GET',
  path: '/search-zero-results',
  stage: 'A',
  module: 'search',
  auth: { kind: 'staff', permission: 'search.synonyms.edit' },
  idempotencyKey: false,
  success: 200,
  query: z.strictObject({
    from: timestamp.optional(),
    cursor: z.string().optional(),
    limit: limit.optional(),
  }),
  response: z.looseObject({
    items: z.array(z.looseObject({ query: z.string(), count: z.int(), lastSeenAt: timestamp })),
    nextCursor: z.string().nullable(),
  }),
  errors: [],
});

/** Replace the synonym set. The change applies on the next index refresh. */
export const setSearchSynonyms = operation({
  id: 'setSearchSynonyms',
  method: 'PUT',
  path: '/search-synonyms',
  stage: 'A',
  module: 'search',
  auth: { kind: 'staff', permission: 'search.synonyms.edit' },
  idempotencyKey: true,
  success: 200,
  body: z.strictObject({
    groups: z.array(z.strictObject({ terms: z.array(text) })),
  }),
  response: z.looseObject({
    groupCount: z.int(),
  }),
  errors: ['VALIDATION_FAILED'],
});

/** Start a full rebuild into a new index and swap when complete. */
export const createSearchReindex = operation({
  id: 'createSearchReindex',
  method: 'POST',
  path: '/search-reindexes',
  stage: 'A',
  module: 'search',
  auth: { kind: 'staff', permission: 'search.reindex' },
  idempotencyKey: true,
  success: 202,
  response: z.looseObject({
    jobId: id,
    status: z.enum(['QUEUED']),
  }),
  errors: ['CONFLICT_DUPLICATE'],
});

/** Pre-aggregated dashboard: FUNNEL, SEARCH_QUALITY, STOCK_OUTS, DELIVERY_TIMES, RETURN_REASONS. No personal data. */
export const getDashboard = operation({
  id: 'getDashboard',
  method: 'GET',
  path: '/dashboards/{dashboardKey}',
  stage: 'A',
  module: 'analytics-events',
  auth: { kind: 'staff', permission: 'analytics.view' },
  idempotencyKey: false,
  success: 200,
  query: z.strictObject({
    fromLocalDate: z.string(),
    toLocalDate: z.string(),
  }),
  response: z.looseObject({
    dashboardKey: z.string(),
    series: z.array(
      z.looseObject({
        key: z.string(),
        label: z.string(),
        unit: z.enum(['COUNT', 'MONEY', 'BPS', 'MINUTES']),
        total: z.number(),
        previousTotal: z.number().nullable(),
        points: z.array(z.looseObject({ label: z.string(), value: z.number() })),
      }),
    ),
    generatedAt: timestamp,
  }),
  errors: ['VALIDATION_FAILED', 'RESOURCE_NOT_FOUND'],
});

/** Open tasks for this device's site, oldest due first. The expected quantity of count tasks is not included (blind counts). */
export const listWarehouseTasks = operation({
  id: 'listWarehouseTasks',
  method: 'GET',
  path: '/warehouse-tasks',
  stage: 'A',
  module: 'warehouse',
  auth: { kind: 'warehouse' },
  idempotencyKey: false,
  success: 200,
  query: z.strictObject({
    type: z.enum(['PICK', 'PACK', 'HANDOVER', 'RECEIVE', 'COUNT', 'RETURN', 'TRANSFER', 'PUT_AWAY']).optional(),
    cursor: z.string().optional(),
    limit: limit.optional(),
  }),
  response: z.looseObject({
    items: shapes.tasks,
    nextCursor: z.string().nullable(),
  }),
  errors: [],
});

/** Pull the next task; the task is locked so two people cannot take the same one. */
export const claimWarehouseTask = operation({
  id: 'claimWarehouseTask',
  method: 'POST',
  path: '/warehouse-tasks/claims',
  stage: 'A',
  module: 'warehouse',
  auth: { kind: 'warehouse' },
  idempotencyKey: true,
  success: 200,
  body: z.strictObject({
    type: text.optional(),
    taskId: id.optional(),
  }),
  response: z.looseObject({
    task: shapes.task.nullable(),
  }),
  errors: ['CONFLICT_DUPLICATE'],
});

/** Submit scans in order, one or many (offline replay). Each carries a client scan id, device id and client timestamp; the server adds its own timestamp. Replays of the same client id return the first result. */
export const createScans = operation({
  id: 'createScans',
  method: 'POST',
  path: '/scans',
  stage: 'A',
  module: 'warehouse',
  auth: { kind: 'warehouse' },
  idempotencyKey: true,
  success: 200,
  body: z.strictObject({
    scans: z.array(
      z.strictObject({
        clientScanId: id,
        taskId: id,
        code: text,
        scannedAt: timestamp,
        binCode: text.optional(),
        quantity: z.int().optional(),
        deviceId: text.optional(),
      }),
    ),
  }),
  response: z.looseObject({
    results: z.array(
      z.looseObject({
        clientScanId: id,
        result: z.enum(['OK', 'REJECTED', 'DUPLICATE']),
        errorCode: z.string().nullable(),
        message: z.string().nullable(),
      }),
    ),
  }),
  errors: ['WAREHOUSE_SCAN_UNKNOWN_ITEM', 'VALIDATION_FAILED'],
});

/** The signed-in warehouse user needs `warehouse.pick` on the device session. Close the pick step. A short pick or damaged item records an exception with a reason and creates an exception task. */
export const confirmPick = operation({
  id: 'confirmPick',
  method: 'POST',
  path: '/pick-confirmations',
  stage: 'A',
  module: 'warehouse',
  auth: { kind: 'warehouse' },
  idempotencyKey: true,
  success: 200,
  body: z.strictObject({
    taskId: id,
    exceptions: z.array(z.strictObject({ orderLineId: id, reasonCode: text, quantity: z.int() })).optional(),
  }),
  response: z.looseObject({
    taskId: id,
    status: z.enum(['DONE', 'EXCEPTION']),
  }),
  errors: ['STATE_INVALID_TRANSITION', 'RESOURCE_NOT_FOUND'],
});

/** The signed-in warehouse user needs `warehouse.pack` on the device session. Close the pack step once every item is scanned; the packing slip and parcel label become printable. */
export const confirmPack = operation({
  id: 'confirmPack',
  method: 'POST',
  path: '/pack-confirmations',
  stage: 'A',
  module: 'warehouse',
  auth: { kind: 'warehouse' },
  idempotencyKey: true,
  success: 200,
  body: z.strictObject({
    taskId: id,
    parcelWeightGrams: z.int().optional(),
  }),
  response: z.looseObject({
    taskId: id,
    parcelId: id,
    labelUrl: z.string(),
    parcelNo: z.string(),
  }),
  errors: ['STATE_INVALID_TRANSITION', 'RESOURCE_NOT_FOUND'],
});

/** The signed-in warehouse user needs `warehouse.pack` on the device session. Scan parcels handed to the delivery partner. Line status moves to SHIPPED only here; a delivery record and the one-time delivery code SMS follow. */
export const confirmHandover = operation({
  id: 'confirmHandover',
  method: 'POST',
  path: '/handover-confirmations',
  stage: 'A',
  module: 'warehouse',
  auth: { kind: 'warehouse' },
  idempotencyKey: true,
  success: 200,
  body: z.strictObject({
    partner: text,
    parcelIds: z.array(id),
    handedOverAt: timestamp.optional(),
  }),
  response: z.looseObject({
    deliveryIds: z.array(id),
  }),
  errors: ['STATE_INVALID_TRANSITION', 'RESOURCE_NOT_FOUND'],
});

/** The signed-in warehouse user needs `returns.inspect` on the device session. Record that a return parcel arrived and what was counted, blind of the claimed quantity. */
export const receiveReturn = operation({
  id: 'receiveReturn',
  method: 'POST',
  path: '/returns/{returnId}/receipts',
  stage: 'A',
  module: 'returns',
  auth: { kind: 'warehouse' },
  idempotencyKey: true,
  success: 200,
  body: z.strictObject({
    countedQuantity: z.int(),
    note: text.optional(),
  }),
  response: z.looseObject({
    returnId: id,
    status: z.string(),
  }),
  errors: ['STATE_INVALID_TRANSITION', 'RESOURCE_NOT_FOUND'],
});

/** The signed-in warehouse user needs `warehouse.count` on the device session. Submit blind count results for a location or item set. A variance beyond the threshold opens an approval for the adjustment; nothing adjusts stock directly. */
export const submitCycleCount = operation({
  id: 'submitCycleCount',
  method: 'POST',
  path: '/cycle-counts',
  stage: 'A',
  module: 'inventory',
  auth: { kind: 'warehouse' },
  idempotencyKey: true,
  success: 200,
  body: z.strictObject({
    clientCountId: id,
    taskId: id.optional(),
    counts: z.array(z.strictObject({ offerId: id, binCode: text.optional(), countedQuantity: z.int() })),
  }),
  response: z.looseObject({
    countId: id,
    variances: z.array(z.looseObject({ offerId: id, delta: z.int() })),
    stateCode: z.enum(['APPROVAL_REQUIRED']).nullable(),
    recount: z.boolean(),
  }),
  errors: ['VALIDATION_FAILED'],
});

/** Deliveries by status, partner and zone. */
export const listDeliveries = operation({
  id: 'listDeliveries',
  method: 'GET',
  path: '/deliveries',
  stage: 'A',
  module: 'delivery',
  auth: { kind: 'staff', permission: 'delivery.manage' },
  idempotencyKey: false,
  success: 200,
  query: z.strictObject({
    status: z.string().optional(),
    partner: z.string().optional(),
    zoneId: id.optional(),
    cursor: z.string().optional(),
    limit: limit.optional(),
  }),
  response: z.looseObject({
    items: z.array(
      z.looseObject({
        deliveryId: id,
        orderId: id,
        orderNo: z.string(),
        trackingNo: z.string(),
        partner: z.string(),
        status: z.string(),
        zoneKey: z.string(),
        subCity: z.string(),
        windowStart: timestamp,
        windowEnd: timestamp,
        attempts: z.int(),
        handedOverAt: timestamp.nullable(),
      }),
    ),
    nextCursor: z.string().nullable(),
  }),
  errors: [],
});

/** Manual scan when the partner has no API: IN_TRANSIT, OUT_FOR_DELIVERY, DELIVERED, FAILED_ATTEMPT. A failed attempt needs a reason; after `DELIVERY_MAX_ATTEMPTS` the parcel is marked for return. */
export const recordDeliveryEvent = operation({
  id: 'recordDeliveryEvent',
  method: 'POST',
  path: '/deliveries/{deliveryId}/events',
  stage: 'A',
  module: 'delivery',
  auth: { kind: 'staff', permission: 'delivery.manage' },
  idempotencyKey: true,
  success: 201,
  body: z.strictObject({
    event: z.enum(['IN_TRANSIT', 'OUT_FOR_DELIVERY', 'DELIVERED', 'FAILED_ATTEMPT']),
    reasonCode: text.optional(),
    occurredAt: timestamp.optional(),
  }),
  response: z.looseObject({
    deliveryId: id,
    status: z.string(),
  }),
  errors: ['STATE_INVALID_TRANSITION', 'RESOURCE_NOT_FOUND'],
});

/** Confirm delivery without the code. Needs a reason and an approval; audited. */
export const overrideDeliveryConfirmation = operation({
  id: 'overrideDeliveryConfirmation',
  method: 'POST',
  path: '/deliveries/{deliveryId}/confirmation-overrides',
  stage: '0',
  module: 'delivery',
  auth: { kind: 'staff', permission: 'delivery.manage' },
  idempotencyKey: true,
  success: 200,
  body: z.strictObject({
    reason: text,
  }),
  response: z.looseObject({
    deliveryId: id,
    status: z.string(),
    stateCode: z.enum(['APPROVAL_REQUIRED']).nullable(),
  }),
  errors: ['APPROVAL_REQUIRED', 'STATE_INVALID_TRANSITION', 'RESOURCE_NOT_FOUND'],
});

/** Zones with fee and polygon. */
export const listDeliveryZones = operation({
  id: 'listDeliveryZones',
  method: 'GET',
  path: '/delivery-zones',
  stage: 'A',
  module: 'delivery',
  auth: { kind: 'staff', permission: 'delivery.manage' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    items: z.array(
      z.looseObject({
        zoneId: id,
        key: z.string(),
        name: z.string(),
        fee: money,
        polygon: record,
        subCities: z.array(z.string()),
        cutoffLocalTime: z.string(),
        active: z.boolean(),
      }),
    ),
  }),
  errors: [],
});

/** Replace a zone's fee, polygon and cut-offs. Polygons may not overlap another active zone. */
export const setDeliveryZone = operation({
  id: 'setDeliveryZone',
  method: 'PUT',
  path: '/delivery-zones/{zoneId}',
  stage: 'A',
  module: 'delivery',
  auth: { kind: 'staff', permission: 'delivery.manage' },
  idempotencyKey: true,
  success: 200,
  body: z.strictObject({
    name: text,
    fee: money,
    polygon: record,
    cutoffLocalTime: text.optional(),
    active: z.boolean(),
    subCities: z.array(text).optional(),
  }),
  response: z.looseObject({
    zoneId: id,
  }),
  errors: ['VALIDATION_FAILED'],
});

/** On-time rate, first-attempt success, failed rate and damage rate per partner. */
export const listDeliveryScorecards = operation({
  id: 'listDeliveryScorecards',
  method: 'GET',
  path: '/delivery-partner-scorecards',
  stage: 'A',
  module: 'delivery',
  auth: { kind: 'staff', permission: 'delivery.manage' },
  idempotencyKey: false,
  success: 200,
  query: z.strictObject({
    fromLocalDate: z.string(),
    toLocalDate: z.string(),
  }),
  response: z.looseObject({
    items: z.array(
      z.looseObject({
        partner: z.string(),
        onTimeBps: z.int(),
        firstAttemptBps: z.int(),
        failedBps: z.int(),
        damageBps: z.int(),
        sampleSize: z.int(),
      }),
    ),
  }),
  errors: [],
});

/** The SMS link target: the customer picks a new window after a failed attempt. The link token is single use. */
export const createDeliveryReschedule = operation({
  id: 'createDeliveryReschedule',
  method: 'POST',
  path: '/delivery-reschedules',
  stage: 'A',
  module: 'delivery',
  auth: { kind: 'public' },
  idempotencyKey: true,
  success: 200,
  body: z.strictObject({
    token: text,
    windowStart: timestamp,
    windowEnd: timestamp,
  }),
  response: z.looseObject({
    deliveryId: id,
    windowStart: timestamp,
    windowEnd: timestamp,
  }),
  errors: ['VALIDATION_FAILED', 'DELIVERY_CODE_INVALID'],
});

/** Chapa callback. The raw body is stored (whitelisted fields only), deduplicated by provider and event id, and always followed by a verify call before any state changes. Answers 200 once persisted, even for a duplicate. */
export const receiveChapaWebhook = operation({
  id: 'receiveChapaWebhook',
  method: 'POST',
  path: '/webhooks/payments/chapa',
  stage: '0',
  module: 'payments',
  auth: { kind: 'webhook' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    received: z.boolean(),
  }),
  errors: ['VALIDATION_FAILED'],
});

/** Second payment provider callback with a signature; same persistence, deduplication and verification as Chapa. */
export const receiveProviderWebhook = operation({
  id: 'receiveProviderWebhook',
  method: 'POST',
  path: '/webhooks/payments/{provider}',
  stage: 'B',
  module: 'payments',
  auth: { kind: 'webhook' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    received: z.boolean(),
  }),
  errors: ['VALIDATION_FAILED'],
});

/** Delivery partner status event, normalised to the delivery event list. Offered only when the partner has an API. */
export const receiveDeliveryWebhook = operation({
  id: 'receiveDeliveryWebhook',
  method: 'POST',
  path: '/webhooks/delivery/{partner}',
  stage: 'A',
  module: 'delivery',
  auth: { kind: 'webhook' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    received: z.boolean(),
  }),
  errors: ['VALIDATION_FAILED'],
});

/** Fiscal provider registration result. Offered only when the provider has an API; updates the document by its idempotent key. */
export const receiveFiscalWebhook = operation({
  id: 'receiveFiscalWebhook',
  method: 'POST',
  path: '/webhooks/fiscal/{provider}',
  stage: 'A',
  module: 'invoicing',
  auth: { kind: 'webhook' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    received: z.boolean(),
  }),
  errors: ['VALIDATION_FAILED'],
});

/** Process liveness. Internal network only, never public. */
export const getHealthLive = operation({
  id: 'getHealthLive',
  method: 'GET',
  path: '/health/live',
  stage: '0',
  module: 'config',
  auth: { kind: 'webhook' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    status: z.enum(['OK']),
  }),
  errors: [],
});

/** Readiness: database, Redis and secret store reachable. Internal only. */
export const getHealthReady = operation({
  id: 'getHealthReady',
  method: 'GET',
  path: '/health/ready',
  stage: '0',
  module: 'config',
  auth: { kind: 'webhook' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    status: z.enum(['OK', 'DEGRADED']),
    checks: z.array(z.looseObject({ name: z.string(), ok: z.boolean() })),
  }),
  errors: ['SYSTEM_MAINTENANCE'],
});
