import { z } from 'zod';
import { id, limit, money, picture, record, sortBy, text, timestamp } from '../fields.ts';
import { operation } from '../operation.ts';
import * as shapes from '../shapes.ts';

/** Record a manual purchase: seller (free text), order reference, date, lines and the exchange rate in micro-units. Cost in santim is `round_half_up(quantity x unitPriceForeignMinor x rate / 1,000,000)` per line (PUR-001). */
export const createPurchase = operation({
  id: 'createPurchase',
  method: 'POST',
  path: '/purchases',
  stage: 'A',
  module: 'purchasing',
  auth: { kind: 'staff', permission: 'purchasing.manage' },
  idempotencyKey: true,
  success: 201,
  body: z.strictObject({
    seller: text,
    sellerOrderRef: text.optional(),
    foreignCurrency: text,
    exchangeRateMicro: z.int(),
    paymentMethodNote: text.optional(),
    orderedOn: text.optional(),
    lines: z.array(
      z.strictObject({
        variantId: id.optional(),
        freeDescription: text.optional(),
        offerId: id.optional(),
        sizeRun: text.optional(),
        quantity: z.int(),
        unitPriceForeignMinor: z.int(),
      }),
    ),
  }),
  response: z.looseObject({
    purchaseId: id,
    reference: z.string(),
    status: z.enum(['PLANNED']),
    costEtb: money,
  }),
  errors: ['VALIDATION_FAILED'],
});

/** Purchases with status. */
export const listPurchases = operation({
  id: 'listPurchases',
  method: 'GET',
  path: '/purchases',
  stage: 'A',
  module: 'purchasing',
  auth: { kind: 'staff', permission: 'purchasing.manage' },
  idempotencyKey: false,
  success: 200,
  query: z.strictObject({
    status: z
      .enum([
        'PLANNED',
        'ORDERED',
        'PAID',
        'DISPATCHED_BY_SELLER',
        'IN_TRANSIT',
        'ARRIVED',
        'PARTIALLY_RECEIVED',
        'RECEIVED',
        'CLOSED',
        'CANCELLED',
        'DISPUTED',
      ])
      .optional(),
    cursor: z.string().optional(),
    limit: limit.optional(),
  }),
  response: z.looseObject({
    items: z.array(
      z.looseObject({
        purchaseId: id,
        reference: z.string(),
        seller: z.string(),
        status: z.string(),
        orderedOn: z.string().nullable(),
        lineCount: z.int(),
        unitCount: z.int(),
        costEtb: money,
      }),
    ),
    nextCursor: z.string().nullable(),
  }),
  errors: [],
});

/** One purchase with lines, attachments, parcels, claims and allocated costs. */
export const getPurchase = operation({
  id: 'getPurchase',
  method: 'GET',
  path: '/purchases/{purchaseId}',
  stage: 'A',
  module: 'purchasing',
  auth: { kind: 'staff', permission: 'purchasing.manage' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    purchaseId: id,
    reference: z.string(),
    status: z.string(),
    seller: z.string(),
    lines: z.array(
      z.looseObject({
        purchaseLineId: id,
        description: z.string(),
        sizeLabel: z.string().nullable(),
        offerId: id.nullable(),
        image: z.string().nullable(),
        quantity: z.int(),
        receivedQuantity: z.int(),
        unitPriceForeignMinor: z.int(),
        unitCostEtb: money,
      }),
    ),
    attachments: z.array(
      z.looseObject({
        attachmentId: id,
        attachmentType: z.string(),
        fileName: z.string(),
        status: z.string(),
        createdAt: timestamp,
      }),
    ),
    parcels: z.array(
      z.looseObject({
        parcelId: id,
        carrier: z.string(),
        trackingRef: z.string().nullable(),
        status: z.string(),
        expectedOn: z.string().nullable(),
      }),
    ),
    claims: z.array(
      z.looseObject({
        claimId: id,
        claimType: z.string(),
        quantity: z.int(),
        expectedRemedy: z.string(),
        status: z.string(),
        createdAt: timestamp,
      }),
    ),
    foreignCurrency: z.string(),
    exchangeRateMicro: z.int(),
    orderedOn: z.string().nullable(),
    sellerOrderRef: z.string().nullable(),
    paymentMethodNote: z.string().nullable(),
    costEtb: money,
    history: z.array(
      z.looseObject({ status: z.string(), occurredAt: timestamp, actorName: z.string(), note: z.string().nullable() }),
    ),
  }),
  errors: ['RESOURCE_NOT_FOUND'],
});

/** Edit header fields and lines while the purchase is PLANNED or ORDERED. */
export const updatePurchase = operation({
  id: 'updatePurchase',
  method: 'PATCH',
  path: '/purchases/{purchaseId}',
  stage: 'A',
  module: 'purchasing',
  auth: { kind: 'staff', permission: 'purchasing.manage' },
  idempotencyKey: true,
  success: 200,
  body: z.strictObject({
    seller: text.optional(),
    sellerOrderRef: text.optional(),
    exchangeRateMicro: z.int().optional(),
    paymentMethodNote: text.optional(),
    lines: z
      .array(
        z.strictObject({
          variantId: id.optional(),
          freeDescription: text.optional(),
          offerId: id.optional(),
          sizeRun: text.optional(),
          quantity: z.int(),
          unitPriceForeignMinor: z.int(),
        }),
      )
      .optional(),
  }),
  response: z.looseObject({
    purchaseId: id,
    costEtb: money,
  }),
  errors: ['STATE_INVALID_TRANSITION', 'VALIDATION_FAILED', 'RESOURCE_NOT_FOUND'],
});

