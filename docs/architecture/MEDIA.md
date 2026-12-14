# Media

Product images are produced **outside the platform** (capture and AI clean-up in separate workflows). The platform ingests, validates, stores and serves them, and records provenance. AI may fix background, lighting and cropping only; never colour, texture, shape or fit.

## Ingestion [A]
- Staff upload through the back-office (single or bulk with a spreadsheet mapping file names to SKUs and shot types). Upload goes to private object storage via a pre-signed URL; the server verifies the object after upload.
- Required shots before activation (configurable per category): front, back, side or detail, label, fabric close-up, and one on-model or size-reference shot where available. The activation gate checks completeness.
- Validation: accepted upload formats (`JPEG`, `PNG`, `WebP`, `HEIC`) are governed by [the media module specification](../modules/media/SPEC.md) (`MED-001`) and [the media API contract](../api/contracts/media.md); maximum `IMAGE_MAX_MB` (20 MB), minimum `IMAGE_MIN_SHORT_SIDE_PX`, aspect ratios allowed list, checksum, duplicate detection by hash, no embedded location metadata (stripped), colour profile normalised.
- Provenance fields: `captureSource` (WAREHOUSE_STATION, CREATOR_SUPPLIED, EXTERNAL_STUDIO), `edited` (bool), `edit_tool_note`, `originalAssetId` (the unedited file is kept), `uploadedBy`, `approvedBy`, `approvedAt`.
- Approval: a catalogue reviewer compares the processed image with the original and the physical item (colour check against a reference card) before `product_media.approved` becomes true.

## Derivatives [A]
Created at upload by a worker (libvips or equivalent): fixed widths (for example 320, 640, 960, 1440), derivative formats (`WebP` and `JPEG` fallback) governed by [the media module specification](../modules/media/SPEC.md) (`MED-005`), blurred low-quality placeholders. Names derive from the content hash so URLs are immutable and cacheable with `Cache-Control: public, max-age=31536000, immutable`.

## Storage [A]
Buckets: `public-media` (derivatives and originals of product images), `private-docs` (invoices, exports, contracts), `backups` (client-side encrypted; separate credentials). Creator photos (people) live in a private bucket until published, and are personal data (see ../security/PRIVACY_AND_RETENTION.md).

## Serving [A]
Storefront uses responsive image sets and lazy loading; page-weight budget enforced in CI (list pages target under about 600 KB first load); data-saver mode serves smaller widths. CDN mode 2 for static assets only after reachability tests (hosting doc). Until the media module ships, editorial images are served by `next/image` from `apps/storefront/public/media/` on the application origin; no image or video is requested from an offshore service (ADR-0044).

## Bulk import [A]
CSV templates for products, sizes, prices and image mappings; dry-run validation with row-level errors; idempotent by SKU; audit logged; large imports run as jobs.

## Tests
Validation rules; hash duplicate detection; metadata stripping; derivative generation determinism; activation gate blocks incomplete shot sets; provenance required; originals retained; bulk import dry-run error reporting.
