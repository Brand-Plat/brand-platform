import { z } from 'zod';
import { id, limit, money, picture, record, sortBy, text, timestamp } from '../fields.ts';
import { operation } from '../operation.ts';
import * as shapes from '../shapes.ts';

/** The signed-in staff member, for the menus. */
export const getStaffMe = operation({
  id: 'getStaffMe',
  method: 'GET',
  path: '/staff/me',
  stage: '0',
  module: 'identity',
  auth: { kind: 'staff' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    staffId: id,
    name: z.string(),
    picture,
    email: z.string(),
    staffCode: z.string(),
    roles: z.array(z.looseObject({ key: z.string(), name: z.string() })),
    permissions: z.array(z.string()),
    expiresAt: timestamp,
  }),
  errors: [],
  proposed: true,
});

/** A place to put the picture someone on the staff wants to be known by. */
export const createStaffPicture = operation({
  id: 'createStaffPicture',
  method: 'POST',
  path: '/staff/me/pictures',
  stage: 'A',
  module: 'identity',
  auth: { kind: 'staff' },
  idempotencyKey: true,
  success: 201,
  body: z.strictObject({ mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp']), bytes: z.int(), sha256: text }),
  response: z.looseObject({
    pictureId: id,
    uploadUrl: z.string(),
    uploadHeaders: z.record(z.string(), z.string()),
    expiresAt: timestamp,
  }),
  errors: ['VALIDATION_FAILED'],
  proposed: true,
});

/** Shows that picture beside their name, or takes it away. */
export const updateStaffMe = operation({
  id: 'updateStaffMe',
  method: 'PATCH',
  path: '/staff/me',
  stage: 'A',
  module: 'identity',
  auth: { kind: 'staff' },
  idempotencyKey: true,
  success: 200,
  body: z.strictObject({ pictureId: id.nullable() }),
  response: z.looseObject({ staffId: id, picture }),
  errors: ['VALIDATION_FAILED'],
  proposed: true,
});

/** A place to put a customer's own picture. `updateMe` then shows it. */
export const createMyPicture = operation({
  id: 'createMyPicture',
  method: 'POST',
  path: '/me/pictures',
  stage: 'A',
  module: 'identity',
  auth: { kind: 'customer' },
  idempotencyKey: true,
  success: 201,
  body: z.strictObject({ mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp']), bytes: z.int(), sha256: text }),
  response: z.looseObject({
    pictureId: id,
    uploadUrl: z.string(),
    uploadHeaders: z.record(z.string(), z.string()),
    expiresAt: timestamp,
  }),
  errors: ['VALIDATION_FAILED'],
  proposed: true,
});

/** Warehouse app sign-in with a staff code and PIN, bound to the device (WA-001). */
export const createWarehouseSession = operation({
  id: 'createWarehouseSession',
  method: 'POST',
  path: '/warehouse-sessions',
  stage: 'A',
  module: 'warehouse',
  auth: { kind: 'public' },
  idempotencyKey: true,
  success: 201,
  body: z.strictObject({
    staffCode: text,
    pin: text,
    deviceId: text,
  }),
  response: z.looseObject({
    staffId: id,
    name: z.string(),
    expiresAt: timestamp,
    permissions: z.array(z.string()),
  }),
  errors: [],
  proposed: true,
});

/** Brands for the model form and the filters. */
export const listBrands = operation({
  id: 'listBrands',
  method: 'GET',
  path: '/brands',
  stage: 'A',
  module: 'catalogue',
  auth: { kind: 'staff', permission: 'catalogue.edit' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    items: z.array(z.looseObject({ brandId: id, name: z.string(), modelCount: z.int() })),
  }),
  errors: [],
  proposed: true,
});

/** Add a brand. */
export const createBrand = operation({
  id: 'createBrand',
  method: 'POST',
  path: '/brands',
  stage: 'A',
  module: 'catalogue',
  auth: { kind: 'staff', permission: 'catalogue.edit' },
  idempotencyKey: true,
  success: 201,
  body: z.strictObject({
    name: text,
  }),
  response: z.looseObject({
    brandId: id,
  }),
  errors: [],
  proposed: true,
});

/** The catalogue as CSV, in the import template's columns (BO-010). */
export const exportCatalogue = operation({
  id: 'exportCatalogue',
  method: 'GET',
  path: '/catalogue-exports',
  stage: 'A',
  module: 'catalogue',
  auth: { kind: 'staff', permission: 'catalogue.edit' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    csv: z.string(),
    rowCount: z.int(),
  }),
  errors: [],
  proposed: true,
});

/** Current price, cost and margin per colour (BO-012). */
export const listStaffPrices = operation({
  id: 'listStaffPrices',
  method: 'GET',
  path: '/staff/prices',
  stage: 'A',
  module: 'pricing',
  auth: { kind: 'staff', permission: 'pricing.edit' },
  idempotencyKey: false,
  success: 200,
  query: z.strictObject({
    q: z.string().optional(),
    filter: z.enum(['BELOW_FLOOR', 'ON_SALE', 'NO_PRICE']).optional(),
    sort: sortBy('title', 'price', 'cost', 'margin').optional(),
    cursor: z.string().optional(),
    limit: limit.optional(),
  }),
  response: z.looseObject({
    items: z.array(
      z.looseObject({
        variantId: id,
        title: z.string(),
        brand: z.string(),
        colour: z.string(),
        image: z.string().nullable(),
        price: money.nullable(),
        compareAt: money.nullable(),
        unitCost: money.nullable(),
        marginBps: z.int().nullable(),
        belowFloor: z.boolean(),
      }),
    ),
    nextCursor: z.string().nullable(),
  }),
  errors: [],
  proposed: true,
});

/** An internal note on an order (BO-004). */
export const addOrderNote = operation({
  id: 'addOrderNote',
  method: 'POST',
  path: '/staff/orders/{orderId}/notes',
  stage: 'A',
  module: 'orders',
  auth: { kind: 'staff', permission: 'orders.view' },
  idempotencyKey: true,
  success: 201,
  body: z.strictObject({
    body: text,
  }),
  response: z.looseObject({
    noteId: id,
  }),
  errors: [],
  proposed: true,
});

/** Send one of the order's messages again (BO-004). */
export const resendOrderNotification = operation({
  id: 'resendOrderNotification',
  method: 'POST',
  path: '/staff/orders/{orderId}/notifications',
  stage: 'A',
  module: 'orders',
  auth: { kind: 'staff', permission: 'orders.view' },
  idempotencyKey: true,
  success: 202,
  body: z.strictObject({
    templateKey: text,
  }),
  response: z.looseObject({
    deliveryId: id,
  }),
  errors: [],
  proposed: true,
});

/** Payments by state (BO-006). */
export const listPaymentIntents = operation({
  id: 'listPaymentIntents',
  method: 'GET',
  path: '/payment-intents',
  stage: 'A',
  module: 'payments',
  auth: { kind: 'staff', permission: 'finance.view' },
  idempotencyKey: false,
  success: 200,
  query: z.strictObject({
    status: z.string().optional(),
    method: z.string().optional(),
    cursor: z.string().optional(),
    limit: limit.optional(),
  }),
  response: z.looseObject({
    items: z.array(
      z.looseObject({
        intentId: id,
        orderId: id,
        orderNo: z.string(),
        method: z.string(),
        provider: z.string(),
        status: z.string(),
        amount: money,
        providerRef: z.string().nullable(),
        createdAt: timestamp,
        expiresAt: timestamp,
      }),
    ),
    nextCursor: z.string().nullable(),
  }),
  errors: [],
  proposed: true,
});

/** One payment and what the provider sent. */
export const getPaymentIntent = operation({
  id: 'getPaymentIntent',
  method: 'GET',
  path: '/payment-intents/{intentId}',
  stage: 'A',
  module: 'payments',
  auth: { kind: 'staff', permission: 'finance.view' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    intentId: id,
    orderId: id,
    orderNo: z.string(),
    method: z.string(),
    provider: z.string(),
    status: z.string(),
    amount: money,
    providerRef: z.string().nullable(),
    createdAt: timestamp,
    expiresAt: timestamp,
    events: z.array(
      z.looseObject({
        eventType: z.string(),
        occurredAt: timestamp,
        detail: z.string().nullable(),
        duplicate: z.boolean(),
      }),
    ),
  }),
  errors: [],
  proposed: true,
});

/** Ask the provider again about an UNKNOWN payment (BO-006). */
export const lookupPaymentIntent = operation({
  id: 'lookupPaymentIntent',
  method: 'POST',
  path: '/payment-intents/{intentId}/lookups',
  stage: 'A',
  module: 'payments',
  auth: { kind: 'staff', permission: 'finance.payment.match' },
  idempotencyKey: true,
  success: 200,
  response: z.looseObject({
    intentId: id,
    status: z.string(),
    orderStatus: z.string(),
  }),
  errors: [],
  proposed: true,
});

/** Settlements taken in so far. */
export const listProviderSettlements = operation({
  id: 'listProviderSettlements',
  method: 'GET',
  path: '/provider-settlements',
  stage: 'A',
  module: 'payments',
  auth: { kind: 'staff', permission: 'finance.view' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    items: z.array(
      z.looseObject({
        settlementId: id,
        provider: z.string(),
        settlementRef: z.string(),
        periodStart: z.string(),
        periodEnd: z.string(),
        gross: money,
        fee: money,
        net: money,
        status: z.string(),
        importedAt: timestamp,
      }),
    ),
  }),
  errors: [],
  proposed: true,
});

