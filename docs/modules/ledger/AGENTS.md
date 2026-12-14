# Ledger — module guide for agents

Read ../../STAGES.md first. Implement only requirements tagged with the current stage or earlier.

- Owns tables: ledger.accounts, periods, journal_entries, journal_lines
- Publishes events: journal.posted
- Consumes events: payment.succeeded, line.delivered, refund.succeeded, purchase.received, landed_cost.finalised, return.inspected
- May call (facades only): (none; consumes events)
- Business rules: BR-RFD-002, BR-PRV-001
- Errors used: SYSTEM_INTERNAL_ERROR (posting failures alert)
- Permissions: finance.view, finance.period.lock, finance.export
- Config keys: LEDGER_REVENUE_TRIGGER, LEDGER_COST_METHOD

## Invariants
- No direct identifiers
- Amounts are bigint santim
- Corrections are new entries, never edits

## Layout
`apps/server/src/modules/ledger/{domain,infra,http}` with a public `index.ts` facade. Domain code has no framework, database or cross-module imports (see ../../../AGENTS.md).

## Before coding
Read SPEC.md and TESTS.md here, ../../architecture/STATE_MACHINES.md, ../../architecture/DATA_SCHEMA.md (ledger section), ../../ethiopia/README.md. Write the acceptance tests first.
