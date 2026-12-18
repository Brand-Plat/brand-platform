# Orders — specification

## Purpose
Sales orders, lines with price snapshots, derived status, fulfilment orders, state machine, cancellation, SLAs, staff interventions.

## Source of knowledge and reference study
Medusa and Saleor (order lifecycle).

## Ethiopia notes
Contact snapshot encrypted in the vault; 30-day execution and 7-day unavailable-goods refund rules; delivery code proof; holiday-aware SLAs.

## Data, events, permissions
Tables: orders.sales_orders, order_lines, fulfilment_orders, order_events.
Publishes: order.placed, order.approved, order.cancelled, order.expired, line.picked, line.packed, line.shipped, line.delivered. Consumes: payment.succeeded, payment.late_success, refund.succeeded, delivery.status_changed, scan.recorded.
Permissions: orders.view, orders.intervene. Configuration: ORDER_CUTOFF_LOCAL_TIME, ORDER_MAX_FULFILMENT_DAYS, UNAVAILABLE_REFUND_DAYS. Errors: ORDER_NOT_FOUND, ORDER_CANNOT_CANCEL, ORDER_INVALID_TRANSITION.
Business rules: BR-ORD-001..006 (../../product/BUSINESS_RULES.md).

## Requirements
Requirement IDs are `ORD-NNN`. Stage tag shows when to implement. Acceptance criteria are Given/When/Then and become tests first.

| ID | Stage | Requirement | Acceptance |
|---|---|---|---|
| ORD-001 | [0] | Sales order and lines store price snapshots (list, discount, net, VAT, gross) and the decomposed totals; order status is derived from lines. | Given an order with lines in SHIPPED and DELIVERED, when order status is derived, then order status is SHIPPED. |
| ORD-002 | [0] | Human order numbers are non-sequential, unique and carry a check character. | Given a generated human order number, when the check character is validated, then valid numbers pass and a mistyped one fails. |
| ORD-003 | [0] | All transitions are validated in the domain layer and recorded as events with actor and reason. | Given an order in a state, when an illegal transition is requested, then ORDER_INVALID_TRANSITION and no event. |
| ORD-004 | [0] | payment.succeeded approves the order and allocates lines; a failed payment cancels it; it expires when its reservations expire, not when its payment does. | Given a pending order, when payment.succeeded is processed, then order becomes APPROVED and lines ALLOCATED in one transaction. |
| ORD-005 | [0] | Customer cancellation until PICKED triggers release and refund; after PICKED an intercept request is created. | Given an order with a PICKED line, when customer cancellation is requested, then ORDER_CANNOT_CANCEL with intercept offered. |
| ORD-006 | [A] | Fulfilment order and warehouse tasks are created on approval. | Given an approved order, when fulfilment creation runs, then one fulfilment order for the warehouse and pick tasks exist. |
| ORD-007 | [A] | SLA monitors enforce the 30-day execution and 7-day unavailable-goods refund rules and feed the exceptions queue. | Given an unfulfillable order line, when the SLA monitor runs, then a refund starts within the configured days. |
| ORD-008 | [A] | Customer and staff timelines show events, tracking and delivery status. | Given a delivered order, when the timeline is requested, then it lists each transition. |
| ORD-009 | [A] | Staff interventions (cancel, address change before picking) require reasons, audit and approval above thresholds. | Given an order with a PICKED line, when staff attempt an address change, then it is rejected. |
| ORD-010 | [A] | Notification triggers per transition (confirmed, packed, shipped with tracking, out for delivery with code, delivered, cancelled, refund issued). | Given an order line, when line.shipped is emitted, then one SMS job is queued. |
| ORD-011 | [B] | Exchanges as return plus new order; price differences settled. | Given a size exchange, then a new order is created and linked. |

## State machines
See ../../architecture/STATE_MACHINES.md for this module's machines. Transitions not listed are illegal.

## Out of scope for the current stage
Everything tagged with a later stage. Keep the interfaces compatible; do not build it.