/** Mark a refund that was paid by hand, with its evidence (BO-007). */
export const completeManualRefund = operation({
  id: 'completeManualRefund',
  method: 'POST',
  path: '/refunds/{refundId}/manual-completions',
  stage: 'A',
  module: 'payments',
  auth: { kind: 'staff', permission: 'finance.payment.match' },
  idempotencyKey: true,
  success: 200,
  body: z.strictObject({
    evidenceRef: text,
  }),
  response: z.looseObject({
    refundId: id,
    status: z.string(),
  }),
  errors: [],
  proposed: true,
});

/** The chart of accounts with balances. */
export const listLedgerAccounts = operation({
  id: 'listLedgerAccounts',
  method: 'GET',
  path: '/ledger-accounts',
  stage: 'A',
  module: 'ledger',
  auth: { kind: 'staff', permission: 'finance.view' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    items: z.array(z.looseObject({ accountCode: z.string(), name: z.string(), type: z.string(), balance: money })),
  }),
  errors: [],
  proposed: true,
});

/** Claims against sellers. */
export const listPurchaseClaims = operation({
  id: 'listPurchaseClaims',
  method: 'GET',
  path: '/purchase-claims',
  stage: 'A',
  module: 'purchasing',
  auth: { kind: 'staff', permission: 'purchasing.manage' },
  idempotencyKey: false,
  success: 200,
  query: z.strictObject({
    status: z.string().optional(),
  }),
  response: z.looseObject({
    items: z.array(
      z.looseObject({
        claimId: id,
        purchaseId: id,
        reference: z.string(),
        seller: z.string(),
        description: z.string(),
        claimType: z.string(),
        quantity: z.int(),
        expectedRemedy: z.string(),
        status: z.string(),
        createdAt: timestamp,
      }),
    ),
  }),
  errors: [],
  proposed: true,
});

