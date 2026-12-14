# Support — module guide for agents

Read ../../STAGES.md first. Implement only requirements tagged with the current stage or earlier. This module's first stage is A; do not create code, tables or flags for it while the current stage is earlier.

- Owns tables: support.cases, case_notes, view_as_sessions
- Publishes events: case.opened, case.resolved
- Consumes events: return.requested, refund.manual_required, delivery.failed, login.flagged, payment.unknown
- May call (facades only): identity (vault read through audited facade), orders, payments, returns, permissions
- Business rules: BR-SEC-001..004 (audit and privacy)
- Errors used: AUTH_FORBIDDEN, VALIDATION_FAILED
- Permissions: support.case, support.view_as, support.pii.reveal
- Config keys: SUPPORT_FIRST_RESPONSE_HOURS, SUPPORT_VIEW_AS_MAX_MINUTES

## Invariants
- Every personal-data reveal and every view-as session is audited with a reason
- Notes never store payment identifiers or full ID numbers
- View-as sessions are read-only and time-limited

## Layout
`apps/server/src/modules/support/{domain,infra,http}` with a public `index.ts` facade. Domain code has no framework, database or cross-module imports (see ../../../AGENTS.md).

## Before coding
Read SPEC.md and TESTS.md here, ../../architecture/STATE_MACHINES.md, ../../architecture/DATA_SCHEMA_STAGE_A.md, ../../ethiopia/README.md. Write the acceptance tests first, and keep any migration aligned with the Stage A DDL in DATA_SCHEMA_STAGE_A.md (the SQL tests in tests/sql must still pass).
