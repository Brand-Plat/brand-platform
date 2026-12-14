# Risk and fraud — module guide for agents

Read ../../STAGES.md first. Implement only requirements tagged with the current stage or earlier. This module's first stage is A; do not create code, tables or flags for it while the current stage is earlier.

- Owns tables: risk.rules, decisions, labels, risk_reviews, dry_runs
- Publishes events: risk.decision
- Consumes events: checkout.started, payment.failed, login.flagged, return.requested, order.placed
- May call (facades only): identity (device and account age signals via facade), orders, payments, config
- Business rules: BR-CHK new-account cap, BR-PAY (step-up)
- Errors used: RISK_REVIEW_REQUIRED, RISK_STEP_UP_REQUIRED, APPROVAL_REQUIRED, APPROVAL_SELF_NOT_ALLOWED, AUTH_OTP_EXPIRED, AUTH_OTP_INVALID, AUTH_OTP_RATE_LIMITED, RESOURCE_NOT_FOUND, RISK_DRY_RUN_REQUIRED, STATE_INVALID_TRANSITION
- Permissions: risk.rules.edit, risk.review
- Config keys: CHECKOUT_NEW_ACCOUNT_MAX_MINOR, RISK_REVIEW_SLA_MINUTES

## Invariants
- Every decision stores the rule ids and inputs that produced it (explainable)
- A rule change never alters past decisions
- Review outcomes become labels used to test rules

## Layout
`apps/server/src/modules/risk/{domain,infra,http}` with a public `index.ts` facade. Domain code has no framework, database or cross-module imports (see ../../../AGENTS.md).

## Before coding
Read SPEC.md and TESTS.md here, ../../architecture/STATE_MACHINES.md, ../../architecture/DATA_SCHEMA_STAGE_A.md, ../../ethiopia/README.md. Write the acceptance tests first, and keep any migration aligned with the Stage A DDL in DATA_SCHEMA_STAGE_A.md (the SQL tests in tests/sql must still pass).