/** Counts and their differences (BO-017). */
export const listCycleCounts = operation({
  id: 'listCycleCounts',
  method: 'GET',
  path: '/cycle-counts',
  stage: 'A',
  module: 'inventory',
  auth: { kind: 'staff', permission: 'inventory.adjust' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    items: z.array(
      z.looseObject({
        countId: id,
        countedAt: timestamp,
        countedBy: z.string(),
        binCode: z.string().nullable(),
        lineCount: z.int(),
        varianceUnits: z.int(),
        status: z.string(),
      }),
    ),
  }),
  errors: [],
  proposed: true,
});

/** Ask the floor to count some bins. */
export const createCycleCountTask = operation({
  id: 'createCycleCountTask',
  method: 'POST',
  path: '/cycle-count-tasks',
  stage: 'A',
  module: 'warehouse',
  auth: { kind: 'staff', permission: 'warehouse.admin' },
  idempotencyKey: true,
  success: 201,
  body: z.strictObject({
    binCodes: z.array(text),
  }),
  response: z.looseObject({
    taskIds: z.array(id),
  }),
  errors: [],
  proposed: true,
});

/** Samples lent to creators. */
export const listSampleLoans = operation({
  id: 'listSampleLoans',
  method: 'GET',
  path: '/sample-loans',
  stage: 'A',
  module: 'inventory',
  auth: { kind: 'staff', permission: 'inventory.adjust' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    items: z.array(
      z.looseObject({
        loanId: id,
        offerId: id,
        title: z.string(),
        sizeLabel: z.string(),
        sku: z.string(),
        creatorId: id,
        creatorName: z.string(),
        quantity: z.int(),
        returnedQuantity: z.int(),
        dueOn: z.string(),
        status: z.string(),
        overdue: z.boolean(),
        createdAt: timestamp,
      }),
    ),
  }),
  errors: [],
  proposed: true,
});

/** The supervisor's board (BO-018). */
export const listStaffWarehouseTasks = operation({
  id: 'listStaffWarehouseTasks',
  method: 'GET',
  path: '/staff/warehouse-tasks',
  stage: 'A',
  module: 'warehouse',
  auth: { kind: 'staff', permission: 'warehouse.admin' },
  idempotencyKey: false,
  success: 200,
  query: z.strictObject({
    type: z.string().optional(),
    status: z.string().optional(),
  }),
  response: z.looseObject({
    items: shapes.tasks,
  }),
  errors: [],
  proposed: true,
});

/** Give a task to someone, or free it. */
export const assignWarehouseTask = operation({
  id: 'assignWarehouseTask',
  method: 'POST',
  path: '/staff/warehouse-tasks/{taskId}/assignments',
  stage: 'A',
  module: 'warehouse',
  auth: { kind: 'staff', permission: 'warehouse.admin' },
  idempotencyKey: true,
  success: 200,
  body: z.strictObject({
    staffId: id.nullable(),
  }),
  response: z.looseObject({
    taskId: id,
    lockedBy: z.string().nullable(),
  }),
  errors: [],
  proposed: true,
});

/** Short picks, damage and scan conflicts. */
export const listWarehouseExceptions = operation({
  id: 'listWarehouseExceptions',
  method: 'GET',
  path: '/warehouse-exceptions',
  stage: 'A',
  module: 'warehouse',
  auth: { kind: 'staff', permission: 'warehouse.admin' },
  idempotencyKey: false,
  success: 200,
  query: z.strictObject({
    status: z.enum(['OPEN', 'RESOLVED']).optional(),
  }),
  response: z.looseObject({
    items: z.array(
      z.looseObject({
        exceptionId: id,
        kind: z.string(),
        taskNo: z.string().nullable(),
        orderNo: z.string().nullable(),
        title: z.string().nullable(),
        sizeLabel: z.string().nullable(),
        sku: z.string().nullable(),
        quantity: z.int(),
        reasonCode: z.string(),
        note: z.string().nullable(),
        raisedBy: z.string(),
        raisedAt: timestamp,
        status: z.string(),
        photos: z.array(z.string()),
      }),
    ),
  }),
  errors: [],
  proposed: true,
});