/** Move along the purchase machine (STATE_MACHINES.md section 10). Illegal moves return `STATE_INVALID_TRANSITION`. */
export const transitionPurchase = operation({
  id: 'transitionPurchase',
  method: 'POST',
  path: '/purchases/{purchaseId}/transitions',
  stage: 'A',
  module: 'purchasing',
  auth: { kind: 'staff', permission: 'purchasing.manage' },
  idempotencyKey: true,
  success: 200,
  body: z.strictObject({
    to: z.enum(['ORDERED', 'PAID', 'DISPATCHED_BY_SELLER', 'IN_TRANSIT', 'ARRIVED', 'CLOSED', 'CANCELLED', 'DISPUTED']),
    note: text.optional(),
  }),
  response: z.looseObject({
    purchaseId: id,
    status: z.string(),
  }),
  errors: ['STATE_INVALID_TRANSITION', 'RESOURCE_NOT_FOUND'],
});

/** Reserve a private upload for an invoice photo, chat screenshot, payment proof or packing list. Bytes go straight to the private bucket through the `ObjectStore` seam; the attachment is readable only with `purchasing.manage`. */
export const createPurchaseAttachment = operation({
  id: 'createPurchaseAttachment',
  method: 'POST',
  path: '/purchases/{purchaseId}/attachments',
  stage: 'A',
  module: 'purchasing',
  auth: { kind: 'staff', permission: 'purchasing.manage' },
  idempotencyKey: true,
  success: 201,
  body: z.strictObject({
    attachmentType: z.enum(['INVOICE_PHOTO', 'CHAT_SCREENSHOT', 'PAYMENT_PROOF', 'PACKING_LIST', 'OTHER']),
    fileName: text,
    mimeType: text,
    bytes: z.int(),
    sha256: text,
  }),
  response: z.looseObject({
    attachmentId: id,
    uploadUrl: z.string(),
    uploadHeaders: record,
    expiresAt: timestamp,
  }),
  errors: ['MEDIA_TYPE_UNSUPPORTED', 'VALIDATION_FAILED', 'RESOURCE_NOT_FOUND'],
});

/** Confirm the upload; the server verifies size and hash. */
export const completePurchaseAttachment = operation({
  id: 'completePurchaseAttachment',
  method: 'POST',
  path: '/purchases/{purchaseId}/attachments/{attachmentId}/completion',
  stage: 'A',
  module: 'purchasing',
  auth: { kind: 'staff', permission: 'purchasing.manage' },
  idempotencyKey: true,
  success: 200,
  response: z.looseObject({
    attachmentId: id,
    status: z.enum(['READY']),
  }),
  errors: ['VALIDATION_FAILED', 'RESOURCE_NOT_FOUND'],
});

/** Record a parcel from a carrier or forwarder. One purchase can have many parcels and a parcel can hold several purchases. */
export const createInboundParcel = operation({
  id: 'createInboundParcel',
  method: 'POST',
  path: '/inbound-parcels',
  stage: 'A',
  module: 'purchasing',
  auth: { kind: 'staff', permission: 'purchasing.manage' },
  idempotencyKey: true,
  success: 201,
  body: z.strictObject({
    carrier: text,
    trackingRef: text.optional(),
    weightGrams: z.int().optional(),
    volumeCm3: z.int().optional(),
    declaredValueMinor: z.int().optional(),
    expectedOn: text.optional(),
    purchaseIds: z.array(id),
  }),
  response: z.looseObject({
    parcelId: id,
    status: z.enum(['EXPECTED']),
  }),
  errors: ['VALIDATION_FAILED', 'RESOURCE_NOT_FOUND'],
});

/** Parcels with status and cleared state. */
export const listInboundParcels = operation({
  id: 'listInboundParcels',
  method: 'GET',
  path: '/inbound-parcels',
  stage: 'A',
  module: 'purchasing',
  auth: { kind: 'staff', permission: 'purchasing.manage' },
  idempotencyKey: false,
  success: 200,
  query: z.strictObject({
    status: z.enum(['EXPECTED', 'ARRIVED', 'CLEARED', 'RECEIVED']).optional(),
    cursor: z.string().optional(),
    limit: limit.optional(),
  }),
  response: z.looseObject({
    items: z.array(
      z.looseObject({
        parcelId: id,
        parcelNo: z.string(),
        carrier: z.string(),
        trackingRef: z.string().nullable(),
        status: z.string(),
        expectedOn: z.string().nullable(),
        purchaseCount: z.int(),
        weightGrams: z.int().nullable(),
        costTotal: money,
        finalised: z.boolean(),
      }),
    ),
    nextCursor: z.string().nullable(),
  }),
  errors: [],
});

/** A parcel with its purchases, typed costs and allocations. */
export const getInboundParcel = operation({
  id: 'getInboundParcel',
  method: 'GET',
  path: '/inbound-parcels/{parcelId}',
  stage: 'A',
  module: 'purchasing',
  auth: { kind: 'staff', permission: 'purchasing.manage' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    parcelId: id,
    status: z.string(),
    purchases: z.array(
      z.looseObject({ purchaseId: id, reference: z.string(), seller: z.string(), status: z.string(), costEtb: money }),
    ),
    costs: z.array(
      z.looseObject({
        costId: id,
        costType: z.string(),
        amount: money,
        allocationBasis: z.string(),
        finalised: z.boolean(),
      }),
    ),
    allocations: z.array(
      z.looseObject({
        purchaseLineId: id,
        description: z.string(),
        quantity: z.int(),
        goodsCost: money,
        allocated: money,
        unitCost: money,
      }),
    ),
    parcelNo: z.string(),
    carrier: z.string(),
    trackingRef: z.string().nullable(),
    weightGrams: z.int().nullable(),
    volumeCm3: z.int().nullable(),
    expectedOn: z.string().nullable(),
    finalised: z.boolean(),
  }),
  errors: ['RESOURCE_NOT_FOUND'],
});

