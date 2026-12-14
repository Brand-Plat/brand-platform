# Receiving and quality control — module guide for agents

Read ../../STAGES.md first. Implement only requirements tagged with the current stage or earlier. This module's first stage is A; do not create code, tables or flags for it while the current stage is earlier.

- Owns tables: receiving_qc.receipts, receipt_lines, stock_batches, inspections, inspection_measurements, inspection_defects, nonconformances, sampling_plans
- Publishes events: receipt.created, batch.accepted, batch.rejected, nonconformance.opened
- Consumes events: purchase.received, scan.recorded
- May call (facades only): inventory (via events), purchasing (facade), media (defect photos), permissions
- Business rules: BR-QC-001, BR-QC-002, BR-PUR-001
- Errors used: QC_BATCH_NOT_ACCEPTED, STATE_INVALID_TRANSITION, APPROVAL_REQUIRED
- Permissions: qc.receive, qc.inspect, qc.concession.approve
- Config keys: QC_DEFAULT_SAMPLING_PLAN, CONCESSION_APPROVAL_THRESHOLD_MINOR

## Invariants
- Stock enters IN_QC on receipt and leaves only through an inspection decision
- Accepted quantity + rejected + held + rework = received quantity
- Concessions above the threshold need a second person

## Layout
`apps/server/src/modules/receiving-qc/{domain,infra,http}` with a public `index.ts` facade. Domain code has no framework, database or cross-module imports (see ../../../AGENTS.md).

## Before coding
Read SPEC.md and TESTS.md here, ../../architecture/STATE_MACHINES.md, ../../architecture/DATA_SCHEMA_STAGE_A.md, ../../ethiopia/README.md. Write the acceptance tests first, and keep any migration aligned with the Stage A DDL in DATA_SCHEMA_STAGE_A.md (the SQL tests in tests/sql must still pass).