/** A place to put one photo taken on the floor (WA-003, WA-004, WA-011, WA-012). */
export const createWarehousePhoto = operation({
  id: 'createWarehousePhoto',
  method: 'POST',
  path: '/warehouse-photos',
  stage: 'A',
  module: 'warehouse',
  auth: { kind: 'warehouse' },
  idempotencyKey: true,
  success: 201,
  body: z.strictObject({
    mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp']),
    bytes: z.int(),
    sha256: text,
  }),
  response: z.looseObject({
    photoId: id,
    uploadUrl: z.string(),
    uploadHeaders: z.record(z.string(), z.string()),
    expiresAt: timestamp,
  }),
  errors: [],
  proposed: true,
});

/** Report a problem from the floor (WA-012). */
export const createWarehouseException = operation({
  id: 'createWarehouseException',
  method: 'POST',
  path: '/warehouse-exceptions',
  stage: 'A',
  module: 'warehouse',
  auth: { kind: 'warehouse' },
  idempotencyKey: true,
  success: 201,
  body: z.strictObject({
    taskId: id.optional(),
    code: text.optional(),
    reasonCode: z.enum(['DAMAGED', 'MISSING', 'WRONG_ITEM', 'UNREADABLE_LABEL', 'OTHER']),
    quantity: z.int(),
    note: text.optional(),
    photoIds: z.array(id).max(6).optional(),
  }),
  response: z.looseObject({
    exceptionId: id,
  }),
  errors: [],
  proposed: true,
});

/** Close a floor problem. */
export const resolveWarehouseException = operation({
  id: 'resolveWarehouseException',
  method: 'POST',
  path: '/warehouse-exceptions/{exceptionId}/resolutions',
  stage: 'A',
  module: 'warehouse',
  auth: { kind: 'staff', permission: 'warehouse.admin' },
  idempotencyKey: true,
  success: 200,
  body: z.strictObject({
    resolution: z.enum(['RESTOCKED', 'WRITTEN_OFF', 'FOUND', 'LINE_CANCELLED', 'OTHER']),
    note: text.optional(),
  }),
  response: z.looseObject({
    exceptionId: id,
    status: z.string(),
  }),
  errors: [],
  proposed: true,
});

/** The latest scans and how they were judged. */
export const listScanLog = operation({
  id: 'listScanLog',
  method: 'GET',
  path: '/scan-log',
  stage: 'A',
  module: 'warehouse',
  auth: { kind: 'staff', permission: 'warehouse.admin' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    items: z.array(
      z.looseObject({
        clientScanId: id,
        taskNo: z.string().nullable(),
        code: z.string(),
        binCode: z.string().nullable(),
        result: z.string(),
        errorCode: z.string().nullable(),
        staffName: z.string(),
        staffPicture: picture,
        deviceId: z.string().nullable(),
        scannedAt: timestamp,
        receivedAt: timestamp,
        late: z.boolean(),
      }),
    ),
  }),
  errors: [],
  proposed: true,
});

/** Devices and when each last synced. */
export const listWarehouseDevices = operation({
  id: 'listWarehouseDevices',
  method: 'GET',
  path: '/warehouse-devices',
  stage: 'A',
  module: 'warehouse',
  auth: { kind: 'staff', permission: 'warehouse.admin' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    items: z.array(
      z.looseObject({ deviceId: z.string(), staffName: z.string(), lastSyncAt: timestamp, scansToday: z.int() }),
    ),
  }),
  errors: [],
  proposed: true,
});

/** Item and bin scanned together (WA-005). */
export const confirmPutAway = operation({
  id: 'confirmPutAway',
  method: 'POST',
  path: '/put-away-confirmations',
  stage: 'A',
  module: 'warehouse',
  auth: { kind: 'warehouse' },
  idempotencyKey: true,
  success: 200,
  body: z.strictObject({
    code: text,
    binCode: text,
    quantity: z.int(),
    taskId: id.optional(),
    clientScanId: id,
  }),
  response: z.looseObject({
    offerId: id,
    title: z.string(),
    sizeLabel: z.string(),
    binCode: z.string(),
  }),
  errors: [],
  proposed: true,
});

/** What a scanned code is. */
export const lookupWarehouseCode = operation({
  id: 'lookupWarehouseCode',
  method: 'GET',
  path: '/warehouse-lookups/{code}',
  stage: 'A',
  module: 'warehouse',
  auth: { kind: 'warehouse' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    kind: z.enum(['OFFER', 'BIN', 'PARCEL', 'RETURN', 'INBOUND']),
    offerId: id.nullable(),
    title: z.string().nullable(),
    sizeLabel: z.string().nullable(),
    sku: z.string().nullable(),
    binCode: z.string().nullable(),
    image: z.string().nullable(),
    available: z.int().nullable(),
    refId: id.nullable(),
    refNo: z.string().nullable(),
  }),
  errors: [],
  proposed: true,
});

