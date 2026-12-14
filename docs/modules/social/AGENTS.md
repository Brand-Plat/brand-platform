# Social — module guide for agents

Read ../../STAGES.md first. Implement only requirements tagged with the current stage or earlier. This module's first stage is C; do not create code, tables or flags for it while the current stage is earlier.

- Owns tables: [C] social.follows
- Publishes events: (none)
- Consumes events: look.published, look.unpublished, privacy.request_completed
- May call (facades only): creators (facade: creator status, looks), identity
- Errors used: RESOURCE_NOT_FOUND, CREATOR_NOT_FOUND
- Permissions: (none: customer routes only)
- Config keys: (none)

## Invariants
- A follow row is unique per customer and creator
- Creators see follower counts only, never follower identities

## Layout
`apps/server/src/modules/social/{domain,infra,http}` with a public `index.ts` facade. Domain code has no framework, database or cross-module imports (see ../../../AGENTS.md).

## Before coding
Read SPEC.md and TESTS.md here, ../../api/contracts/stage-c.md for the routes, ../../architecture/DATA_SCHEMA_STAGE_B_TO_E.md (Stage C tables), ../../ethiopia/README.md. Write the acceptance tests first, and keep any migration aligned with the Stage C DDL in DATA_SCHEMA_STAGE_B_TO_E.md (the SQL tests in tests/sql must still pass).
