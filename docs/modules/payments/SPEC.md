# Payments — specification

## Purpose
Payment intents and attempts, provider adapters with capability flags, webhook intake, double verification, unknown state, late success, refunds, reconciliation.

## Source of knowledge and reference study
Medusa and Saleor (payment session lifecycle); Chapa, Telebirr, ArifPay documentation.

## Ethiopia notes
See [PAYMENTS_ET.md](../../ethiopia/PAYMENTS_ET.md).

## Data, events, permissions
Tables: payments.payment_intents, payment_attempts, provider_events, refunds; [A] provider_settlements, reconciliation_items.
Publishes: payment.intent_created, payment.requires_action, payment.succeeded, payment.failed, payment.expired, payment.unknown, payment.late_success, refund.requested, refund.approved, refund.submitted, refund.succeeded, refund.failed, refund.manual_required. Consumes: order.placed, order.cancelled.
Permissions: orders.refund.request, orders.refund.approve, finance.view, finance.payment.match. Configuration: PAYMENT_PRIMARY_PROVIDER, PAYMENT_UNKNOWN_HOLD_MAX_MINUTES, PAYMENT_VERIFY_MARGIN_MINUTES, REFUND_APPROVAL_THRESHOLD_MINOR, REFUND_TRIGGER_MODE. Errors: PAYMENT_*, REFUND_*, APPROVAL_REQUIRED, IDEMPOTENCY_KEY_REUSED.
Business rules: BR-PAY-001..007, BR-RFD-001..006, BR-CHK-008, BR-CHK-009 (../../product/BUSINESS_RULES.md).

## Requirements
Requirement IDs are `PAY-NNN`. Stage tag shows when to implement. Acceptance criteria are Given/When/Then and become tests first.

| ID | Stage | Requirement | Acceptance |
|---|---|---|---|
| PAY-001 | [0] | PaymentProvider interface exposes capability flags (supportsRefund, refundMode, webhookSigned, supportsLookup, asyncConfirmation). | Given a provider with webhookSigned false, when payment verification runs, then the verification path uses lookup only. |
| PAY-002 | [0] | Intent creation and initiation; at most one open intent per order. | Given an open intent, when another is created for the same order, then the database rejects it. |
| PAY-003 | [0] | Webhooks are persisted (whitelisted fields only), deduplicated by provider and event id, and processed asynchronously. | Given a provider webhook event, when the same event arrives twice, then one processing occurs. |
| PAY-004 | [0] | Every payment is verified by authenticity check and by the provider verify call; amount and currency must equal the intent; a provider reference maps to one intent. | Given a payment verification response, when the amount does not match the intent, then the intent is flagged and the order is not approved. |
| PAY-005 | [0] | Payment deadline (`expiresAt` = reservation expiry minus PAYMENT_VERIFY_MARGIN_MINUTES), UNKNOWN state with scheduled re-verification, and a capped stock hold (CONSISTENCY_AND_SAGAS.md §2). | Given verify unavailable or inconclusive at the deadline, when the timeout job runs, then one transaction moves the intent to UNKNOWN, schedules re-verification at 1, 2, 5, 10, 30 minutes then hourly, and extends the reservations once, up to PAYMENT_UNKNOWN_HOLD_MAX_MINUTES. Given verify unavailable before the deadline, when it is retried, then the intent stays PROCESSING. Given the reservations already expired and no answer, when the timeout job runs, then the intent moves to UNKNOWN and no stock is held. |
| PAY-006 | [0] | Late success after expiry re-reserves or auto-refunds. | Given payment success after reservation expiry and no available stock, when reconciliation runs, then an automatic refund is created and the order is cancelled. |
| PAY-007 | [0] | Refund state machine with approval, per-tender bounds and database-enforced refund ≤ captured. | Given a captured payment intent, when refunds summing above captured are committed, then the constraint trigger rejects the last one. |
| PAY-008 | [0] | Chapa sandbox adapter implements the interface including verify and refund where supported. | Given the Chapa sandbox adapter, when the failure matrix tests run, then all matrix cases pass. |
| PAY-010 | [A] | Daily reconciliation of orders, intents, provider transactions and settlements with an exceptions queue. | Given a captured payment with no matching order, when daily reconciliation runs, then an exception is created with an owner. |
| PAY-011 | [A] | Refund reserve monitoring; refunds queue when balance is short; alerts raised. | Given a refund reserve balance below a pending refund, when refund execution runs, then the refund queues and an alert fires. |
| PAY-012 | [A] | Provider health metrics and a routing hook that removes unhealthy methods from checkout. | Given a provider failing 5 of 5 health checks, when checkout methods are requested, then its methods are hidden with a notice. |
| PAY-013 | [B] | Second provider with signed webhooks and refund path; failover routing. | Given provider A down, then new intents use provider B. |
| PAY-014 | [B] | Card payments if an acquirer is available. | Given an international card, then 3-D Secure flow completes via the provider. |

The number after PAY-008 is retired (manual bank transfer dropped, 2026-12-17) and is not reused.

## State machines
See ../../architecture/STATE_MACHINES.md for this module's machines. Transitions not listed are illegal.

## Out of scope for the current stage
Everything tagged with a later stage. Keep the interfaces compatible; do not build it.