/** Update tracking, weights, status (EXPECTED, ARRIVED, CLEARED). */
export const updateInboundParcel = operation({
  id: 'updateInboundParcel',
  method: 'PATCH',
  path: '/inbound-parcels/{parcelId}',
  stage: 'A',
  module: 'purchasing',
  auth: { kind: 'staff', permission: 'purchasing.manage' },
  idempotencyKey: true,
  success: 200,
  body: z.strictObject({
    trackingRef: text.optional(),
    weightGrams: z.int().optional(),
    volumeCm3: z.int().optional(),
    status: z.enum(['ARRIVED', 'CLEARED']).optional(),
  }),
  response: z.looseObject({
    parcelId: id,
    status: z.string(),
  }),
  errors: ['STATE_INVALID_TRANSITION', 'RESOURCE_NOT_FOUND'],
});

/** Add a typed inbound cost and allocate it across the parcel's lines by value, weight, volume or quantity. Allocation conserves the amount exactly (largest remainder). */
export const addInboundCost = operation({
  id: 'addInboundCost',
  method: 'POST',
  path: '/inbound-parcels/{parcelId}/costs',
  stage: 'A',
  module: 'purchasing',
  auth: { kind: 'staff', permission: 'purchasing.manage' },
  idempotencyKey: true,
  success: 201,
  body: z.strictObject({
    costType: z.enum(['FREIGHT', 'INSURANCE', 'DUTY', 'SURTAX', 'CLEARING', 'HANDLING', 'BANK_CHARGES']),
    amount: money,
    allocationBasis: z.enum(['VALUE', 'WEIGHT', 'VOLUME', 'QUANTITY']),
  }),
  response: z.looseObject({
    costId: id,
    allocations: z.array(z.looseObject({ purchaseLineId: id, amount: money })),
  }),
  errors: ['STATE_INVALID_TRANSITION', 'VALIDATION_FAILED', 'RESOURCE_NOT_FOUND'],
});

/** Finalise landed cost after the parcel is cleared and the last cost is entered. Sets the unit cost on each batch, recalculates weighted average cost, posts to the ledger and publishes `landed_cost.finalised`. */
export const finaliseLandedCost = operation({
  id: 'finaliseLandedCost',
  method: 'POST',
  path: '/inbound-parcels/{parcelId}/landed-cost-finalisations',
  stage: 'A',
  module: 'purchasing',
  auth: { kind: 'staff', permission: 'purchasing.cost.finalise' },
  idempotencyKey: true,
  success: 200,
  response: z.looseObject({
    parcelId: id,
    lines: z.array(z.looseObject({ purchaseLineId: id, offerId: id.nullable(), unitCost: money })),
    total: money,
  }),
  errors: ['STATE_INVALID_TRANSITION', 'VALIDATION_FAILED', 'RESOURCE_NOT_FOUND'],
});

/** Open a claim against a purchase line (wrong item, short shipment, damage) with evidence and the remedy expected. A short-shipment claim reduces the expected quantity in the receiving view. */
export const createPurchaseClaim = operation({
  id: 'createPurchaseClaim',
  method: 'POST',
  path: '/purchase-claims',
  stage: 'A',
  module: 'purchasing',
  auth: { kind: 'staff', permission: 'purchasing.claim' },
  idempotencyKey: true,
  success: 201,
  body: z.strictObject({
    purchaseLineId: id,
    claimType: z.enum(['WRONG_ITEM', 'SHORT_SHIPMENT', 'DAMAGED']),
    quantity: z.int(),
    expectedRemedy: z.enum(['REFUND', 'REPLACEMENT', 'CREDIT']),
    evidenceAttachmentIds: z.array(id).optional(),
  }),
  response: z.looseObject({
    claimId: id,
    status: z.enum(['OPEN']),
  }),
  errors: ['VALIDATION_FAILED', 'RESOURCE_NOT_FOUND'],
});

/** Record the outcome. Outcomes feed inventory write-offs or credits. */
export const updatePurchaseClaim = operation({
  id: 'updatePurchaseClaim',
  method: 'PATCH',
  path: '/purchase-claims/{claimId}',
  stage: 'A',
  module: 'purchasing',
  auth: { kind: 'staff', permission: 'purchasing.claim' },
  idempotencyKey: true,
  success: 200,
  body: z.strictObject({
    status: z.enum(['ACCEPTED', 'REJECTED', 'SETTLED']),
    resolutionNote: text.optional(),
  }),
  response: z.looseObject({
    claimId: id,
    status: z.string(),
  }),
  errors: ['STATE_INVALID_TRANSITION', 'RESOURCE_NOT_FOUND'],
});

/** Record what was counted for a parcel. Discrepancies against the expected quantity are recorded and offered as purchase claims. Unidentified items are received into IN_QC with a placeholder and cannot be sold (PUR-007). The client id makes offline replays idempotent (QC-009). */
export const createReceipt = operation({
  id: 'createReceipt',
  method: 'POST',
  path: '/receipts',
  stage: 'A',
  module: 'receiving-qc',
  auth: { kind: 'staff', permission: 'qc.receive' },
  idempotencyKey: true,
  success: 201,
  body: z.strictObject({
    clientReceiptId: id,
    parcelId: id.optional(),
    lines: z.array(
      z.strictObject({
        purchaseLineId: id.optional(),
        offerId: id.optional(),
        countedQuantity: z.int(),
        placeholderDescription: text.optional(),
      }),
    ),
    note: text.optional(),
    photoIds: z.array(id).max(6).optional(),
  }),
  response: z.looseObject({
    receiptId: id,
    batches: z.array(z.looseObject({ batchId: id, quantity: z.int(), status: z.string() })),
    discrepancies: z.array(z.looseObject({ purchaseLineId: id.nullable(), expected: z.int(), counted: z.int() })),
  }),
  errors: ['VALIDATION_FAILED', 'RESOURCE_NOT_FOUND'],
});

