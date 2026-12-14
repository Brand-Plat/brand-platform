# Warehouse operations — module guide for agents

Read ../../STAGES.md first. Implement only requirements tagged with the current stage or earlier. This module's first stage is A; do not create code, tables or flags for it while the current stage is earlier.

- Owns tables: warehouse.tasks, scans
- Publishes events: scan.recorded, transfer.dispatched, transfer.received
- Consumes events: order.approved, receipt.created, return.received, stock.count_requested
- May call (facades only): inventory (movements via events or facade), orders (line status via facade), receiving-qc, permissions
- Business rules: BR-STK-001..008 (stock rules)
- Errors used: WAREHOUSE_SCAN_UNKNOWN_ITEM, STOCK_INSUFFICIENT, RESOURCE_NOT_FOUND
- Permissions: warehouse.pick, warehouse.pack, warehouse.count, warehouse.admin
- Config keys: WAREHOUSE_SCAN_SYNC_MAX_AGE_HOURS, SAMPLE_LOAN_DUE_DAYS

## Invariants
- A scan id is unique; replays return the original result
- Picking never takes stock from a bucket other than allocated
- Task assignment never gives one line to two pickers

## Layout
`apps/server/src/modules/warehouse/{domain,infra,http}` with a public `index.ts` facade. Domain code has no framework, database or cross-module imports (see ../../../AGENTS.md).

## Before coding
Read SPEC.md and TESTS.md here, ../../architecture/STATE_MACHINES.md, ../../architecture/DATA_SCHEMA_STAGE_A.md, ../../ethiopia/README.md. Write the acceptance tests first, and keep any migration aligned with the Stage A DDL in DATA_SCHEMA_STAGE_A.md (the SQL tests in tests/sql must still pass).
