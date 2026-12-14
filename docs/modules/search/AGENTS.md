# Search — module guide for agents

Read ../../STAGES.md first. Implement only requirements tagged with the current stage or earlier. This module's first stage is A; do not create code, tables or flags for it while the current stage is earlier.

- Owns tables: search.search_documents, synonyms, query_log
- Publishes events: index.updated
- Consumes events: catalogue.changed, price.changed, stock.changed, media.ready, look.published, look.unpublished
- May call (facades only): catalogue (read model), SearchIndex seam
- Business rules: BR-PRC-002
- Errors used: VALIDATION_FAILED
- Permissions: search.synonyms.edit, search.reindex
- Config keys: SEARCH_P95_BUDGET_MS, SEARCH_ZERO_RESULT_ALERT_PCT

## Invariants
- Search results never include inactive or hidden colours
- Index rebuild from the database yields the same documents as incremental updates
- The query log contains no user id, IP or session id

## Layout
`apps/server/src/modules/search/{domain,infra,http}` with a public `index.ts` facade. Domain code has no framework, database or cross-module imports (see ../../../AGENTS.md).

## Before coding
Read SPEC.md and TESTS.md here, ../../architecture/STATE_MACHINES.md, ../../architecture/DATA_SCHEMA_STAGE_A.md, ../../ethiopia/README.md. Write the acceptance tests first, and keep any migration aligned with the Stage A DDL in DATA_SCHEMA_STAGE_A.md (the SQL tests in tests/sql must still pass).