/** Receipts, newest first. */
export const listReceipts = operation({
  id: 'listReceipts',
  method: 'GET',
  path: '/receipts',
  stage: 'A',
  module: 'receiving-qc',
  auth: { kind: 'staff', permission: 'qc.receive' },
  idempotencyKey: false,
  success: 200,
  query: z.strictObject({
    parcelId: id.optional(),
    cursor: z.string().optional(),
    limit: limit.optional(),
  }),
  response: z.looseObject({
    items: z.array(
      z.looseObject({
        receiptId: id,
        parcelId: id.nullable(),
        parcelNo: z.string().nullable(),
        receivedAt: timestamp,
        receivedBy: z.string(),
        lineCount: z.int(),
        unitCount: z.int(),
        discrepancyCount: z.int(),
        note: z.string().nullable(),
        photos: z.array(z.string()),
      }),
    ),
    nextCursor: z.string().nullable(),
  }),
  errors: [],
});

/** Batches by status. The sampling plan numbers are not in this response; the inspector sees the sample size only until a result is entered (QC-003). */
export const listStockBatches = operation({
  id: 'listStockBatches',
  method: 'GET',
  path: '/batches',
  stage: 'A',
  module: 'receiving-qc',
  auth: { kind: 'staff', permission: 'qc.inspect' },
  idempotencyKey: false,
  success: 200,
  query: z.strictObject({
    status: z.enum(['IN_QC', 'ACCEPTED', 'ACCEPTED_WITH_CONCESSION', 'REWORK', 'HOLD', 'REJECTED']).optional(),
    cursor: z.string().optional(),
    limit: limit.optional(),
  }),
  response: z.looseObject({
    items: z.array(
      z.looseObject({
        batchId: id,
        batchNo: z.string(),
        offerId: id.nullable(),
        title: z.string(),
        sizeLabel: z.string().nullable(),
        sku: z.string().nullable(),
        image: z.string().nullable(),
        quantity: z.int(),
        status: z.string(),
        sampleSize: z.int(),
        acceptNumber: z.int(),
        rejectNumber: z.int(),
        unitCost: money.nullable(),
        inspectionCount: z.int(),
        receivedAt: timestamp,
      }),
    ),
    nextCursor: z.string().nullable(),
  }),
  errors: [],
});

/** Record an inspection of a batch: per-sample garment measurements in centimetres against the size chart, defects with class and photo, pass or fail per sample. Replays by `clientInspectionId` return the first record. Returns the proposed decision derived from the sampling plan. */
export const createInspection = operation({
  id: 'createInspection',
  method: 'POST',
  path: '/inspections',
  stage: 'A',
  module: 'receiving-qc',
  auth: { kind: 'staff', permission: 'qc.inspect' },
  idempotencyKey: true,
  success: 201,
  body: z.strictObject({
    clientInspectionId: id,
    batchId: id,
    samples: z.array(
      z.strictObject({
        sampleNo: z.int(),
        measurements: record,
        defects: z.array(z.strictObject({ defectClass: text, description: text, photoAssetId: id.optional() })),
        passed: z.boolean(),
      }),
    ),
  }),
  response: z.looseObject({
    inspectionId: id,
    proposedDecision: z.enum(['ACCEPTED', 'REWORK', 'REJECTED', 'HOLD']),
    sampleSize: z.int(),
  }),
  errors: ['VALIDATION_FAILED', 'RESOURCE_NOT_FOUND'],
});

/** Decide the batch: ACCEPTED, REWORK, REJECTED, HOLD or ACCEPTED_WITH_CONCESSION. A concession needs the disclosed defect text and, above `CONCESSION_APPROVAL_THRESHOLD_MINOR`, a second approver with `qc.concession.approve` (returns 202). Acceptance moves stock to available, writes verified measurements and publishes `batch.accepted`. */
export const decideBatch = operation({
  id: 'decideBatch',
  method: 'POST',
  path: '/batches/{batchId}/decisions',
  stage: 'A',
  module: 'receiving-qc',
  auth: { kind: 'staff', permission: 'qc.inspect' },
  idempotencyKey: true,
  success: 200,
  body: z.strictObject({
    decision: z.enum(['ACCEPTED', 'REWORK', 'REJECTED', 'HOLD', 'ACCEPTED_WITH_CONCESSION']),
    concessionText: text.optional(),
    note: text.optional(),
  }),
  response: z.looseObject({
    batchId: id,
    status: z.string(),
    stateCode: z.enum(['APPROVAL_REQUIRED']).nullable(),
  }),
  errors: ['APPROVAL_REQUIRED', 'STATE_INVALID_TRANSITION', 'VALIDATION_FAILED', 'RESOURCE_NOT_FOUND'],
});

/** Plans with lot-size bands and accept and reject numbers per defect class. */
export const listSamplingPlans = operation({
  id: 'listSamplingPlans',
  method: 'GET',
  path: '/sampling-plans',
  stage: 'A',
  module: 'receiving-qc',
  auth: { kind: 'staff', permission: 'qc.concession.approve' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    items: z.array(
      z.looseObject({
        planId: id,
        key: z.string(),
        name: z.string(),
        bands: z.array(
          z.looseObject({ lotMin: z.int(), lotMax: z.int(), sampleSize: z.int(), accept: z.int(), reject: z.int() }),
        ),
        active: z.boolean(),
      }),
    ),
  }),
  errors: [],
});

/** Replace a plan's bands. Edits are audited. */
export const setSamplingPlan = operation({
  id: 'setSamplingPlan',
  method: 'PUT',
  path: '/sampling-plans/{planId}',
  stage: 'A',
  module: 'receiving-qc',
  auth: { kind: 'staff', permission: 'qc.concession.approve' },
  idempotencyKey: true,
  success: 200,
  body: z.strictObject({
    name: text,
    bands: z.array(
      z.strictObject({ lotMin: z.int(), lotMax: z.int(), sampleSize: z.int(), accept: z.int(), reject: z.int() }),
    ),
    active: z.boolean(),
  }),
  response: z.looseObject({
    planId: id,
  }),
  errors: ['VALIDATION_FAILED', 'RESOURCE_NOT_FOUND'],
});

