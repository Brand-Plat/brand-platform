# Analytics events — module guide for agents

Read ../../STAGES.md first. Implement only requirements tagged with the current stage or earlier. This module's first stage is A; do not create code, tables or flags for it while the current stage is earlier.

- Owns tables: analytics.events (partitioned monthly, BRIN on time); [E] archive_manifests, archive_restores
- Publishes events: —
- Consumes events: all domain events (copied by an analytics consumer), plus client events
- May call (facades only): AnalyticsSink seam
- Business rules: BR-PRV-001
- Errors used: ANALYTICS_EVENT_REJECTED, RATE_LIMIT_EXCEEDED, RESOURCE_NOT_FOUND
- Permissions: analytics.view, archive.restore, archive.view
- Config keys: ANALYTICS_RAW_RETENTION_MONTHS, ANALYTICS_EVENT_MAX_BYTES, ARCHIVE_RESTORE_TTL_DAYS

## Invariants
- No event contains personal data, raw IPs, payment identifiers or free-text user input
- Events are append-only
- The BI role reads only a replica or restricted views, never identity_vault

## Layout
`apps/server/src/modules/analytics-events/{domain,infra,http}` with a public `index.ts` facade. Domain code has no framework, database or cross-module imports (see ../../../AGENTS.md).

## Before coding
Read SPEC.md and TESTS.md here, ../../architecture/STATE_MACHINES.md, ../../architecture/DATA_SCHEMA_STAGE_A.md, ../../ethiopia/README.md. Write the acceptance tests first, and keep any migration aligned with the Stage A DDL in DATA_SCHEMA_STAGE_A.md (the SQL tests in tests/sql must still pass).