/** Packed parcels waiting for the delivery partner (WA-008). */
export const listWarehouseParcels = operation({
  id: 'listWarehouseParcels',
  method: 'GET',
  path: '/warehouse-parcels',
  stage: 'A',
  module: 'warehouse',
  auth: { kind: 'warehouse' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    items: z.array(
      z.looseObject({
        parcelId: id,
        parcelNo: z.string(),
        orderNo: z.string(),
        partner: z.string(),
        zoneKey: z.string(),
        packedAt: timestamp,
        weightGrams: z.int().nullable(),
      }),
    ),
  }),
  errors: [],
  proposed: true,
});

/** The label and packing slip to print (WA-007). */
export const getParcelLabel = operation({
  id: 'getParcelLabel',
  method: 'GET',
  path: '/warehouse-parcels/{parcelId}/label',
  stage: 'A',
  module: 'warehouse',
  auth: { kind: 'warehouse' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    parcelNo: z.string(),
    orderNo: z.string(),
    partner: z.string(),
    zoneKey: z.string(),
    recipientName: z.string(),
    line1: z.string(),
    landmark: z.string(),
    subCity: z.string(),
    contactPhone: z.string(),
    items: z.array(z.looseObject({ title: z.string(), sizeLabel: z.string(), sku: z.string(), quantity: z.int() })),
  }),
  errors: [],
  proposed: true,
});

/** Returns on their way or waiting for inspection (WA-010, WA-011). */
export const listWarehouseReturns = operation({
  id: 'listWarehouseReturns',
  method: 'GET',
  path: '/warehouse-returns',
  stage: 'A',
  module: 'returns',
  auth: { kind: 'warehouse' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    items: z.array(
      z.looseObject({
        returnId: id,
        returnNo: z.string(),
        orderNo: z.string(),
        status: z.string(),
        receivedAt: timestamp.nullable(),
        lines: z.array(
          z.looseObject({
            lineId: id,
            title: z.string(),
            sizeLabel: z.string(),
            sku: z.string(),
            image: z.string().nullable(),
            quantity: z.int(),
            reasonCode: z.string(),
          }),
        ),
      }),
    ),
  }),
  errors: [],
  proposed: true,
});

/** Group pick tasks by zone into one walk (WA-015). */
export const createPickWave = operation({
  id: 'createPickWave',
  method: 'POST',
  path: '/pick-waves',
  stage: 'B',
  module: 'warehouse',
  auth: { kind: 'warehouse' },
  idempotencyKey: true,
  success: 201,
  body: z.strictObject({
    zoneKey: text.optional(),
    maxOrders: z.int(),
  }),
  response: z.looseObject({
    waveId: id,
    taskIds: z.array(id),
  }),
  errors: [],
  proposed: true,
});

/** One delivery and its journey (BO-019). */
export const getStaffDelivery = operation({
  id: 'getStaffDelivery',
  method: 'GET',
  path: '/staff/deliveries/{deliveryId}',
  stage: 'A',
  module: 'delivery',
  auth: { kind: 'staff', permission: 'delivery.manage' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    deliveryId: id,
    orderId: id,
    orderNo: z.string(),
    trackingNo: z.string(),
    partner: z.string(),
    status: z.string(),
    address: shapes.address,
    windowStart: timestamp,
    windowEnd: timestamp,
    attempts: z.int(),
    codeSentAt: timestamp.nullable(),
    codeExpiresAt: timestamp.nullable(),
    events: z.array(
      z.looseObject({
        status: z.string(),
        occurredAt: timestamp,
        reasonCode: z.string().nullable(),
        actorName: z.string(),
      }),
    ),
  }),
  errors: [],
  proposed: true,
});

/** Confirm a delivery with the customer's one-time code. */
export const confirmDeliveryCode = operation({
  id: 'confirmDeliveryCode',
  method: 'POST',
  path: '/deliveries/{deliveryId}/code-confirmations',
  stage: 'A',
  module: 'delivery',
  auth: { kind: 'staff', permission: 'delivery.manage' },
  idempotencyKey: true,
  success: 200,
  body: z.strictObject({
    code: text,
  }),
  response: z.looseObject({
    deliveryId: id,
    status: z.string(),
  }),
  errors: [],
  proposed: true,
});

/** A creator's content licences. */
export const listContentLicences = operation({
  id: 'listContentLicences',
  method: 'GET',
  path: '/creators/{creatorId}/licences',
  stage: 'A',
  module: 'creators',
  auth: { kind: 'staff', permission: 'creators.manage' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    items: z.array(
      z.looseObject({
        licenceId: id,
        scope: z.string(),
        channels: z.array(z.string()),
        startsOn: z.string(),
        endsOn: z.string().nullable(),
        territory: z.string(),
        exclusive: z.boolean(),
        status: z.string(),
      }),
    ),
  }),
  errors: [],
  proposed: true,
});