/** Open and closed nonconformances. */
export const listNonconformances = operation({
  id: 'listNonconformances',
  method: 'GET',
  path: '/nonconformances',
  stage: 'A',
  module: 'receiving-qc',
  auth: { kind: 'staff', permission: 'qc.inspect' },
  idempotencyKey: false,
  success: 200,
  query: z.strictObject({
    status: z.enum(['OPEN', 'CLOSED']).optional(),
    cursor: z.string().optional(),
    limit: limit.optional(),
  }),
  response: z.looseObject({
    items: z.array(
      z.looseObject({
        nonconformanceId: id,
        batchId: id,
        batchNo: z.string(),
        title: z.string(),
        status: z.string(),
        cause: z.string().nullable(),
        ownerId: id.nullable(),
        ownerName: z.string().nullable(),
        openedAt: timestamp,
        closedAt: timestamp.nullable(),
      }),
    ),
    nextCursor: z.string().nullable(),
  }),
  errors: [],
});

/** Close with a note; cause, owner and corrective action are recorded and may link to a purchase claim. */
export const closeNonconformance = operation({
  id: 'closeNonconformance',
  method: 'POST',
  path: '/nonconformances/{nonconformanceId}/closure',
  stage: 'A',
  module: 'receiving-qc',
  auth: { kind: 'staff', permission: 'qc.inspect' },
  idempotencyKey: true,
  success: 200,
  body: z.strictObject({
    closingNote: text,
    cause: text.optional(),
    correctiveAction: text.optional(),
    purchaseClaimId: id.optional(),
  }),
  response: z.looseObject({
    nonconformanceId: id,
    status: z.enum(['CLOSED']),
  }),
  errors: ['VALIDATION_FAILED', 'RESOURCE_NOT_FOUND'],
});

/** Orders for staff with status and filters. The customer is shown by id and masked contact only. */
export const listStaffOrders = operation({
  id: 'listStaffOrders',
  method: 'GET',
  path: '/staff/orders',
  stage: '0',
  module: 'orders',
  auth: { kind: 'staff', permission: 'orders.view' },
  idempotencyKey: false,
  success: 200,
  query: z.strictObject({
    status: z.string().optional(),
    orderNo: z.string().optional(),
    placedFrom: timestamp.optional(),
    placedTo: timestamp.optional(),
    cursor: z.string().optional(),
    limit: limit.optional(),
    q: z.string().optional(),
    stage: z.enum(['TO_PAY', 'TO_SEND', 'ON_THE_WAY', 'ON_HOLD', 'DONE']).optional(),
    sort: sortBy('placed', 'total', 'customer').optional(),
  }),
  response: z.looseObject({
    items: z.array(
      z.looseObject({
        orderId: id,
        orderNo: z.string(),
        status: z.string(),
        placedAt: timestamp,
        total: money,
        customerId: id,
        customerName: z.string(),
        customerPicture: picture,
        lineCount: z.int(),
        paymentStatus: z.string(),
        paymentMethod: z.string(),
        deliveryStatus: z.string().nullable(),
        zoneKey: z.string(),
        onHold: z.boolean(),
      }),
    ),
    nextCursor: z.string().nullable(),
  }),
  errors: [],
});

/** One order with line status, snapshots, payment state, refunds and the full event history with actor and reason. */
export const getStaffOrder = operation({
  id: 'getStaffOrder',
  method: 'GET',
  path: '/staff/orders/{orderId}',
  stage: '0',
  module: 'orders',
  auth: { kind: 'staff', permission: 'orders.view' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    orderId: id,
    orderNo: z.string(),
    status: z.string(),
    lines: shapes.orderLines,
    totals: shapes.orderTotals,
    payment: z.looseObject({
      intentId: id,
      status: z.string(),
      method: z.string(),
      provider: z.string(),
      providerRef: z.string().nullable(),
      amount: money,
      createdAt: timestamp,
      expiresAt: timestamp,
    }),
    refunds: z.array(
      z.looseObject({ refundId: id, amount: money, status: z.string(), reasonCode: z.string(), createdAt: timestamp }),
    ),
    events: z.array(
      z.looseObject({
        eventType: z.string(),
        occurredAt: timestamp,
        actorType: z.string(),
        actorId: id.nullable(),
        actorName: z.string(),
        reasonCode: z.string().nullable(),
        detail: z.string().nullable(),
      }),
    ),
    placedAt: timestamp,
    customer: z.looseObject({
      customerId: id,
      name: z.string(),
      picture,
      phoneMasked: z.string(),
      orderCount: z.int(),
      createdAt: timestamp,
      addresses: z.array(
        z.looseObject({
          addressId: id,
          label: z.string().nullable(),
          line1: z.string(),
          landmark: z.string(),
          subCity: z.string(),
        }),
      ),
    }),
    address: shapes.address,
    delivery: shapes.orderDelivery.nullable(),
    documents: z.array(
      z.looseObject({ documentId: id, docType: z.string(), number: z.string(), status: z.string(), total: money }),
    ),
    returns: z.array(z.looseObject({ returnId: id, returnNo: z.string(), status: z.string() })),
    cases: z.array(z.looseObject({ caseId: id, caseNo: z.string(), subject: z.string(), status: z.string() })),
    approvals: z.array(z.looseObject({ approvalId: id, actionType: z.string(), status: z.string() })),
    notes: z.array(z.looseObject({ noteId: id, body: z.string(), authorName: z.string(), createdAt: timestamp })),
    onHold: z.boolean(),
    refundable: money,
    promoCode: z.string().nullable(),
  }),
  errors: ['ORDER_NOT_FOUND'],
});

/** Cancel, hold, or change the address before picking. A reason is required and recorded; above thresholds it needs approval. An address change after PICKED is refused. */
export const createOrderIntervention = operation({
  id: 'createOrderIntervention',
  method: 'POST',
  path: '/staff/orders/{orderId}/interventions',
  stage: 'A',
  module: 'orders',
  auth: { kind: 'staff', permission: 'orders.intervene' },
  idempotencyKey: true,
  success: 200,
  body: z.strictObject({
    action: z.enum(['CANCEL', 'HOLD', 'RELEASE_HOLD', 'CHANGE_ADDRESS']),
    reasonCode: text,
    note: text.optional(),
    addressId: id.optional(),
  }),
  response: z.looseObject({
    orderId: id,
    status: z.string(),
    stateCode: z.enum(['APPROVAL_REQUIRED']).nullable(),
  }),
  errors: ['ORDER_CANNOT_CANCEL', 'ORDER_INVALID_TRANSITION', 'APPROVAL_REQUIRED', 'ORDER_NOT_FOUND'],
});

