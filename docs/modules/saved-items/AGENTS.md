# Saved items — module guide for agents

Read ../../STAGES.md first. Implement only requirements tagged with the current stage or earlier. This module's first stage is C; do not create code, tables or flags for it while the current stage is earlier.

- Owns tables: [C] saved_items.saved_items, boards; [E] board_shares
- Publishes events: (none)
- Consumes events: catalogue.changed, stock.changed, privacy.request_completed
- May call (facades only): catalogue (CAT-016 resolve), identity
- Errors used: VALIDATION_FAILED, RESOURCE_NOT_FOUND, STATE_INVALID_TRANSITION
- Permissions: (none: customer routes only)
- Config keys: SAVED_ITEMS_MAX_PER_CUSTOMER, BOARDS_MAX_PER_CUSTOMER

## Invariants
- A saved item always has a variant id; an offer id alone is never stored
- At most one saved item per customer and variant
- A board belongs to one customer

## Layout
`apps/server/src/modules/saved-items/{domain,infra,http}` with a public `index.ts` facade. Domain code has no framework, database or cross-module imports (see ../../../AGENTS.md).

## Before coding
Read SPEC.md and TESTS.md here, ../../api/contracts/stage-c.md for the routes, ../../architecture/DATA_SCHEMA_STAGE_B_TO_E.md (Stage C tables), ../../ethiopia/README.md. Write the acceptance tests first, and keep any migration aligned with the Stage C DDL in DATA_SCHEMA_STAGE_B_TO_E.md (the SQL tests in tests/sql must still pass).