/** A creator with the private fields (BO-023). */
export const getStaffCreator = operation({
  id: 'getStaffCreator',
  method: 'GET',
  path: '/staff/creators/{creatorId}',
  stage: 'A',
  module: 'creators',
  auth: { kind: 'staff', permission: 'creators.manage' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    creatorId: id,
    handle: z.string(),
    displayName: z.string(),
    bio: z.string().nullable(),
    avatarUrl: z.string().nullable(),
    status: z.string(),
    links: z.array(z.looseObject({ label: z.string(), url: z.string() })),
    adultConfirmedOn: z.string(),
    contactPhoneMasked: z.string().nullable(),
    closet: z.array(
      z.looseObject({ variantId: id, title: z.string(), image: z.string().nullable(), note: z.string().nullable() }),
    ),
    history: z.array(z.looseObject({ status: z.string(), occurredAt: timestamp, actorName: z.string() })),
  }),
  errors: [],
  proposed: true,
});

/** A look for the editor (BO-024). */
export const getStaffLook = operation({
  id: 'getStaffLook',
  method: 'GET',
  path: '/staff/looks/{lookId}',
  stage: 'A',
  module: 'creators',
  auth: { kind: 'staff', permission: 'creators.look.edit' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    lookId: id,
    title: z.string(),
    description: z.string().nullable(),
    creatorId: id,
    creatorName: z.string(),
    status: z.string(),
    visible: z.boolean(),
    disclosureLabel: z.string(),
    photos: z.array(z.looseObject({ assetId: id, url: z.string().nullable() })),
    items: z.array(
      z.looseObject({
        variantId: id,
        offerId: id.nullable(),
        title: z.string(),
        brand: z.string(),
        image: z.string().nullable(),
        price: money.nullable(),
        available: z.int(),
      }),
    ),
    approval: z
      .looseObject({ method: z.string(), approvedOn: z.string(), evidenceRef: z.string().nullable() })
      .nullable(),
    publishAt: timestamp.nullable(),
    publishedAt: timestamp.nullable(),
    history: z.array(z.looseObject({ status: z.string(), occurredAt: timestamp, actorName: z.string() })),
  }),
  errors: [],
  proposed: true,
});

/** Send a draft for review, then to the creator. */
export const submitLook = operation({
  id: 'submitLook',
  method: 'POST',
  path: '/looks/{lookId}/submissions',
  stage: 'A',
  module: 'creators',
  auth: { kind: 'staff', permission: 'creators.look.edit' },
  idempotencyKey: true,
  success: 200,
  response: z.looseObject({
    lookId: id,
    status: z.string(),
  }),
  errors: [],
  proposed: true,
});

/** A page and its blocks for the editor (BO-027). */
export const getStaffPage = operation({
  id: 'getStaffPage',
  method: 'GET',
  path: '/staff/pages/{pageId}',
  stage: 'A',
  module: 'content',
  auth: { kind: 'staff', permission: 'content.edit' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    pageId: id,
    slug: z.string(),
    title: z.string(),
    pageType: z.string(),
    status: z.string(),
    version: z.int(),
    publishedVersion: z.int().nullable(),
    weightKb: z.int(),
    scheduledAt: timestamp.nullable(),
    blocks: z.array(z.looseObject({ type: z.string(), payload: record })),
    versions: z.array(
      z.looseObject({ version: z.int(), createdAt: timestamp, createdBy: z.string(), published: z.boolean() }),
    ),
  }),
  errors: [],
  proposed: true,
});

/** The campaign slots and what runs in them. */
export const listCampaignSlots = operation({
  id: 'listCampaignSlots',
  method: 'GET',
  path: '/campaign-slots',
  stage: 'A',
  module: 'content',
  auth: { kind: 'staff', permission: 'content.edit' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    items: z.array(
      z.looseObject({
        slotKey: z.string(),
        name: z.string(),
        entries: z.array(
          z.looseObject({
            pageId: id.nullable(),
            blockRef: z.string().nullable(),
            startsAt: timestamp,
            endsAt: timestamp,
            priority: z.int(),
          }),
        ),
      }),
    ),
  }),
  errors: [],
  proposed: true,
});

/** The synonym groups in use. */
export const getSearchSynonyms = operation({
  id: 'getSearchSynonyms',
  method: 'GET',
  path: '/search-synonyms',
  stage: 'A',
  module: 'search',
  auth: { kind: 'staff', permission: 'search.synonyms.edit' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    groups: z.array(z.looseObject({ terms: z.array(z.string()) })),
  }),
  errors: [],
  proposed: true,
});

/** The judged searches and today's result (BO-028). */
export const listSearchJudgements = operation({
  id: 'listSearchJudgements',
  method: 'GET',
  path: '/search-judgements',
  stage: 'A',
  module: 'search',
  auth: { kind: 'staff', permission: 'search.synonyms.edit' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    items: z.array(
      z.looseObject({
        query: z.string(),
        expected: z.string(),
        topResult: z.string().nullable(),
        position: z.int().nullable(),
        passed: z.boolean(),
      }),
    ),
    ranAt: timestamp,
  }),
  errors: [],
  proposed: true,
});

/** Ready-made answers. */
export const listSupportMacros = operation({
  id: 'listSupportMacros',
  method: 'GET',
  path: '/support-macros',
  stage: 'A',
  module: 'support',
  auth: { kind: 'staff', permission: 'support.case' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    items: z.array(
      z.looseObject({
        macroKey: z.string(),
        macroVersion: z.int(),
        name: z.string(),
        body: z.string(),
        actions: z.array(z.string()),
      }),
    ),
  }),
  errors: [],
  proposed: true,
});

