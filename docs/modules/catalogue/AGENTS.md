# Catalogue — module guide for agents

Read ../../STAGES.md first. Implement only requirements tagged with the current stage or earlier.

- Owns tables: catalogue.brands, categories, size_charts, size_chart_rows, product_models, product_colours, product_sizes
- Publishes events: catalogue.changed
- Consumes events: media.ready, batch.accepted (gate inputs)
- May call (facades only): pricing (price read), inventory (availability read), media (gate), receiving-qc (gate)
- Business rules: BR-STK-003, BR-STK-004, BR-STK-008, BR-LOC-001
- Errors used: CONTENT_NOT_PUBLISHED, VALIDATION_FAILED, CATALOGUE_OFFER_NOT_FOUND, CATALOGUE_OFFER_UNAVAILABLE
- Permissions: catalogue.edit, catalogue.activate
- Config keys: PRICE_MUST_BE_WHOLE_BIRR, IMAGE_REQUIRED_SHOTS, LOCAL_CONTENT_GUARD_MODE

## Invariants
- SKU and slug are never reused
- Ids are UUIDv7 and are the only references; contract names are productId, variantId, offerId (ADR-0028)
- Size rows are never deleted; retire instead
- Public reads never include DRAFT, HIDDEN or RETIRED colours
- No personal data in this module

## Layout
`apps/server/src/modules/catalogue/{domain,infra,http}` with a public `index.ts` facade. Domain code has no framework, database or cross-module imports (see ../../../AGENTS.md).

## Before coding
Read SPEC.md and TESTS.md here, ../../architecture/STATE_MACHINES.md, ../../architecture/DATA_SCHEMA.md (catalogue section), ../../ethiopia/README.md. Write the acceptance tests first.