/** Orders that breach the 30-day execution rule or the 7-day unavailable-goods refund rule. */
export const listOrderExceptions = operation({
  id: 'listOrderExceptions',
  method: 'GET',
  path: '/order-exceptions',
  stage: 'A',
  module: 'orders',
  auth: { kind: 'staff', permission: 'orders.view' },
  idempotencyKey: false,
  success: 200,
  query: z.strictObject({
    kind: z.enum(['EXECUTION_OVERDUE', 'UNAVAILABLE_REFUND_OVERDUE']).optional(),
    cursor: z.string().optional(),
    limit: limit.optional(),
  }),
  response: z.looseObject({
    items: z.array(
      z.looseObject({
        orderId: id,
        orderNo: z.string(),
        orderLineId: id,
        title: z.string(),
        brand: z.string(),
        sizeLabel: z.string(),
        image: z.string().nullable(),
        kind: z.string(),
        dueAt: timestamp,
        ageDays: z.int(),
      }),
    ),
    nextCursor: z.string().nullable(),
  }),
  errors: [],
});

/** Request a refund of an order or a line. Never above what was captured (database-enforced); manual refunds and refunds above `REFUND_APPROVAL_THRESHOLD_MINOR` create an approval first. */
export const createRefund = operation({
  id: 'createRefund',
  method: 'POST',
  path: '/refunds',
  stage: '0',
  module: 'payments',
  auth: { kind: 'staff', permission: 'orders.refund.request' },
  idempotencyKey: true,
  success: 201,
  body: z.strictObject({
    orderId: id,
    orderLineId: id.optional(),
    amount: money,
    reasonCode: text,
    note: text.optional(),
  }),
  response: z.looseObject({
    refundId: id,
    status: z.enum(['REQUESTED', 'PENDING_APPROVAL']),
    stateCode: z.enum(['APPROVAL_REQUIRED']).nullable(),
  }),
  errors: [
    'REFUND_EXCEEDS_CAPTURED',
    'REFUND_PENDING_APPROVAL',
    'APPROVAL_REQUIRED',
    'ORDER_NOT_FOUND',
    'VALIDATION_FAILED',
  ],
});

/** Refunds by status. */
export const listRefunds = operation({
  id: 'listRefunds',
  method: 'GET',
  path: '/refunds',
  stage: '0',
  module: 'payments',
  auth: { kind: 'staff', permission: 'finance.view' },
  idempotencyKey: false,
  success: 200,
  query: z.strictObject({
    status: z
      .enum([
        'REQUESTED',
        'PENDING_APPROVAL',
        'APPROVED',
        'SUBMITTED',
        'SUCCEEDED',
        'FAILED',
        'MANUAL_REQUIRED',
        'REVERSED',
      ])
      .optional(),
    orderId: id.optional(),
    cursor: z.string().optional(),
    limit: limit.optional(),
  }),
  response: z.looseObject({
    items: z.array(
      z.looseObject({
        refundId: id,
        refundNo: z.string(),
        orderId: id,
        orderNo: z.string(),
        amount: money,
        status: z.string(),
        refundMode: z.string(),
        reasonCode: z.string(),
        method: z.string(),
        requestedBy: z.string(),
        createdAt: timestamp,
      }),
    ),
    nextCursor: z.string().nullable(),
  }),
  errors: [],
});

/** One refund with its provider reference and approval. */
export const getRefund = operation({
  id: 'getRefund',
  method: 'GET',
  path: '/refunds/{refundId}',
  stage: '0',
  module: 'payments',
  auth: { kind: 'staff', permission: 'finance.view' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    refundId: id,
    orderId: id,
    amount: money,
    status: z.string(),
    refundMode: z.enum(['AUTOMATIC', 'DELAYED', 'MANUAL']),
    providerRef: z.string().nullable(),
    approvalId: id.nullable(),
    orderNo: z.string(),
    refundNo: z.string(),
    reasonCode: z.string(),
    note: z.string().nullable(),
    evidence: z.string().nullable(),
    history: z.array(z.looseObject({ status: z.string(), occurredAt: timestamp, actorName: z.string() })),
  }),
  errors: ['RESOURCE_NOT_FOUND'],
});

/** Exceptions from the daily reconciliation: captured payments with no order, orders with no payment, amount mismatches, unmatched settlements and bank lines. */
export const listReconciliationExceptions = operation({
  id: 'listReconciliationExceptions',
  method: 'GET',
  path: '/reconciliation-exceptions',
  stage: 'A',
  module: 'payments',
  auth: { kind: 'staff', permission: 'finance.view' },
  idempotencyKey: false,
  success: 200,
  query: z.strictObject({
    status: z.enum(['OPEN', 'RESOLVED', 'WRITTEN_OFF']).optional(),
    kind: z.string().optional(),
    cursor: z.string().optional(),
    limit: limit.optional(),
  }),
  response: z.looseObject({
    items: z.array(
      z.looseObject({
        exceptionId: id,
        kind: z.string(),
        status: z.string(),
        orderNo: z.string().nullable(),
        expected: money.nullable(),
        actual: money.nullable(),
        ownerId: id.nullable(),
        ownerName: z.string().nullable(),
        dueAt: timestamp,
        note: z.string().nullable(),
        raisedAt: timestamp,
      }),
    ),
    nextCursor: z.string().nullable(),
  }),
  errors: [],
});

