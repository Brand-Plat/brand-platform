# Attribution and commissions — module guide for agents

Read ../../STAGES.md first. Implement only requirements tagged with the current stage or earlier. This module's first stage is A; do not create code, tables or flags for it while the current stage is earlier.

- Owns tables: attribution.attribution_touches, order_attributions, creator_codes; [B] commission_entries, creator_statements, creator_payouts, payout_batches, withholding_rules ([D] campaignId on touches and order attribution)
- Publishes events: touch.recorded, order.attributed; [B] commission.accrued, commission.reversed, statement.issued, payout.paid
- Consumes events: order.placed, line.delivered, return.received, look.published
- May call (facades only): creators, promotions (creator code validity), ledger (via events), permissions
- Business rules: BR-CRE-005, BR-CRE-006, BR-CRE-007, BR-PRC-005, BR-PRC-007
- Errors used: PROMO_CODE_INVALID, STATE_INVALID_TRANSITION, APPROVAL_REQUIRED, CONFLICT_DUPLICATE, RESOURCE_NOT_FOUND
- Permissions: attribution.view, finance.payout.approve, creators.manage, finance.rules.edit, finance.view
- Config keys: ATTRIBUTION_WINDOW_DAYS, COMMISSION_HOLD_DAYS, COMMISSION_PAYOUT_CYCLE, COMMISSION_MIN_PAYOUT_MINOR, CREATOR_WITHHOLDING_ENABLED

## Invariants
- An order is attributed to at most one creator
- Commission is never negative and never exceeds the attributable base
- Self-purchases earn nothing

## Layout
`apps/server/src/modules/attribution/{domain,infra,http}` with a public `index.ts` facade. Domain code has no framework, database or cross-module imports (see ../../../AGENTS.md).

## Before coding
Read SPEC.md and TESTS.md here, ../../architecture/STATE_MACHINES.md, ../../architecture/DATA_SCHEMA_STAGE_A.md, ../../ethiopia/README.md. Write the acceptance tests first, and keep any migration aligned with the Stage A DDL in DATA_SCHEMA_STAGE_A.md (the SQL tests in tests/sql must still pass).