/** Answer the customer. */
export const replyToSupportCase = operation({
  id: 'replyToSupportCase',
  method: 'POST',
  path: '/staff/support-cases/{caseId}/replies',
  stage: 'A',
  module: 'support',
  auth: { kind: 'staff', permission: 'support.case' },
  idempotencyKey: true,
  success: 201,
  body: z.strictObject({
    body: text,
  }),
  response: z.looseObject({
    noteId: id,
  }),
  errors: [],
  proposed: true,
});

/** Show one masked field, with a reason that is written to the audit log. */
export const revealPersonalData = operation({
  id: 'revealPersonalData',
  method: 'POST',
  path: '/personal-data-reveals',
  stage: 'A',
  module: 'identity',
  auth: { kind: 'staff', permission: 'support.pii.reveal' },
  idempotencyKey: true,
  success: 200,
  body: z.strictObject({
    customerId: id,
    field: z.enum(['PHONE', 'EMAIL', 'ADDRESS']),
    reason: text,
  }),
  response: z.looseObject({
    value: z.string(),
    expiresAt: timestamp,
  }),
  errors: [],
  proposed: true,
});

/** A customer with personal data masked. */
export const getStaffCustomer = operation({
  id: 'getStaffCustomer',
  method: 'GET',
  path: '/staff/customers/{customerId}',
  stage: 'A',
  module: 'identity',
  auth: { kind: 'staff', permission: 'support.case' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    customerId: id,
    name: z.string(),
    picture,
    phoneMasked: z.string(),
    emailMasked: z.string().nullable(),
    status: z.string(),
    createdAt: timestamp,
    orderCount: z.int(),
    lifetimeValue: money,
    returnCount: z.int(),
    legalHold: z.looseObject({ holdId: id, reason: z.string() }).nullable(),
    privacyRequestOpen: z.boolean(),
    orders: z.array(
      z.looseObject({ orderId: id, orderNo: z.string(), status: z.string(), placedAt: timestamp, total: money }),
    ),
    cases: z.array(z.looseObject({ caseId: id, caseNo: z.string(), subject: z.string(), status: z.string() })),
  }),
  errors: [],
  proposed: true,
});

/** What the customer sees, read only. */
export const getViewAsSession = operation({
  id: 'getViewAsSession',
  method: 'GET',
  path: '/view-as-sessions/{sessionId}',
  stage: 'A',
  module: 'support',
  auth: { kind: 'staff', permission: 'support.view_as' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    sessionId: id,
    customerName: z.string(),
    expiresAt: timestamp,
    cart: shapes.cart,
    orders: z.array(
      z.looseObject({ orderId: id, orderNo: z.string(), status: z.string(), placedAt: timestamp, total: money }),
    ),
    addresses: z.array(z.looseObject({ label: z.string().nullable(), subCity: z.string(), zoneKey: z.string() })),
  }),
  errors: [],
  proposed: true,
});

/** Payout batches so far (BO-040). */
export const listPayoutBatches = operation({
  id: 'listPayoutBatches',
  method: 'GET',
  path: '/payout-batches',
  stage: 'B',
  module: 'attribution',
  auth: { kind: 'staff', permission: 'finance.view' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    items: z.array(
      z.looseObject({
        batchId: id,
        period: z.string(),
        status: z.string(),
        lineCount: z.int(),
        total: money,
        createdAt: timestamp,
        createdBy: z.string(),
      }),
    ),
  }),
  errors: [],
  proposed: true,
});

/** The dashboard's figures in one read (BO-002). */
export const getStaffOverview = operation({
  id: 'getStaffOverview',
  method: 'GET',
  path: '/staff/overview',
  stage: 'A',
  module: 'analytics-events',
  auth: { kind: 'staff' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    generatedAt: timestamp,
    ordersToday: z.int(),
    revenueToday: money,
    ordersYesterday: z.int(),
    revenueYesterday: money,
    pendingPayments: z.int(),
    unknownPayments: z.int(),
    toPick: z.int(),
    toPack: z.int(),
    toHandOver: z.int(),
    outForDelivery: z.int(),
    fiscalQueue: z.int(),
    oldestFiscalMinutes: z.int(),
    lowStock: z.int(),
    outOfStock: z.int(),
    openCases: z.int(),
    breachedCases: z.int(),
    riskReviews: z.int(),
    pendingApprovals: z.int(),
    openReturns: z.int(),
    refundsWaiting: z.int(),
    sales: z.array(z.looseObject({ localDate: z.string(), orders: z.int(), revenue: money })),
    year: z.array(z.looseObject({ localDate: z.string(), orders: z.int() })),
    weeks: z.array(z.looseObject({ fromLocalDate: z.string(), first: z.int(), returning: z.int() })),
    topProducts: z.array(
      z.looseObject({ variantId: id, title: z.string(), image: z.string().nullable(), units: z.int(), revenue: money }),
    ),
    recentOrders: z.array(
      z.looseObject({
        orderId: id,
        orderNo: z.string(),
        customerName: z.string(),
        customerPicture: picture,
        status: z.string(),
        total: money,
        placedAt: timestamp,
      }),
    ),
    failures: z.array(z.string()),
  }),
  errors: [],
  proposed: true,
});

