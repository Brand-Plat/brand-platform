# Content and pages — module guide for agents

Read ../../STAGES.md first. Implement only requirements tagged with the current stage or earlier. This module's first stage is A; do not create code, tables or flags for it while the current stage is earlier.

- Owns tables: content.pages, blocks, page_versions, campaign_slots; [D] campaigns, campaign_items
- Publishes events: content.published
- Consumes events: catalogue.changed, look.published, look.unpublished
- May call (facades only): media, catalogue (product references), permissions
- Business rules: BR-CRE-004 (disclosure on content)
- Errors used: CONTENT_NOT_PUBLISHED, RESOURCE_NOT_FOUND, STATE_INVALID_TRANSITION
- Permissions: content.edit, content.publish
- Config keys: PAGE_WEIGHT_BUDGET_KB, CONTENT_PREVIEW_TTL_MINUTES

## Invariants
- Published versions are immutable
- A page is served only from its latest published version
- Block payloads reference products by id, never by copied price

## Layout
`apps/server/src/modules/content/{domain,infra,http}` with a public `index.ts` facade. Domain code has no framework, database or cross-module imports (see ../../../AGENTS.md).

## Before coding
Read SPEC.md and TESTS.md here, ../../architecture/STATE_MACHINES.md, ../../architecture/DATA_SCHEMA_STAGE_A.md, ../../ethiopia/README.md. Write the acceptance tests first, and keep any migration aligned with the Stage A DDL in DATA_SCHEMA_STAGE_A.md (the SQL tests in tests/sql must still pass).
