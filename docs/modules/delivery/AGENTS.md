# Delivery — module guide for agents

Read ../../STAGES.md first. Implement only requirements tagged with the current stage or earlier.

- Owns tables: delivery.delivery_zones, deliveries, delivery_events
- Publishes events: delivery.status_changed, delivery.failed, delivery.code_confirmed
- Consumes events: line.packed, line.shipped
- May call (facades only): orders, identity (contact via vault for the partner), notifications
- Business rules: BR-DEL-001..006
- Errors used: DELIVERY_PIN_OUT_OF_ZONE, DELIVERY_PIN_OUTSIDE_ETHIOPIA, DELIVERY_CODE_INVALID
- Permissions: delivery.manage
- Config keys: DELIVERY_MAX_ATTEMPTS, DELIVERY_CODE_TTL_HOURS, DELIVERY_FREE_THRESHOLD_MINOR

## Invariants
- Delivery code plaintext never stored or logged
- No cash handling anywhere

## Layout
`apps/server/src/modules/delivery/{domain,infra,http}` with a public `index.ts` facade. Domain code has no framework, database or cross-module imports (see ../../../AGENTS.md).

## Before coding
Read SPEC.md and TESTS.md here, ../../architecture/STATE_MACHINES.md, ../../architecture/DATA_SCHEMA.md (delivery section), ../../ethiopia/README.md. Write the acceptance tests first.
