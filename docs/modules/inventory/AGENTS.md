# Inventory — module guide for agents

Read ../../STAGES.md first. Implement only requirements tagged with the current stage or earlier.

- Owns tables: inventory.stock_locations, stock_levels, stock_movements, reservations; [E] stock_transfers, stock_transfer_lines
- Publishes events: stock.count_requested, stock.changed, reservation.created, reservation.expired, reservation.converted
- Consumes events: payment.succeeded via orders (allocate), order.cancelled (release), batch.accepted, return.inspected, scan.recorded
- May call (facades only): catalogue (size existence), permissions (approvals)
- Business rules: BR-STK-001, BR-STK-002, BR-STK-004..007, BR-CHK-003
- Errors used: STOCK_INSUFFICIENT, STOCK_LOCK_TIMEOUT
- Permissions: inventory.adjust, inventory.writeoff.approve
- Config keys: CHECKOUT_RESERVATION_TTL_MINUTES, STOCK_ADJUST_APPROVAL_QTY, SAMPLE_LOAN_DUE_DAYS

## Invariants
- Never UPDATE or DELETE stock_movements
- Lock order: stock rows by offerId
- available + reserved + allocated + quality buckets equals physical on hand

## Layout
`apps/server/src/modules/inventory/{domain,infra,http}` with a public `index.ts` facade. Domain code has no framework, database or cross-module imports (see ../../../AGENTS.md).

## Before coding
Read SPEC.md and TESTS.md here, ../../architecture/STATE_MACHINES.md, ../../architecture/DATA_SCHEMA.md (inventory section), ../../ethiopia/README.md. Write the acceptance tests first.