/** Resolve or write off an exception with a note. */
export const resolveReconciliationException = operation({
  id: 'resolveReconciliationException',
  method: 'POST',
  path: '/reconciliation-exceptions/{exceptionId}/resolutions',
  stage: 'A',
  module: 'payments',
  auth: { kind: 'staff', permission: 'finance.payment.match' },
  idempotencyKey: true,
  success: 200,
  body: z.strictObject({
    resolution: z.enum(['RESOLVED', 'WRITTEN_OFF']),
    note: text,
  }),
  response: z.looseObject({
    exceptionId: id,
    status: z.string(),
  }),
  errors: ['VALIDATION_FAILED', 'STATE_INVALID_TRANSITION', 'RESOURCE_NOT_FOUND'],
});

/** Import a settlement from a provider with gross, fee and net; fees post to the ledger and unmatched items become exceptions. */
export const importProviderSettlement = operation({
  id: 'importProviderSettlement',
  method: 'POST',
  path: '/provider-settlements',
  stage: 'A',
  module: 'payments',
  auth: { kind: 'staff', permission: 'finance.payment.match' },
  idempotencyKey: true,
  success: 201,
  body: z.strictObject({
    provider: text,
    settlementRef: text,
    periodStart: text,
    periodEnd: text,
    gross: money,
    fee: money,
    net: money,
    bankStatementRef: text.optional(),
  }),
  response: z.looseObject({
    settlementId: id,
    status: z.enum(['IMPORTED', 'MATCHED', 'EXCEPTION']),
  }),
  errors: ['VALIDATION_FAILED', 'CONFLICT_DUPLICATE'],
});

/** Provider health metrics and which methods are currently hidden from checkout. */
export const getPaymentHealth = operation({
  id: 'getPaymentHealth',
  method: 'GET',
  path: '/payment-health',
  stage: 'A',
  module: 'payments',
  auth: { kind: 'staff', permission: 'finance.view' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    items: z.array(
      z.looseObject({
        provider: z.string(),
        method: z.string(),
        name: z.string(),
        successRateBps: z.int(),
        sampleSize: z.int(),
        visible: z.boolean(),
      }),
    ),
  }),
  errors: [],
});

/** Refund reserve balance, queued refunds and active alerts. */
export const getRefundReserve = operation({
  id: 'getRefundReserve',
  method: 'GET',
  path: '/refund-reserve',
  stage: 'A',
  module: 'payments',
  auth: { kind: 'staff', permission: 'finance.view' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    balance: money,
    queuedRefunds: z.int(),
    queuedTotal: money,
    alert: z.boolean(),
  }),
  errors: [],
});

/** Journal entries by period, account or source. */
export const listJournalEntries = operation({
  id: 'listJournalEntries',
  method: 'GET',
  path: '/journal-entries',
  stage: '0',
  module: 'ledger',
  auth: { kind: 'staff', permission: 'finance.view' },
  idempotencyKey: false,
  success: 200,
  query: z.strictObject({
    periodId: id.optional(),
    accountCode: z.string().optional(),
    eventType: z.string().optional(),
    sourceRef: z.string().optional(),
    cursor: z.string().optional(),
    limit: limit.optional(),
  }),
  response: z.looseObject({
    items: z.array(
      z.looseObject({
        entryId: id,
        entryNo: z.int(),
        occurredAt: timestamp,
        eventType: z.string(),
        sourceRef: z.string(),
        total: money,
        periodId: id,
        periodLabel: z.string(),
      }),
    ),
    nextCursor: z.string().nullable(),
  }),
  errors: [],
});

/** One entry with its balanced lines. */
export const getJournalEntry = operation({
  id: 'getJournalEntry',
  method: 'GET',
  path: '/journal-entries/{entryId}',
  stage: '0',
  module: 'ledger',
  auth: { kind: 'staff', permission: 'finance.view' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    entryId: id,
    eventType: z.string(),
    sourceRef: z.string(),
    lines: z.array(
      z.looseObject({ accountCode: z.string(), accountName: z.string(), direction: z.string(), amount: money }),
    ),
    entryNo: z.int(),
    occurredAt: timestamp,
  }),
  errors: ['RESOURCE_NOT_FOUND'],
});

/** Periods with explicit UTC bounds, Ethiopian month labels and lock state. */
export const listLedgerPeriods = operation({
  id: 'listLedgerPeriods',
  method: 'GET',
  path: '/ledger-periods',
  stage: '0',
  module: 'ledger',
  auth: { kind: 'staff', permission: 'finance.view' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    items: z.array(
      z.looseObject({
        periodId: id,
        label: z.string(),
        startsAt: timestamp,
        endsAt: timestamp,
        status: z.string(),
        entryCount: z.int(),
      }),
    ),
  }),
  errors: [],
});

/** Lock a period. A later posting for a locked period goes to the open period with a reference to the original (LED-007). */
export const lockPeriod = operation({
  id: 'lockPeriod',
  method: 'POST',
  path: '/period-locks',
  stage: 'A',
  module: 'ledger',
  auth: { kind: 'staff', permission: 'finance.period.lock' },
  idempotencyKey: true,
  success: 200,
  body: z.strictObject({
    periodId: id,
    note: text.optional(),
  }),
  response: z.looseObject({
    periodId: id,
    status: z.enum(['LOCKED']),
  }),
  errors: ['STATE_INVALID_TRANSITION', 'RESOURCE_NOT_FOUND'],
});

/** CSV or JSON export of journals with the account mapping, for the accountant. */
export const exportJournals = operation({
  id: 'exportJournals',
  method: 'GET',
  path: '/exports/journals',
  stage: 'A',
  module: 'ledger',
  auth: { kind: 'staff', permission: 'finance.export' },
  idempotencyKey: false,
  success: 200,
  query: z.strictObject({
    periodId: id,
    format: z.enum(['CSV', 'JSON']),
  }),
  response: z.looseObject({
    downloadUrl: z.string(),
    expiresAt: timestamp,
    rowCount: z.int(),
  }),
  errors: ['VALIDATION_FAILED', 'RESOURCE_NOT_FOUND'],
});

