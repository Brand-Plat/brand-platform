# Payments — module guide for agents

Read ../../STAGES.md first. Implement only requirements tagged with the current stage or earlier.

- Owns tables: payments.payment_intents, payment_attempts, provider_events, refunds; [A] provider_settlements, reconciliation_items
- Publishes events: payment.intent_created, payment.requires_action, payment.succeeded, payment.failed, payment.expired, payment.unknown, payment.late_success, refund.requested, refund.approved, refund.submitted, refund.succeeded, refund.failed, refund.manual_required
- Consumes events: order.placed, order.cancelled
- May call (facades only): orders, inventory (reservations), ledger (via events), permissions (approvals), invoicing (credit note via events)
- Business rules: BR-PAY-001..007, BR-RFD-001..006, BR-CHK-008, BR-CHK-009
- Errors used: PAYMENT_*, REFUND_*, APPROVAL_REQUIRED, IDEMPOTENCY_KEY_REUSED
- Permissions: orders.refund.request, orders.refund.approve, finance.view, finance.payment.match
- Config keys: PAYMENT_PRIMARY_PROVIDER, PAYMENT_UNKNOWN_HOLD_MAX_MINUTES, PAYMENT_VERIFY_MARGIN_MINUTES, REFUND_APPROVAL_THRESHOLD_MINOR, REFUND_TRIGGER_MODE

## Invariants
- Never approve on webhook alone
- Screenshots are never evidence
- Webhook handler does only verification and enqueue
- No raw provider payload with personal data is stored

## Layout
`apps/server/src/modules/payments/{domain,infra,http}` with a public `index.ts` facade. Domain code has no framework, database or cross-module imports (see ../../../AGENTS.md).

## Before coding
Read SPEC.md and TESTS.md here, ../../architecture/STATE_MACHINES.md, ../../architecture/DATA_SCHEMA.md (payments section), ../../ethiopia/README.md. Write the acceptance tests first.
