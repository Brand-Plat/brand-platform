---
name: writing-migrations
description: Use when writing a database migration file, choosing its expand, migrate or contract phase, writing a backfill job, renaming or retyping a column, adding a NOT NULL, constraint or index to a live table, planning the deploy order of a schema change, or deciding when a contract migration may run.
---

# Writing migrations

A migration runs once, against live data, while two versions of the code may be serving requests. Our rules make it forward-only and staged; this skill adds what those rules assume you already know: how to backfill without locking the shop, and how to prove a step is safe before the next one. Source: adapted from Affaan Mustafa's ECC (MIT), skill database-migrations, and Julius Brussee's caveman (MIT), skill migration, bound to [MIGRATIONS.md](../../../docs/architecture/MIGRATIONS.md).

## Our rules first

MIGRATIONS.md owns them and CI enforces them (G-027, G-028): forward-only with an empty `-- migrate:down`; the required header (`change`, `phase`, `stage`, `requires`, `risk`); `lock_timeout` 5 s and `statement_timeout` 60 s; `CREATE INDEX CONCURRENTLY` alone in a `transaction:false` file, with no `SET` lines and in a run of its own (ADR-0057); constraints `NOT VALID` then `VALIDATE`; renames and type changes as add, copy, switch, drop; a `PII:<class>` comment on every column; contract only after 7 days in the ledger. Follow [creating-a-migration.md](../../../docs/guides/creating-a-migration.md) step by step. Table and column design: `schema-design`; payload and contract compatibility: `schema-evolution`.

## Backfills are jobs

A backfill never runs inside a migration or as one `UPDATE` over the table (R-MIG-001):
- **Batches by key order**: `WHERE id > $cursor ORDER BY id LIMIT 1000`, never `OFFSET`.
- **Resumable**: the cursor is saved after each batch, so a restart continues instead of starting over.
- **Idempotent**: rerunning a batch gives the same result (`SET new_col = old_col WHERE new_col IS NULL`).
- **Throttled**: each batch finishes well inside `DB_STATEMENT_TIMEOUT_MS` and `DB_LOCK_TIMEOUT_MS` (CONFIG_CATALOGUE.md), with a pause between batches.
- **Observable**: it logs rows done and rows left (`instrumentation`), so you can see it finish.

## Two versions at once

During a deploy the old code runs against the new schema, and after a rollback the old code runs again. Each migration says which code versions run with it, and the previous version must keep working: it must not fail on a new nullable column, and must not need a column the expand step made optional (R-MIG-002).

Before a contract migration, record a check that nothing uses the old shape: a query showing zero rows still on it, a search showing no code reads it, and the generated Kysely types without it (R-MIG-002). Put the query and its result in the pull request.

## By stage

Your stage is the task's `stage`, never later than `CURRENT_STAGE` in docs/STAGES.md. Apply every row up to it. A later row only tells you what to keep compatible; build nothing from it.

| Stage | What applies |
|---|---|
| [0] | T0-023 sets up dbmate, Squawk and kysely-codegen; the Stage 0 schema becomes migrations. Backfills are jobs and each migration states its code versions (R-MIG-001, R-MIG-002). Migrations need founder review (AGENTS.md). |
| [A] | Live data: lock waits from the CI dry run are recorded, the 7-day soak starts counting from production deploys, and backfills run on production-sized tables. |
| [B] | Mobile clients run old versions for months: the "previous code version" includes the oldest supported app's API calls. |
| [C] | Change data capture and search read columns: a rename or drop also updates their mapping before contract. |
| [D] | An extracted service's schema moves with it through the same expand and contract steps across databases. |
| [E] | Replication to the second site: migrations are checked for replication-safe statements before they run. |

## Project binding

- Migration files live under `packages/db` once T0-023 scaffolds it.
- Rules and enforcement: [MIGRATIONS.md](../../../docs/architecture/MIGRATIONS.md); guide: [creating-a-migration.md](../../../docs/guides/creating-a-migration.md); ledger: [migration-ledger.md](../../../docs/architecture/migration-ledger.md); schema: [DATA_SCHEMA.md](../../../docs/architecture/DATA_SCHEMA.md); conventions: [DATA_CONVENTIONS.md](../../../docs/architecture/DATA_CONVENTIONS.md).
- Timeouts: [CONFIG_CATALOGUE.md](../../../docs/product/CONFIG_CATALOGUE.md). Table design: `schema-design`. Compatibility: `schema-evolution`. Locks and transactions: `transactions-and-concurrency`.
