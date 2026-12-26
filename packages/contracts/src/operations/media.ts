import { z } from 'zod';
import { id, limit, record, text, timestamp } from '../fields.ts';
import { operation } from '../operation.ts';

/** Reserve an asset id and a short-lived signed upload target. The file bytes go straight to the object store through the `ObjectStore` seam; nothing is accepted as an asset until completion succeeds. */
export const createMediaUpload = operation({
  id: 'createMediaUpload',
  method: 'POST',
  path: '/media-uploads',
  stage: 'A',
  module: 'media',
  auth: { kind: 'staff', permission: 'media.upload' },
  idempotencyKey: true,
  success: 201,
  body: z.strictObject({
    kind: z.enum(['PRODUCT_PHOTO', 'LOOK_PHOTO', 'PAGE_IMAGE']),
    fileName: text,
    mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp', 'image/heic']),
    bytes: z.int(),
    sha256: text,
    captureSource: z.enum(['PHONE_CAMERA', 'SUPPLIER_SAMPLE', 'CREATOR_SUPPLIED']),
    edited: z.boolean(),
    originalAssetId: id.optional(),
    width: z.int().optional(),
    height: z.int().optional(),
  }),
  response: z.looseObject({
    assetId: id,
    uploadUrl: z.string(),
    uploadHeaders: record,
    expiresAt: timestamp,
  }),
  errors: ['VALIDATION_FAILED', 'MEDIA_TYPE_UNSUPPORTED', 'MEDIA_PROVENANCE_REQUIRED'],
});

/** Tell the server the bytes are uploaded. The server reads the object, checks magic bytes, size, hash and pixel size, then queues derived-size generation. */
export const completeMediaUpload = operation({
  id: 'completeMediaUpload',
  method: 'POST',
  path: '/media-uploads/{assetId}/completion',
  stage: 'A',
  module: 'media',
  auth: { kind: 'staff', permission: 'media.upload' },
  idempotencyKey: true,
  success: 200,
  response: z.looseObject({
    assetId: id,
    status: z.enum(['PROCESSING', 'REJECTED']),
    problems: z.array(record),
  }),
  errors: ['MEDIA_TYPE_UNSUPPORTED', 'MEDIA_RESOLUTION_TOO_LOW', 'VALIDATION_FAILED'],
});

/** Reserve up to 100 uploads in one call (for example a supplier-sample shoot). Each item has the same rules as a single upload; the response lists one slot or one problem per item. */
export const createMediaBulkUpload = operation({
  id: 'createMediaBulkUpload',
  method: 'POST',
  path: '/media-bulk-uploads',
  stage: 'A',
  module: 'media',
  auth: { kind: 'staff', permission: 'media.upload' },
  idempotencyKey: true,
  success: 201,
  body: z.strictObject({
    items: z.array(record),
    targetVariantId: id.optional(),
  }),
  response: z.looseObject({
    items: z.array(record),
  }),
  errors: ['VALIDATION_FAILED'],
});

/** List assets for review and reuse. */
export const listMediaAssets = operation({
  id: 'listMediaAssets',
  method: 'GET',
  path: '/media-assets',
  stage: 'A',
  module: 'media',
  auth: { kind: 'staff', permission: 'media.upload' },
  idempotencyKey: false,
  success: 200,
  query: z.strictObject({
    status: z.enum(['PROCESSING', 'READY', 'APPROVED', 'REJECTED']).optional(),
    kind: z.enum(['PRODUCT_PHOTO', 'LOOK_PHOTO', 'PAGE_IMAGE']).optional(),
    variantId: id.optional(),
    uploadedBy: id.optional(),
    cursor: z.string().optional(),
    limit: limit.optional(),
  }),
  response: z.looseObject({
    items: z.array(
      z.looseObject({
        assetId: id,
        status: z.string(),
        kind: z.string(),
        url: z.string().nullable(),
        fileName: z.string(),
        captureSource: z.string(),
        edited: z.boolean(),
        shotType: z.string().nullable(),
        variantId: id.nullable(),
        variantTitle: z.string().nullable(),
        uploadedBy: z.string(),
        uploadedById: id.nullable(),
        createdAt: timestamp,
        width: z.int().nullable(),
        height: z.int().nullable(),
      }),
    ),
    nextCursor: z.string().nullable(),
  }),
  errors: ['VALIDATION_FAILED'],
});

