# Recommendations — module guide for agents

Read ../../STAGES.md first. Implement only requirements tagged with the current stage or earlier. This module's first stage is C; do not create code, tables or flags for it while the current stage is earlier.

- Owns tables: [C] recommendations.recommendation_models, co_view_counts, recommendation_profiles
- Publishes events: (none)
- Consumes events: catalogue.changed, stock.changed, order.placed, privacy.request_completed, consent.changed
- May call (facades only): catalogue (facade), analytics-events (aggregates), identity (consent)
- Errors used: VALIDATION_FAILED
- Permissions: (none: customer routes only)
- Config keys: PRIVACY_PERSONALISATION_DELETE_HOURS

## Invariants
- Only ACTIVE, available products are recommended
- Personal recommendations are never served without PERSONALISATION consent

## Layout
`apps/server/src/modules/recommendations/{domain,infra,http}` with a public `index.ts` facade. Domain code has no framework, database or cross-module imports (see ../../../AGENTS.md).

## Before coding
Read SPEC.md and TESTS.md here, ../../api/contracts/stage-c.md for the routes, ../../architecture/DATA_SCHEMA_STAGE_B_TO_E.md (Stage C tables), ../../ethiopia/README.md. Write the acceptance tests first, and keep any migration aligned with the Stage C DDL in DATA_SCHEMA_STAGE_B_TO_E.md (the SQL tests in tests/sql must still pass).