/** Names for assignment lists. */
export const listStaffDirectory = operation({
  id: 'listStaffDirectory',
  method: 'GET',
  path: '/staff-directory',
  stage: 'A',
  module: 'identity',
  auth: { kind: 'staff' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    items: z.array(z.looseObject({ staffId: id, name: z.string() })),
  }),
  errors: [],
  proposed: true,
});

/** The customer's returns. */
export const listMyReturns = operation({
  id: 'listMyReturns',
  method: 'GET',
  path: '/me/returns',
  stage: 'A',
  module: 'returns',
  auth: { kind: 'customer' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    items: z.array(
      z.looseObject({
        returnId: id,
        returnNo: z.string(),
        orderId: id,
        orderNo: z.string(),
        status: z.string(),
        openedAt: timestamp,
        itemCount: z.int(),
      }),
    ),
  }),
  errors: [],
  proposed: true,
});

/** The customer's cases. */
export const listMySupportCases = operation({
  id: 'listMySupportCases',
  method: 'GET',
  path: '/me/support-cases',
  stage: 'A',
  module: 'support',
  auth: { kind: 'customer' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    items: z.array(
      z.looseObject({ caseId: id, caseNo: z.string(), subject: z.string(), status: z.string(), openedAt: timestamp }),
    ),
  }),
  errors: [],
  proposed: true,
});

/** Price and availability of every colour, for the shop's lists. */
export const getCatalogueSnapshot = operation({
  id: 'getCatalogueSnapshot',
  method: 'GET',
  path: '/catalogue-snapshots/current',
  stage: 'A',
  module: 'catalogue',
  auth: { kind: 'public' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    version: z.string(),
    items: z.array(
      z.looseObject({
        variantId: id,
        slug: z.string(),
        status: z.string(),
        price: money,
        compareAt: money.nullable(),
        available: z.boolean(),
      }),
    ),
  }),
  errors: [],
  proposed: true,
});

/** The published pages of one kind, for Help's lists. */
export const listPages = operation({
  id: 'listPages',
  method: 'GET',
  path: '/pages',
  stage: 'A',
  module: 'content',
  auth: { kind: 'public' },
  idempotencyKey: false,
  success: 200,
  query: z.strictObject({ pageType: z.string().optional() }),
  response: z.looseObject({
    items: z.array(
      z.looseObject({
        slug: z.string(),
        title: z.string(),
        topic: z.string().nullable(),
        summary: z.string().nullable(),
      }),
    ),
  }),
  errors: [],
  proposed: true,
});

/** The page a campaign slot shows right now, if any. */
export const getCampaignSlot = operation({
  id: 'getCampaignSlot',
  method: 'GET',
  path: '/campaign-slots/{slotKey}',
  stage: 'A',
  module: 'content',
  auth: { kind: 'public' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    slotKey: z.string(),
    page: z
      .looseObject({
        slug: z.string(),
        title: z.string(),
        blocks: z.array(z.looseObject({ blockType: z.string(), data: record })),
      })
      .nullable(),
  }),
  errors: ['RESOURCE_NOT_FOUND'],
  proposed: true,
});

/** Everyone with an account, for whoever helps them. Contact details stay masked; finding one person by phone or order number is `lookupCustomer`. */
export const listCustomers = operation({
  id: 'listCustomers',
  method: 'GET',
  path: '/staff/customers',
  stage: 'A',
  module: 'identity',
  auth: { kind: 'staff', permission: 'support.case' },
  idempotencyKey: false,
  success: 200,
  query: z.strictObject({
    segment: z.enum(['NEW', 'LOYAL', 'ONE_ORDER', 'QUIET', 'NO_ORDERS']).optional(),
    sort: sortBy('name', 'joined', 'orders', 'spent', 'lastOrder').optional(),
    cursor: z.string().optional(),
    limit: limit.optional(),
  }),
  response: z.looseObject({
    items: z.array(
      z.looseObject({
        customerId: id,
        name: z.string(),
        picture,
        phoneMasked: z.string(),
        status: z.string(),
        createdAt: timestamp,
        orderCount: z.int(),
        spent: money,
        lastOrderAt: timestamp.nullable(),
      }),
    ),
    nextCursor: z.string().nullable(),
    counts: z.record(z.string(), z.int()),
  }),
  errors: ['VALIDATION_FAILED'],
  proposed: true,
});

/** How many orders stand at each stage of the work. */
export const getOrderStages = operation({
  id: 'getOrderStages',
  method: 'GET',
  path: '/staff/order-stages',
  stage: 'A',
  module: 'orders',
  auth: { kind: 'staff', permission: 'orders.view' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    TO_PAY: z.int(),
    TO_SEND: z.int(),
    ON_THE_WAY: z.int(),
    ON_HOLD: z.int(),
    LATE: z.int(),
  }),
  errors: [],
  proposed: true,
});