/** One asset with provenance, derived sizes and approval state. */
export const getMediaAsset = operation({
  id: 'getMediaAsset',
  method: 'GET',
  path: '/media-assets/{assetId}',
  stage: 'A',
  module: 'media',
  auth: { kind: 'staff', permission: 'media.upload' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    assetId: id,
    status: z.enum(['PROCESSING', 'READY', 'APPROVED', 'REJECTED']),
    captureSource: z.enum(['PHONE_CAMERA', 'SUPPLIER_SAMPLE', 'CREATOR_SUPPLIED']),
    edited: z.boolean(),
    originalAssetId: id.nullable(),
    uploadedBy: id,
    approvedBy: id.nullable(),
    approvedAt: timestamp.nullable(),
    derived: z.array(
      z.looseObject({
        size: z.string(),
        format: z.string(),
        url: z.string(),
        bytes: z.int(),
        width: z.int(),
        height: z.int(),
      }),
    ),
    duplicateOf: id.nullable(),
    url: z.string().nullable(),
    fileName: z.string(),
  }),
  errors: ['RESOURCE_NOT_FOUND'],
});

/** Approve or reject an asset. An edited asset must be approved by someone other than the uploader. */
export const decideMediaAsset = operation({
  id: 'decideMediaAsset',
  method: 'POST',
  path: '/media-assets/{assetId}/approvals',
  stage: 'A',
  module: 'media',
  auth: { kind: 'staff', permission: 'media.approve' },
  idempotencyKey: true,
  success: 200,
  body: z.strictObject({
    decision: z.enum(['APPROVED', 'REJECTED']),
    reason: text.optional(),
    shotType: z.enum(['FRONT', 'BACK', 'DETAIL', 'ON_MODEL', 'FLAT', 'LABEL']).optional(),
  }),
  response: z.looseObject({
    assetId: id,
    status: z.enum(['APPROVED', 'REJECTED']),
    colourReady: z.boolean(),
  }),
  errors: ['APPROVAL_SELF_NOT_ALLOWED', 'MEDIA_PROVENANCE_REQUIRED', 'STATE_INVALID_TRANSITION', 'RESOURCE_NOT_FOUND'],
});

/** Replace the ordered list of approved assets shown on a colour. */
export const setColourMedia = operation({
  id: 'setColourMedia',
  method: 'PUT',
  path: '/product-colours/{variantId}/media',
  stage: 'A',
  module: 'media',
  auth: { kind: 'staff', permission: 'media.upload' },
  idempotencyKey: true,
  success: 200,
  body: z.strictObject({
    items: z.array(z.strictObject({ assetId: id, shotType: text, position: z.int() })),
  }),
  response: z.looseObject({
    variantId: id,
    items: z.array(z.looseObject({ assetId: id, shotType: z.string(), position: z.int() })),
    missingShots: z.array(z.string()),
  }),
  errors: ['VALIDATION_FAILED', 'RESOURCE_NOT_FOUND'],
});

/** Signed, short-lived download of the private original (with its metadata) for review or dispute. Every call writes an audit row. */
export const getMediaDownload = operation({
  id: 'getMediaDownload',
  method: 'GET',
  path: '/media-assets/{assetId}/downloads',
  stage: 'A',
  module: 'media',
  auth: { kind: 'staff', permission: 'media.approve' },
  idempotencyKey: false,
  success: 200,
  query: z.strictObject({
    variant: z.enum(['ORIGINAL', 'CARD', 'DETAIL', 'ZOOM']).optional(),
  }),
  response: z.looseObject({
    url: z.string(),
    expiresAt: timestamp,
  }),
  errors: ['RESOURCE_NOT_FOUND', 'AUTH_FORBIDDEN'],
});

/** Reports of assets unreferenced for 30 days, produced by a scheduled job. */
export const listMediaOrphanReports = operation({
  id: 'listMediaOrphanReports',
  method: 'GET',
  path: '/media-orphan-reports',
  stage: 'B',
  module: 'media',
  auth: { kind: 'staff', permission: 'media.approve' },
  idempotencyKey: false,
  success: 200,
  query: z.strictObject({
    cursor: z.string().optional(),
    limit: limit.optional(),
  }),
  response: z.looseObject({
    items: z.array(
      z.looseObject({ reportId: id, generatedAt: timestamp, assetCount: z.int(), bytes: z.int(), status: z.string() }),
    ),
    nextCursor: z.string().nullable(),
  }),
  errors: ['VALIDATION_FAILED'],
});

/** Approve deletion of the listed assets. Nothing is deleted without this approval; deletion follows the maker-checker flow. */
export const decideMediaOrphanReport = operation({
  id: 'decideMediaOrphanReport',
  method: 'POST',
  path: '/media-orphan-reports/{reportId}/approvals',
  stage: 'B',
  module: 'media',
  auth: { kind: 'staff', permission: 'media.approve' },
  idempotencyKey: true,
  success: 202,
  body: z.strictObject({
    decision: z.enum(['APPROVED', 'REJECTED']),
    excludedAssetIds: z.array(id).optional(),
  }),
  response: z.looseObject({
    approvalId: id,
    stateCode: z.enum(['APPROVAL_REQUIRED']),
  }),
  errors: ['APPROVAL_SELF_NOT_ALLOWED', 'STATE_INVALID_TRANSITION', 'RESOURCE_NOT_FOUND'],
});
