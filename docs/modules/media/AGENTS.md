# Media — module guide for agents

Read ../../STAGES.md first. Implement only requirements tagged with the current stage or earlier. This module's first stage is A; do not create code, tables or flags for it while the current stage is earlier.

- Owns tables: media.media_assets, media.product_media, media.derived_assets
- Publishes events: media.ready, media.rejected
- Consumes events: catalogue.changed (shot requirements), look.published (pin look assets)
- May call (facades only): ObjectStore seam, permissions (approve), catalogue (colour existence)
- Business rules: BR-QC-001 (indirect), BR-CRE-003
- Errors used: MEDIA_RESOLUTION_TOO_LOW, MEDIA_TYPE_UNSUPPORTED, MEDIA_PROVENANCE_REQUIRED, APPROVAL_SELF_NOT_ALLOWED, RESOURCE_NOT_FOUND, STATE_INVALID_TRANSITION
- Permissions: media.upload, media.approve
- Config keys: IMAGE_MIN_SHORT_SIDE_PX, IMAGE_MAX_MB, IMAGE_REQUIRED_SHOTS, PAGE_WEIGHT_BUDGET_KB

## Invariants
- Original uploads are never overwritten; edits are new assets pointing at originalAssetId
- A media asset served publicly has an approvedAt timestamp
- Object keys contain no personal data and no customer ids

## Layout
`apps/server/src/modules/media/{domain,infra,http}` with a public `index.ts` facade. Domain code has no framework, database or cross-module imports (see ../../../AGENTS.md).

## Before coding
Read SPEC.md and TESTS.md here, ../../architecture/STATE_MACHINES.md, ../../architecture/DATA_SCHEMA_STAGE_A.md, ../../ethiopia/README.md. Write the acceptance tests first, and keep any migration aligned with the Stage A DDL in DATA_SCHEMA_STAGE_A.md (the SQL tests in tests/sql must still pass).
