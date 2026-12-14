# Pricing — module guide for agents

Read ../../STAGES.md first. Implement only requirements tagged with the current stage or earlier.

- Owns tables: pricing.vat_rates, pricing.prices
- Publishes events: price.changed
- Consumes events: landed_cost.finalised (margin guard)
- May call (facades only): catalogue (colour and category), permissions (approvals), receiving-qc/purchasing (cost read)
- Business rules: BR-PRC-001..004, BR-PRC-006
- Errors used: VALIDATION_FAILED, APPROVAL_REQUIRED
- Permissions: pricing.edit, admin.config
- Config keys: PRICE_MUST_BE_WHOLE_BIRR, PRICE_COMPARE_AT_MIN_DAYS, MARGIN_FLOOR_BPS

## Invariants
- Money is integer santim
- History is never edited
- No personal data

## Layout
`apps/server/src/modules/pricing/{domain,infra,http}` with a public `index.ts` facade. Domain code has no framework, database or cross-module imports (see ../../../AGENTS.md).

## Before coding
Read SPEC.md and TESTS.md here, ../../architecture/STATE_MACHINES.md, ../../architecture/DATA_SCHEMA.md (pricing section), ../../ethiopia/README.md. Write the acceptance tests first.
