# Purchasing — module guide for agents

Read ../../STAGES.md first. Implement only requirements tagged with the current stage or earlier. This module's first stage is A; do not create code, tables or flags for it while the current stage is earlier.

- Owns tables: purchasing.purchases, purchase_lines, inbound_parcels, parcel_purchases, inbound_costs, cost_allocations, purchase_attachments, purchase_claims; [E] demand_forecasts, demand_forecast_runs, purchase_suggestions
- Publishes events: purchase.received, landed_cost.finalised
- Consumes events: batch.accepted, batch.rejected
- May call (facades only): catalogue (offerIds), permissions, ledger (via events), receiving-qc (via events)
- Business rules: BR-PUR-001, BR-LC-001
- Errors used: STATE_INVALID_TRANSITION, VALIDATION_FAILED, RESOURCE_NOT_FOUND
- Permissions: purchasing.manage, purchasing.cost.finalise, purchasing.claim
- Config keys: LEDGER_COST_METHOD, FORECAST_MIN_HISTORY_DAYS

## Invariants
- Landed cost allocation conserves the total exactly (largest remainder)
- A finalised cost is never edited; corrections are new cost lines
- Foreign amounts are never shown to customers

## Layout
`apps/server/src/modules/purchasing/{domain,infra,http}` with a public `index.ts` facade. Domain code has no framework, database or cross-module imports (see ../../../AGENTS.md).

## Before coding
Read SPEC.md and TESTS.md here, ../../architecture/STATE_MACHINES.md, ../../architecture/DATA_SCHEMA_STAGE_A.md, ../../ethiopia/README.md. Write the acceptance tests first, and keep any migration aligned with the Stage A DDL in DATA_SCHEMA_STAGE_A.md (the SQL tests in tests/sql must still pass).
