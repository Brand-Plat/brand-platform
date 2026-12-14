# State machines (canonical)

Values are `UPPER_SNAKE_CASE` in the database, API and events. A transition not listed is illegal and must be rejected by the domain layer with `ORDER_INVALID_TRANSITION` for orders and `STATE_INVALID_TRANSITION` elsewhere. Every transition writes an event row (actor, reason code, timestamp) and an outbox event. Stage tags show when a machine first exists.

## Contents

- [1. Sales order (derived) \[0\]](#1-sales-order-derived-0)
- [2. Order line \[0\]](#2-order-line-0)
- [3. Reservation \[0\]](#3-reservation-0)
- [4. Payment intent \[0\]](#4-payment-intent-0)
- [5. Refund \[0\]](#5-refund-0)
- [6. Return case \[A\]](#6-return-case-a)
- [7. Fiscal document \[0\]](#7-fiscal-document-0)
- [8. Delivery \[0\]](#8-delivery-0)
- [9. Approval (maker-checker) \[0\]](#9-approval-maker-checker-0)
- [10. Purchase (manual buys) \[A\]](#10-purchase-manual-buys-a)
- [11. Batch and inspection \[A\]](#11-batch-and-inspection-a)
- [12. Look \[A\]](#12-look-a)
- [13. Creator \[A\]](#13-creator-a)
- [14. Support case \[A\]](#14-support-case-a)
- [15. Commission entry \[B\]](#15-commission-entry-b)
- [16. Gift card \[B\]](#16-gift-card-b)
- [17. Privacy request \[A\]](#17-privacy-request-a)
- [Invariants (tested as properties)](#invariants-tested-as-properties)

## 1. Sales order (derived) [0]
`PENDING_PAYMENT → APPROVED → IN_FULFILMENT → SHIPPED → DELIVERED → CLOSED`; side exits `EXPIRED`, `CANCELLED`.
The order status is **derived from its lines** and stored for queries.
| Condition | Status |
|---|---|
| Created, no confirmed payment | PENDING_PAYMENT |
| Payment window ended unpaid | EXPIRED |
| Payment confirmed and verified, all non-cancelled lines ALLOCATED, PICKED or PACKED | APPROVED when none picked yet; IN_FULFILMENT once any line is PICKED or PACKED |
| At least one line SHIPPED, not all DELIVERED | SHIPPED |
| All non-cancelled lines DELIVERED | DELIVERED |
| Return window ended, or every line is in a final state | CLOSED |
| All lines CANCELLED (after approval) | CANCELLED |
Delivery failures keep the order SHIPPED until the line resolves (returned to warehouse and refunded, or redelivered).

## 2. Order line [0]
States: `RESERVED, ALLOCATED, PICKED, PACKED, SHIPPED, DELIVERED, DELIVERY_FAILED, CANCELLED, RETURN_REQUESTED, RETURNED, REFUNDED`.
| From | To | Trigger | Guard |
|---|---|---|---|
| RESERVED | ALLOCATED | payment verified | reservation active or re-reserved |
| RESERVED | CANCELLED | reservation expired or payment failed | — |
| ALLOCATED | PICKED | warehouse pick scan | — |
| ALLOCATED | CANCELLED | customer cancel, stock exception | before PICKED |
| PICKED | PACKED | pack verification | item scan matches |
| PICKED, PACKED | CANCELLED | intercept succeeded | staff action, approval above threshold |
| PACKED | SHIPPED | handover scan | tracking recorded |
| SHIPPED | DELIVERED | delivery code accepted or partner event plus code | — |
| SHIPPED | DELIVERY_FAILED | attempts exhausted | — |
| DELIVERY_FAILED | SHIPPED | redelivery scheduled | — |
| DELIVERY_FAILED | REFUNDED | return to warehouse confirmed and refund done | — |
| DELIVERED | RETURN_REQUESTED | customer request | within return window |
| RETURN_REQUESTED | RETURNED | return received and inspected | — |
| RETURNED | REFUNDED | refund succeeded | — |
| CANCELLED | REFUNDED | refund succeeded | only if the order was paid |
A DELIVERED line with no return stays DELIVERED; the order moves to CLOSED when the window ends.

## 3. Reservation [0]
`ACTIVE → CONVERTED | RELEASED | EXPIRED`. `ACTIVE` carries `expiresAt` (default 15 minutes, `CHECKOUT_RESERVATION_TTL_MINUTES`). Converted on payment verification. A sweeper (database truth) expires overdue reservations. Late payment after expiry re-reserves or refunds.

## 4. Payment intent [0]
`CREATED → REQUIRES_ACTION → PROCESSING → SUCCEEDED | FAILED | EXPIRED | CANCELLED`, plus `UNKNOWN` (no definitive provider answer).
| From | To | Trigger |
|---|---|---|
| CREATED | REQUIRES_ACTION | customer must confirm in wallet or redirect |
| REQUIRES_ACTION | PROCESSING | provider acknowledges |
| PROCESSING | SUCCEEDED | signed webhook or lookup, then provider verify call, amount and currency match |
| PROCESSING, REQUIRES_ACTION | FAILED | definitive provider failure |
| REQUIRES_ACTION, PROCESSING | EXPIRED | deadline passed and verify says unpaid |
| PROCESSING, REQUIRES_ACTION | UNKNOWN | deadline passed and verify unavailable or inconclusive |
| UNKNOWN | SUCCEEDED, FAILED, EXPIRED | reconciliation resolves it |
| CREATED | CANCELLED | customer abandons |
| EXPIRED, FAILED | SUCCEEDED | **late success**: allowed only through the late-success handler (re-reserve or auto-refund) |
UNKNOWN holds stock only up to `PAYMENT_UNKNOWN_HOLD_MAX_MINUTES` and a per-customer limit.
Attempt states: `INITIATED, PENDING_CUSTOMER, CONFIRMED, FAILED, TIMEOUT, UNKNOWN`. One CONFIRMED attempt per intent, one provider reference per intent (unique).

## 5. Refund [0]
`REQUESTED → PENDING_APPROVAL → APPROVED → SUBMITTED → SUCCEEDED`; exits `FAILED → MANUAL_REQUIRED → SUCCEEDED`, `REVERSED`.
Approval is required above the configured threshold and always for manual refunds (maker-checker). Refunds never exceed the captured amount per tender (database check). Provider `refundMode` (AUTOMATIC, DELAYED, MANUAL) decides whether SUBMITTED is skipped for MANUAL_REQUIRED.

## 6. Return case [A]
`REQUESTED → APPROVED → PICKUP_BOOKED → IN_TRANSIT → RECEIVED → INSPECTED → REFUND_PENDING → REFUNDED`; exits `REJECTED`, `EXPIRED`, `LOST`, `REFUND_DENIED`. Inspection grades A, B, C, D drive stock disposition. Exchange = return plus new order [A, depth B].

## 7. Fiscal document [0]
`DRAFT → ISSUED → SUBMITTED → REGISTERED | REJECTED`; `REJECTED → (new document)`; `REGISTERED → CANCEL_REQUESTED → CANCELLED | CANCEL_REJECTED`. Credit notes and debit notes follow the exact same machine. Documents are immutable (no `CORRECTED` or `CREDIT_NOTE_ISSUED` states exist on the original); corrections are new documents with `relatedDocumentId` referencing the original (ADR-0042).

## 8. Delivery [0]
`CREATED → HANDED_OVER → OUT_FOR_DELIVERY → DELIVERED`; side states `ATTEMPT_FAILED`, `RESCHEDULED`, `RETURNED_TO_SENDER`, `LOST`, `DAMAGED`. `DELIVERED` requires the delivery code (or a staff-approved override with reason).

## 9. Approval (maker-checker) [0]
`PENDING → APPROVED → EXECUTED`; exits `REJECTED`, `EXPIRED`. The requester cannot approve. Execution is idempotent.

## 10. Purchase (manual buys) [A]
`PLANNED → ORDERED → PAID → DISPATCHED_BY_SELLER → IN_TRANSIT → ARRIVED → PARTIALLY_RECEIVED → RECEIVED → CLOSED`; exits `CANCELLED`, `DISPUTED`.

## 11. Batch and inspection [A]
Batch: `IN_QC → ACCEPTED | ACCEPTED_WITH_CONCESSION | REWORK | REJECTED | HOLD`. Inspection: `OPEN → COMPLETED`. Only ACCEPTED (or concession as B_GRADE) stock becomes sellable; the product activation gate requires an accepted batch, approved real photos, verified measurements and catalogue review.

## 12. Look [A]
`DRAFT → IN_REVIEW → AWAITING_CREATOR → APPROVED → SCHEDULED | PUBLISHED → UNPUBLISHED → ARCHIVED`; exits `REJECTED`. A look needs at least one purchasable exact item; auto-hidden when no item is available.

## 13. Creator [A]
`PROSPECT → ONBOARDING → ACTIVE → PAUSED → TERMINATED`.

## 14. Support case [A]
`OPEN → PENDING_CUSTOMER | PENDING_INTERNAL → RESOLVED → CLOSED`.

## 15. Commission entry [B]
`PENDING → ACCRUED → HELD → PAYABLE → PAID`; exits `REVERSED`, `CLAWED_BACK`.

## 16. Gift card [B]
`PENDING_PAYMENT → ISSUED → SENT → CLAIMED → PARTIALLY_USED → EXHAUSTED`; exits `EXPIRED`, `VOIDED`, `CANCELLED`.

## 17. Privacy request [A]
`RECEIVED → VERIFIED → ON_HOLD | PROCESSING → COMPLETED | REJECTED`.

## Invariants (tested as properties)
Stock never negative · reservations conserve quantity · one confirmed attempt per intent · refunds ≤ captured · credit notes ≤ original · journal entries balance · fiscal numbers gap-free · illegal transitions rejected · a DELIVERED line has a delivery-code confirmation or a logged override.
