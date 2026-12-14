# Returns and exchanges — module guide for agents

Read ../../STAGES.md first. Implement only requirements tagged with the current stage or earlier.

- Owns tables: returns.return_cases, return_lines, return_inspections
- Publishes events: return.requested, return.received, return.inspected
- Consumes events: line.delivered
- May call (facades only): orders, inventory, payments, delivery, support
- Business rules: BR-RET-001..008, BR-RFD-004, BR-RFD-005
- Errors used: RETURN_WINDOW_CLOSED, RETURN_NOT_ELIGIBLE, RESOURCE_NOT_FOUND, STATE_INVALID_TRANSITION
- Permissions: returns.manage, returns.inspect
- Config keys: RETURN_WINDOW_DAYS, RETURN_SHIPPING_POLICY, RETURN_EXCLUDED_CATEGORIES, REFUND_TRIGGER_MODE

## Invariants
- Refund ≤ paid
- Inspection photos are personal-data-free (no people)

## Layout
`apps/server/src/modules/returns/{domain,infra,http}` with a public `index.ts` facade. Domain code has no framework, database or cross-module imports (see ../../../AGENTS.md).

## Before coding
Read SPEC.md and TESTS.md here, ../../architecture/STATE_MACHINES.md, ../../architecture/DATA_SCHEMA.md (returns section), ../../ethiopia/README.md. Write the acceptance tests first.
