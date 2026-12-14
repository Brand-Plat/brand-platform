# Fit — module guide for agents

Read ../../STAGES.md first. Implement only requirements tagged with the current stage or earlier. This module's first stage is C; do not create code, tables or flags for it while the current stage is earlier.

- Owns tables: [C] fit.fit_feedback, fit_summaries
- Publishes events: fit.summary_changed
- Consumes events: line.delivered, return.inspected, privacy.request_completed
- May call (facades only): orders, returns (reason codes), catalogue (size chart)
- Errors used: REVIEW_NOT_ELIGIBLE, CONFLICT_DUPLICATE, VALIDATION_FAILED
- Permissions: (none: customer routes only)
- Config keys: FIT_MIN_SAMPLE

## Invariants
- One feedback row per delivered order line
- A summary is shown only above FIT_MIN_SAMPLE

## Layout
`apps/server/src/modules/fit/{domain,infra,http}` with a public `index.ts` facade. Domain code has no framework, database or cross-module imports (see ../../../AGENTS.md).

## Before coding
Read SPEC.md and TESTS.md here, ../../api/contracts/stage-c.md for the routes, ../../architecture/DATA_SCHEMA_STAGE_B_TO_E.md (Stage C tables), ../../ethiopia/README.md. Write the acceptance tests first, and keep any migration aligned with the Stage C DDL in DATA_SCHEMA_STAGE_B_TO_E.md (the SQL tests in tests/sql must still pass).
