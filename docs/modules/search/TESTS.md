# Search — tests that must pass

Written before implementation. Categories follow ../../testing/TESTING_GUIDE.md.

| Type | What |
|---|---|
| contract | One conformance suite for every SearchIndex implementation |
| property | Rebuilt index equals incremental index; pagination never repeats or skips an item |
| unit | Normalisation and typo tolerance table, including Ethiopic input |
| performance | p95 within budget on a seeded 20,000-colour catalogue |

## Per-requirement tests
Every requirement ID in SPEC.md has at least one test named `SRC-NNN` in its title so the traceability check can find it.

| Requirement | Type | Test title |
|---|---|---|
| SRC-001 | oracle | `SRC-001: PostgreSQL SearchIndex and test double pass shared conformance suite` |
| SRC-002 | integration | `SRC-002: search document reflects catalogue read model sizes in stock` |
| SRC-003 | integration | `SRC-003: nightly search rebuild repairs missed event drift` |
| SRC-004 | integration | `SRC-004: trigram typo tolerance matches 'sneekers' to 'sneakers'` |
| SRC-005 | integration | `SRC-005: size facet counts only colours with that size in stock` |
| SRC-006 | integration | `SRC-006: cursor pagination maintains stable deterministic order on equal prices` |
| SRC-007 | integration | `SRC-007: prefix suggestions return catalogue brands within latency budget` |
| SRC-008 | integration | `SRC-008: zero-result spike above SEARCH_ZERO_RESULT_ALERT_PCT fires alert` |
| SRC-009 | integration | `SRC-009: CI relevance suite fails if ranking change drops judged score` |

## Invariants (property or database level)
- Search results never include inactive or hidden colours
- Index rebuild from the database yields the same documents as incremental updates
- The query log contains no user id, IP or session id

## Stage C to E test plan

Written before implementation. Every test title starts with the requirement id so `pnpm check:trace` finds it.

| Requirement | Type | Test title |
|---|---|---|
| SRC-010 | contract | `SRC-010: OpenSearch implementation passes the SearchIndex conformance suite` |
| SRC-010 | integration | `SRC-010: judged query set does not regress against PostgreSQL` |
| SRC-010 | integration | `SRC-010: dual-run comparison report is produced before cutover` |
| SRC-011 | integration | `SRC-011: no consent gives non-personalised ranking` |
| SRC-011 | integration | `SRC-011: visual-similarity results are ACTIVE and available` |
| SRC-011 | unit | `SRC-011: ranking is deterministic for fixed inputs` |
