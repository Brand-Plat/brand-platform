# Invoicing and fiscal adapter — module guide for agents

Read ../../STAGES.md first. Implement only requirements tagged with the current stage or earlier.

- Owns tables: invoicing.number_series, fiscal_documents, fiscal_lines, fiscal_events, fiscal_queue
- Publishes events: invoice.issued, invoice.registered, invoice.rejected, creditnote.registered
- Consumes events: order.approved (draft), line.shipped or line.delivered (issue), refund.approved (credit note)
- May call (facades only): orders (snapshot read), identity (buyer block via vault)
- Business rules: BR-FIS-001..005
- Errors used: FISCAL_REGISTRATION_PENDING, FISCAL_REGISTRATION_REJECTED
- Permissions: finance.fiscal
- Config keys: FISCAL_ADAPTER, FISCAL_ISSUE_TRIGGER, FISCAL_REQUIRE_REGISTRATION_BEFORE_DISPATCH, FISCAL_QUEUE_ALERT_MINUTES

## Invariants
- Documents immutable
- Never reuse or skip a number on retry
- Buyer data encrypted and minimal

## Layout
`apps/server/src/modules/invoicing/{domain,infra,http}` with a public `index.ts` facade. Domain code has no framework, database or cross-module imports (see ../../../AGENTS.md).

## Before coding
Read SPEC.md and TESTS.md here, ../../architecture/STATE_MACHINES.md, ../../architecture/DATA_SCHEMA.md (invoicing section), ../../ethiopia/README.md. Write the acceptance tests first.
