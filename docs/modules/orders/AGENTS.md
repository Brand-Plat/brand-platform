# Orders — module guide for agents

Read ../../STAGES.md first. Implement only requirements tagged with the current stage or earlier.

- Owns tables: orders.sales_orders, order_lines, fulfilment_orders, order_events
- Publishes events: order.placed, order.approved, order.cancelled, order.expired, line.picked, line.packed, line.shipped, line.delivered
- Consumes events: payment.succeeded, payment.late_success, refund.succeeded, delivery.status_changed, scan.recorded
- May call (facades only): inventory, payments, delivery, invoicing, identity (contact snapshot)
- Business rules: BR-ORD-001..006
- Errors used: ORDER_NOT_FOUND, ORDER_CANNOT_CANCEL, ORDER_INVALID_TRANSITION
- Permissions: orders.view, orders.intervene
- Config keys: ORDER_CUTOFF_LOCAL_TIME, ORDER_MAX_FULFILMENT_DAYS, UNAVAILABLE_REFUND_DAYS

## Invariants
- Order events are append-only
- Orders reference pseudonymous customer ids only
- Price snapshot never changes after placement

## Layout
`apps/server/src/modules/orders/{domain,infra,http}` with a public `index.ts` facade. Domain code has no framework, database or cross-module imports (see ../../../AGENTS.md).

## Before coding
Read SPEC.md and TESTS.md here, ../../architecture/STATE_MACHINES.md, ../../architecture/DATA_SCHEMA.md (orders section), ../../ethiopia/README.md. Write the acceptance tests first.
