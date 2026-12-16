---
name: query-design
description: Use when writing or reviewing a Kysely query, raw SQL, a repository method, a report, an aggregate or GROUP BY, a search, filter, sort or facet query, a recursive or random query, or an index; when a query is slow or returns wrong counts or duplicate rows; or when request data or a runtime column name reaches SQL.
---

# Query design

A query can be type-checked and still be wrong. It can double a total through a join, drop rows because of NULL, leak a new column, or let a customer's sort parameter into the SQL text. Source: Karwin, SQL Antipatterns, chapters 13 to 19, 21 and 23 to 25.

## Correct before fast

- **NULL is unknown, not a value.** `x = NULL` is never true. `NOT IN (subquery)` returns nothing if the subquery yields one NULL. Use `IS NULL`, `IS DISTINCT FROM`, or `NOT EXISTS`. Store NULL for "unknown"; never invent sentinels such as `0`, `''` or `9999-12-31`. (R-SQL-012)
- **Grouping is exact.** Every selected column is grouped, aggregated, or determined by the grouped key. Use `DISTINCT ON` or a window function on purpose, never to hide duplicates. (R-SQL-013)
- **Joins multiply rows.** One query joining lines, payments and refunds and then summing them counts each payment once per line. When you need unrelated totals, take each in its own subquery or query, and check a total against a fixture. (R-SQL-013)
- **Writes report what they did.** A conditional `UPDATE` that changed zero rows is a result to act on (`STOCK_INSUFFICIENT`, a version conflict). A database error is never swallowed. (R-SQL-016)
- **Hierarchies use `WITH RECURSIVE`.** Never use a fixed stack of self-joins. (R-SQL-004)

## Safe by construction

- **Values are parameters.** In Kysely, values passed to the builder and `${}` substitutions in the `sql` template are bound parameters. `sql.raw`, `sql.lit`, `sql.ref`, `sql.table` and `sql.id` insert text as-is: never pass them request data. (R-SQL-015)
- **Runtime identifiers come from an allow-list.** Map a customer's `sort=price_asc` to a column through a fixed map in code. An unknown value is `VALIDATION_FAILED`, not a fallback to the raw string. (R-SQL-015)
- **Name your columns.** Do not `selectAll()` or `SELECT *` where rows reach a response, an event or a log. A column added later, perhaps one tagged `PII`, must not flow out by default. Name columns in `INSERT` and `RETURNING` too. (R-SQL-014)
- **SQL stays in `infra`.** Repositories own queries and return plain domain values. Domain code never receives a query builder, a transaction object of its own making, or a raw row. (R-SQL-016)

## Fast enough, measured

Follow the book's MENTOR loop, but only for queries that matter. (R-SQL-011)
1. **Measure:** slow-query logs, the load test and `pg_stat_statements`.
2. **Explain:** `EXPLAIN (ANALYZE, BUFFERS)` on production-shaped synthetic data, never on a toy table.
3. **Nominate:** choose an index for that query (B-tree, a partial index for a status, BRIN for time on partitioned tables, GIN for `tsvector` and trigrams).
4. **Test:** show the plan uses it.
5. **Optimise:** create it `CONCURRENTLY` in its own migration.
6. **Rebuild:** drop indexes that serve nothing.

Other speed rules:
- Text search is not `LIKE '%term%'`. Use `SearchIndex` and its indexes. (R-SQL-017)
- Random picks never `ORDER BY random()` over a large table. (R-SQL-018)
- Pagination is by cursor, as API_GUIDELINES.md requires.

## By stage

Your stage is the task's `stage`, never later than `CURRENT_STAGE` in docs/STAGES.md. Apply every row up to it. A later row only tells you what to keep compatible; build nothing from it.

| Stage | What applies |
|---|---|
| [0] | Repository queries for the walking skeleton, in Kysely with generated types. Checkout touches only its documented rows. Indexes are planned for each new query. The NULL, grouping and injection rules apply from the first query. |
| [A] | Search, filters, facets and sorting through `PostgresSearchIndex`. Facet queries are grouped and have timeouts (R-SQL-017). Sort and filter parameters go through allow-lists. Category and "new in" pages paginate by cursor. Related items and any "discover" surface pick from bounded candidates (R-SQL-018). The 3× load test and slow-query alerts drive the MENTOR loop. Metabase and report queries run on the replica (`replication-and-failover`). |
| [B] | Reconciliation and settlement matching are large aggregate queries. Check every total against fixture totals, because joins that multiply rows are where they go wrong. Partitioned event tables need BRIN and partition-pruning plans. |
| [C] | Reporting moves to replicas and the columnar store. Recommendation and feed queries read derived tables, never live joins across modules. |
| [D] | A query that joins two modules' data had no place even before; after extraction it is impossible. Use facades and events. |
| [E] | Very large tables are queried by partition key; archival queries run off the primary. |

## Project binding

- Kysely, dbmate, kysely-codegen and Squawk: ADR-0006 and [MIGRATIONS.md](../../../docs/architecture/MIGRATIONS.md) (indexes `CONCURRENTLY` in their own migration).
- SQL injection controls (parameterised queries, no string-built SQL outside migrations, a Semgrep rule): [THREAT_MODEL.md](../../../docs/security/THREAT_MODEL.md) TM-017 and [SECURITY_TESTING.md](../../../docs/security/SECURITY_TESTING.md).
- Search queries, facets, timeouts and the p95 budget: [SEARCH.md](../../../docs/architecture/SEARCH.md). The checkout hot path: [SCALING.md](../../../docs/architecture/SCALING.md). Cursor pagination and `VALIDATION_FAILED`: [API_GUIDELINES.md](../../../docs/api/API_GUIDELINES.md).
- Module layering (SQL only in `infra`, no cross-schema joins): [ARCHITECTURE.md](../../../docs/architecture/ARCHITECTURE.md) and [DATA_CONVENTIONS.md](../../../docs/architecture/DATA_CONVENTIONS.md).
- Test queries against real PostgreSQL: `integration-testing`. Test races: `transactions-and-concurrency`.
