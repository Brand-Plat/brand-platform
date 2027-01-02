# How to create a database migration

- **Status:** Current
- **Stage:** `[0]`
- **Owner:** Repository owner
- **Effective date:** 2026-12-04
- **Last reviewed:** 2026-12-04
- **Next review:** 2027-03-04
- **Parent tasks:** `T0-004`, `T0-012`, `T0-023`

This guide explains how to author safe, forward-only PostgreSQL migrations using `dbmate`, Squawk, and the expand-migrate-contract lifecycle.

## Contents

- [Prerequisites](#prerequisites)
- [Steps](#steps)
- [Verification](#verification)
- [Rollback and fix guidance](#rollback-and-fix-guidance)
- [Canonical sources](#canonical-sources)

## Prerequisites

- An approved task ID in [`docs/product/TASKS.md`](../product/TASKS.md).
- Read [`docs/architecture/MIGRATIONS.md`](../architecture/MIGRATIONS.md), [`docs/architecture/DATA_CONVENTIONS.md`](../architecture/DATA_CONVENTIONS.md), and [`docs/architecture/NAMING_CONVENTIONS.md`](../architecture/NAMING_CONVENTIONS.md).
- Confirm the change belongs to the current stage (`[0]`) and does not edit any already-applied migration.

## Steps

1. **Plan the expand → migrate → contract sequence:**
   - Breaking or locking changes (renames, type changes, `NOT NULL`, dropping columns/tables) must never ship in one step.
   - Start with an **expand** migration (additive nullable columns, new tables, `CREATE INDEX CONCURRENTLY` in a `transaction:false` file, `NOT VALID` constraints).
2. **Use the required `dbmate` header and timeouts:**
   - Include `-- migrate:up`, `-- change: CHG-XXXX-<slug>`, `-- phase: expand|migrate|contract`, `-- stage: 0`, `-- requires:`, `-- risk: low|medium|high`, `SET lock_timeout = '5s';`, `SET statement_timeout = '60s';`, and an empty `-- migrate:down` marker. A concurrent index is the exception: its marker is `-- migrate:up transaction:false`, and it has no `SET` lines, because it must be the only statement.
   - Use `snake_case` for all database tables and columns ([`docs/adr/0030-naming-conventions-camelcase-json-snake-case-database.md`](../adr/0030-naming-conventions-camelcase-json-snake-case-database.md)), `BIGINT` for santim money, `TIMESTAMPTZ` for UTC timestamps, and `UUID` (UUIDv7) for keys.
   - Tag every new column with a `COMMENT` specifying `PII:<class>` or `PII:none` ([`docs/security/PRIVACY_AND_RETENTION.md`](../security/PRIVACY_AND_RETENTION.md)).
3. **Update physical schema docs and module ownership:**
   - Keep [`docs/architecture/DATA_SCHEMA.md`](../architecture/DATA_SCHEMA.md) and the owning module's `AGENTS.md` / `SPEC.md` in sync.
   - High-risk migrations or `contract` phase migrations require a second human reviewer (`CODEOWNERS` in `T0-018`) and a 7-day soak recorded in `docs/architecture/migration-ledger.md` (`T0-023`).
4. **Apply and regenerate types (Stage 0 target `T0-023`):**
   - Once `packages/db` is scaffolded by `T0-023`, run the migration and Kysely codegen commands below.

## Verification

Implemented checks today:

```bash
node tools/lint-names.mjs
python3 -I tools/check_docs.py
bash tests/sql/run.sh <psql connection args>
```

Stage 0 target commands (not yet implemented in `package.json`; owned by `T0-023`):

- `pnpm db:lint` — **Stage 0 target (`T0-023`)**: runs Squawk and `tools/lint-migrations` against new/changed migrations.
- `pnpm db:migrate` — **Stage 0 target (`T0-023`)**: applies pending `dbmate` migrations to the local database.
- `pnpm db:codegen` — **Stage 0 target (`T0-023`)**: regenerates Kysely TypeScript types with `--camel-case`.

## Rollback and fix guidance

- **Never edit an applied migration and never drop a column in a rollback:** Migrations are forward-only. Roll back by redeploying the previous application image (which remains compatible with `expand` migrations) and authoring a new forward migration to fix schema issues.
- **Squawk fails on a lock or destructive rule:** Split the operation into `expand` + backfill job + `contract` (at least 7 days after deploy), or move `CREATE INDEX CONCURRENTLY` into its own `transaction:false` migration.
- **A concurrent index build was stopped:** drop the invalid index with `DROP INDEX CONCURRENTLY` (a plain `DROP INDEX` can block the live table), then run the migration again. Until the index is dropped, a second run fails because the index already exists. Do not add `IF NOT EXISTS` to get past that: the migration would be recorded as applied with the index still invalid.
- **Data corruption or accidental deletion:** Follow [`docs/ops/runbooks/pitr-restore.md`](../ops/runbooks/pitr-restore.md).

## Canonical sources

- [`docs/architecture/MIGRATIONS.md`](../architecture/MIGRATIONS.md)
- [`docs/architecture/DATA_CONVENTIONS.md`](../architecture/DATA_CONVENTIONS.md)
- [`docs/architecture/DATA_SCHEMA.md`](../architecture/DATA_SCHEMA.md)
- [`docs/adr/0006-postgresql-with-kysely-dbmate-and-kysely-codegen-forward-onl.md`](../adr/0006-postgresql-with-kysely-dbmate-and-kysely-codegen-forward-onl.md)
- [`docs/adr/0057-concurrent-index-migrations-take-their-limits-from-the-connection.md`](../adr/0057-concurrent-index-migrations-take-their-limits-from-the-connection.md)
- [`docs/security/PRIVACY_AND_RETENTION.md`](../security/PRIVACY_AND_RETENTION.md)
