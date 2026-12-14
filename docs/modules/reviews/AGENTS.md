# Reviews — module guide for agents

Read ../../STAGES.md first. Implement only requirements tagged with the current stage or earlier. This module's first stage is C; do not create code, tables or flags for it while the current stage is earlier.

- Owns tables: [C] reviews.reviews, review_votes, review_reports, review_decisions
- Publishes events: review.published, review.rejected
- Consumes events: line.delivered, privacy.request_completed
- May call (facades only): orders (delivered lines), catalogue, media, notifications, identity (erasure)
- Errors used: REVIEW_NOT_ELIGIBLE, CONFLICT_DUPLICATE, STATE_INVALID_TRANSITION, VALIDATION_FAILED
- Permissions: reviews.moderate
- Config keys: REVIEW_EDIT_WINDOW_DAYS

## Invariants
- A review exists only for a delivered order line of the same customer
- Published aggregates are computed from PUBLISHED reviews only
- No review shows a phone number, address or contact name

## Layout
`apps/server/src/modules/reviews/{domain,infra,http}` with a public `index.ts` facade. Domain code has no framework, database or cross-module imports (see ../../../AGENTS.md).

## Before coding
Read SPEC.md and TESTS.md here, ../../api/contracts/stage-c.md for the routes, ../../architecture/DATA_SCHEMA_STAGE_B_TO_E.md (Stage C tables), ../../ethiopia/README.md. Write the acceptance tests first, and keep any migration aligned with the Stage C DDL in DATA_SCHEMA_STAGE_B_TO_E.md (the SQL tests in tests/sql must still pass).