/** Result of the latest invariant jobs: balance, prepayments (captured minus recognised minus refunded) and idempotency. */
export const getLedgerInvariants = operation({
  id: 'getLedgerInvariants',
  method: 'GET',
  path: '/ledger-invariants',
  stage: '0',
  module: 'ledger',
  auth: { kind: 'staff', permission: 'finance.view' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    items: z.array(z.looseObject({ check: z.string(), status: z.string(), ranAt: timestamp, detail: z.string() })),
  }),
  errors: [],
});

/** Trial balance for a period. */
export const getTrialBalance = operation({
  id: 'getTrialBalance',
  method: 'GET',
  path: '/trial-balance',
  stage: 'B',
  module: 'ledger',
  auth: { kind: 'staff', permission: 'finance.view' },
  idempotencyKey: false,
  success: 200,
  query: z.strictObject({
    periodId: id,
  }),
  response: z.looseObject({
    rows: z.array(z.looseObject({ accountCode: z.string(), name: z.string(), debit: money, credit: money })),
    totalDebit: money,
    totalCredit: money,
  }),
  errors: ['RESOURCE_NOT_FOUND'],
});

/** Fiscal documents with number and registration state. */
export const listFiscalDocuments = operation({
  id: 'listFiscalDocuments',
  method: 'GET',
  path: '/fiscal-documents',
  stage: '0',
  module: 'invoicing',
  auth: { kind: 'staff', permission: 'finance.fiscal' },
  idempotencyKey: false,
  success: 200,
  query: z.strictObject({
    docType: z.enum(['INVOICE', 'CREDIT_NOTE', 'DEBIT_NOTE']).optional(),
    status: z.string().optional(),
    orderId: id.optional(),
    cursor: z.string().optional(),
    limit: limit.optional(),
  }),
  response: z.looseObject({
    items: z.array(
      z.looseObject({
        documentId: id,
        docType: z.string(),
        number: z.string(),
        status: z.string(),
        orderId: id,
        orderNo: z.string(),
        total: money,
        issuedAt: timestamp,
        manual: z.boolean(),
        queuedMinutes: z.int().nullable(),
      }),
    ),
    nextCursor: z.string().nullable(),
  }),
  errors: [],
});

/** One document with lines, authority references, the hash chain link and its events. */
export const getFiscalDocument = operation({
  id: 'getFiscalDocument',
  method: 'GET',
  path: '/fiscal-documents/{documentId}',
  stage: '0',
  module: 'invoicing',
  auth: { kind: 'staff', permission: 'finance.fiscal' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    documentId: id,
    docType: z.string(),
    number: z.string(),
    status: z.string(),
    lines: z.array(z.looseObject({ description: z.string(), quantity: z.int(), net: money, vat: money, gross: money })),
    totals: z.looseObject({ net: money, vat: money, gross: money }),
    authorityRefs: z.looseObject({ registrationNo: z.string(), registeredAt: timestamp }).nullable(),
    events: z.array(z.looseObject({ status: z.string(), occurredAt: timestamp, detail: z.string().nullable() })),
    orderNo: z.string(),
    issuedAt: timestamp,
  }),
  errors: ['RESOURCE_NOT_FOUND'],
});

/** Queue another registration attempt. Idempotent by (order, type, revision); a document is never duplicated. */
export const retryFiscalDocument = operation({
  id: 'retryFiscalDocument',
  method: 'POST',
  path: '/fiscal-documents/{documentId}/retry',
  stage: '0',
  module: 'invoicing',
  auth: { kind: 'staff', permission: 'finance.fiscal' },
  idempotencyKey: true,
  success: 202,
  response: z.looseObject({
    documentId: id,
    status: z.string(),
  }),
  errors: ['STATE_INVALID_TRANSITION', 'RESOURCE_NOT_FOUND'],
});

/** Start the cancellation workflow with the authority's allowed window. */
export const requestFiscalCancellation = operation({
  id: 'requestFiscalCancellation',
  method: 'POST',
  path: '/fiscal-documents/{documentId}/cancellations',
  stage: 'A',
  module: 'invoicing',
  auth: { kind: 'staff', permission: 'finance.fiscal' },
  idempotencyKey: true,
  success: 202,
  body: z.strictObject({
    reason: text,
  }),
  response: z.looseObject({
    documentId: id,
    status: z.enum(['CANCEL_REQUESTED']),
  }),
  errors: ['STATE_INVALID_TRANSITION', 'FISCAL_REGISTRATION_REJECTED', 'RESOURCE_NOT_FOUND'],
});

/** During a provider outage a manual invoice is flagged and later reconciled within the allowed time. */
export const recordManualFiscalRegistration = operation({
  id: 'recordManualFiscalRegistration',
  method: 'POST',
  path: '/fiscal-documents/{documentId}/manual-registrations',
  stage: 'A',
  module: 'invoicing',
  auth: { kind: 'staff', permission: 'finance.fiscal' },
  idempotencyKey: true,
  success: 200,
  body: z.strictObject({
    manualReference: text,
    issuedOn: text,
  }),
  response: z.looseObject({
    documentId: id,
    status: z.string(),
    manual: z.boolean(),
  }),
  errors: ['STATE_INVALID_TRANSITION', 'VALIDATION_FAILED', 'RESOURCE_NOT_FOUND'],
});

/** Daily reconciliation against the provider's list and the age of the oldest queued item. */
export const getFiscalReconciliation = operation({
  id: 'getFiscalReconciliation',
  method: 'GET',
  path: '/fiscal-reconciliation',
  stage: 'A',
  module: 'invoicing',
  auth: { kind: 'staff', permission: 'finance.fiscal' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    oldestQueuedAgeMinutes: z.int(),
    missingRegistrations: z.array(z.looseObject({ documentId: id, number: z.string() })),
    checkedAt: timestamp,
    queued: z.int(),
    registered: z.int(),
    rejected: z.int(),
  }),
  errors: [],
});
