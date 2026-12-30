# API contracts: Media uploads, approval and downloads

Conventions, field types and the rules every route here obeys are in [README.md](README.md). This file is the only place these routes are defined; [../API_SURFACE.md](../API_SURFACE.md) lists them.

## Contents

- [`POST /media-uploads`: createMediaUpload](#post-media-uploads-createmediaupload)
- [`POST /media-uploads/{assetId}/completion`: completeMediaUpload](#post-media-uploadsassetidcompletion-completemediaupload)
- [`POST /media-bulk-uploads`: createMediaBulkUpload](#post-media-bulk-uploads-createmediabulkupload)
- [`GET /media-assets`: listMediaAssets](#get-media-assets-listmediaassets)
- [`GET /media-assets/{assetId}`: getMediaAsset](#get-media-assetsassetid-getmediaasset)
- [`POST /media-assets/{assetId}/approvals`: decideMediaAsset](#post-media-assetsassetidapprovals-decidemediaasset)
- [`PUT /product-colours/{variantId}/media`: setColourMedia](#put-product-coloursvariantidmedia-setcolourmedia)
- [`GET /media-assets/{assetId}/downloads`: getMediaDownload](#get-media-assetsassetiddownloads-getmediadownload)
- [`GET /media-orphan-reports`: listMediaOrphanReports](#get-media-orphan-reports-listmediaorphanreports)
- [`POST /media-orphan-reports/{reportId}/approvals`: decideMediaOrphanReport](#post-media-orphan-reportsreportidapprovals-decidemediaorphanreport)

### `POST /media-uploads`: createMediaUpload

Stage [A] · module `media` · auth: staff session, permission `media.upload` · `Idempotency-Key` required · success `201` · requirements MED-001, MED-002, MED-003

Reserve an asset id and a short-lived signed upload target. The file bytes go straight to the object store through the `ObjectStore` seam; nothing is accepted as an asset until completion succeeds.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `kind` | enum(PRODUCT_PHOTO,LOOK_PHOTO,PAGE_IMAGE) | yes | Where the asset will be used |
| `fileName` | string | yes | 1 to 200 characters, no path separators |
| `mimeType` | enum(image/jpeg,image/png,image/webp,image/heic) | yes | Declared type; verified later by magic bytes |
| `bytes` | int | yes | 1 to `IMAGE_MAX_MB` |
| `sha256` | string | yes | 64 lowercase hex of the file |
| `captureSource` | enum(PHONE_CAMERA,SUPPLIER_SAMPLE,CREATOR_SUPPLIED) | yes | Provenance, required (MED-003) |
| `edited` | bool | yes | True when AI or manual clean-up was applied |
| `originalAssetId` | id | no | Required when `edited` is true |
| `width` | int | no | Declared pixels, checked at completion |
| `height` | int | no | Declared pixels, checked at completion |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `assetId` | id | yes | The reserved asset |
| `uploadUrl` | url | yes | Signed, single-use, expires in 15 minutes |
| `uploadHeaders` | object | yes | Headers the client must send with the upload |
| `expiresAt` | timestamp | yes | UTC |

**Errors:** `VALIDATION_FAILED`, `MEDIA_TYPE_UNSUPPORTED`, `MEDIA_PROVENANCE_REQUIRED`

A repeated `sha256` of an already approved asset returns the existing `assetId` with `duplicateOf` set instead of a new upload target (MED-008).

### `POST /media-uploads/{assetId}/completion`: completeMediaUpload

Stage [A] · module `media` · auth: staff session, permission `media.upload` · `Idempotency-Key` required · success `200` · requirements MED-001, MED-002, MED-004, MED-005

Tell the server the bytes are uploaded. The server reads the object, checks magic bytes, size, hash and pixel size, then queues derived-size generation.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `assetId` | id | yes |  |
| `status` | enum(PROCESSING,REJECTED) | yes | REJECTED assets are kept for 30 days for audit and never served |
| `problems` | array<problem> | yes | Present when rejected; each has `code` and `detail` |

**Errors:** `MEDIA_TYPE_UNSUPPORTED`, `MEDIA_RESOLUTION_TOO_LOW`, `VALIDATION_FAILED`

Derived sizes (thumbnail, card, detail, zoom) in WebP and JPEG are produced by a background job; EXIF GPS and device identifiers are stripped from derivatives and kept only in the private original (MED-004).

### `POST /media-bulk-uploads`: createMediaBulkUpload

Stage [A] · module `media` · auth: staff session, permission `media.upload` · `Idempotency-Key` required · success `201` · requirements MED-001, MED-003, MED-008

Reserve up to 100 uploads in one call (for example a supplier-sample shoot). Each item has the same rules as a single upload; the response lists one slot or one problem per item.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | 1 to 100 items; each item uses the fields of `POST /media-uploads` |
| `targetVariantId` | id | no | Optional colour the batch is for |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | One entry per input item in the same order: `assetId`, `uploadUrl`, `expiresAt`, or `problem` |

**Errors:** `VALIDATION_FAILED`

A bad item does not fail the others; the call succeeds with per-item problems.

### `GET /media-assets`: listMediaAssets

Stage [A] · module `media` · auth: staff session, permission `media.upload` · no idempotency key · success `200` · requirements MED-003, MED-006

List assets for review and reuse.

**Query parameters**

| Field | Type | Required | Rules |
|---|---|---|---|
| `status` | enum(PROCESSING,READY,APPROVED,REJECTED) | no | Filter |
| `kind` | enum(PRODUCT_PHOTO,LOOK_PHOTO,PAGE_IMAGE) | no | Filter |
| `variantId` | id | no | Assets attached to this colour |
| `uploadedBy` | id | no | Staff member |
| `cursor` | string | no | Opaque |
| `limit` | int | no | 1 to 100, default 50 |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | Asset summaries (`assetId`, `status`, `kind`, `captureSource`, `edited`, `uploadedBy`, `createdAt`) |
| `nextCursor` | string\|null | yes |  |

**Errors:** `VALIDATION_FAILED`

Also readable with `media.approve`.

### `GET /media-assets/{assetId}`: getMediaAsset

Stage [A] · module `media` · auth: staff session, permission `media.upload` · no idempotency key · success `200` · requirements MED-003, MED-005, MED-009

One asset with provenance, derived sizes and approval state.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `assetId` | id | yes |  |
| `status` | enum(PROCESSING,READY,APPROVED,REJECTED) | yes |  |
| `captureSource` | enum(PHONE_CAMERA,SUPPLIER_SAMPLE,CREATOR_SUPPLIED) | yes |  |
| `edited` | bool | yes |  |
| `originalAssetId` | id\|null | yes |  |
| `uploadedBy` | id | yes |  |
| `approvedBy` | id\|null | yes |  |
| `approvedAt` | timestamp\|null | yes |  |
| `derived` | array<object> | yes | `size`, `format`, immutable public `url` (content hash in the key, MED-009), `bytes`, `width`, `height` |
| `duplicateOf` | id\|null | yes |  |

**Errors:** `RESOURCE_NOT_FOUND`

Also readable with `media.approve`.

### `POST /media-assets/{assetId}/approvals`: decideMediaAsset

Stage [A] · module `media` · auth: staff session, permission `media.approve` · `Idempotency-Key` required · success `200` · requirements MED-003, MED-006, MED-007

Approve or reject an asset. An edited asset must be approved by someone other than the uploader.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `decision` | enum(APPROVED,REJECTED) | yes | Required |
| `reason` | string | no | Required when rejected, 1 to 500 characters |
| `shotType` | enum(FRONT,BACK,DETAIL,ON_MODEL,FLAT,LABEL) | no | Shot this asset fills; required for product photos |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `assetId` | id | yes |  |
| `status` | enum(APPROVED,REJECTED) | yes |  |
| `colourReady` | bool | yes | True when this approval completed the required shots and `media.ready` was published |

**Errors:** `APPROVAL_SELF_NOT_ALLOWED`, `MEDIA_PROVENANCE_REQUIRED`, `STATE_INVALID_TRANSITION`, `RESOURCE_NOT_FOUND`

`media.ready` is published once per colour, only when every shot in `IMAGE_REQUIRED_SHOTS` is approved (MED-006).

### `PUT /product-colours/{variantId}/media`: setColourMedia

Stage [A] · module `media` · auth: staff session, permission `media.upload` · `Idempotency-Key` required · success `200` · requirements MED-006, MED-008

Replace the ordered list of approved assets shown on a colour.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | Ordered; each has `assetId`, `shotType`, `position` starting at 1 |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `variantId` | id | yes |  |
| `items` | array<object> | yes | Stored list |
| `missingShots` | array<string> | yes | Required shots still without an approved asset |

**Errors:** `VALIDATION_FAILED`, `RESOURCE_NOT_FOUND`

Only approved assets can be attached. Replacing an image creates a new public URL; the old URL keeps serving the old bytes (MED-009).

### `GET /media-assets/{assetId}/downloads`: getMediaDownload

Stage [A] · module `media` · auth: staff session, permission `media.approve` · no idempotency key · success `200` · requirements MED-004

Signed, short-lived download of the private original (with its metadata) for review or dispute. Every call writes an audit row.

**Query parameters**

| Field | Type | Required | Rules |
|---|---|---|---|
| `variant` | enum(ORIGINAL,CARD,DETAIL,ZOOM) | no | Defaults to ORIGINAL |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `url` | url | yes | Signed, expires in 5 minutes |
| `expiresAt` | timestamp | yes |  |

**Errors:** `RESOURCE_NOT_FOUND`, `AUTH_FORBIDDEN`

Public derivatives are served from immutable public URLs and never need this route.

### `GET /media-orphan-reports`: listMediaOrphanReports

Stage [B] · module `media` · auth: staff session, permission `media.approve` · no idempotency key · success `200` · requirements MED-010

Reports of assets unreferenced for 30 days, produced by a scheduled job.

**Query parameters**

| Field | Type | Required | Rules |
|---|---|---|---|
| `cursor` | string | no |  |
| `limit` | int | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `reportId`, `generatedAt`, `assetCount`, `bytes`, `status` (OPEN, APPROVED, CLOSED) |
| `nextCursor` | string\|null | yes |  |

**Errors:** `VALIDATION_FAILED`

### `POST /media-orphan-reports/{reportId}/approvals`: decideMediaOrphanReport

Stage [B] · module `media` · auth: staff session, permission `media.approve` · `Idempotency-Key` required · success `202` · requirements MED-010

Approve deletion of the listed assets. Nothing is deleted without this approval; deletion follows the maker-checker flow.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `decision` | enum(APPROVED,REJECTED) | yes |  |
| `excludedAssetIds` | array<id> | no | Assets to keep |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `approvalId` | id | yes |  |
| `stateCode` | enum(APPROVAL_REQUIRED) | yes | Returned as a pending state until a second person approves |

**Errors:** `APPROVAL_REQUIRED`, `APPROVAL_SELF_NOT_ALLOWED`, `STATE_INVALID_TRANSITION`, `RESOURCE_NOT_FOUND`
