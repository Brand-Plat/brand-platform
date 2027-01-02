# Database migrations: forward-only, expand/contract, Squawk in CI

## Tools
dbmate (plain SQL files) · Squawk (lints PostgreSQL migrations for unsafe operations) · kysely-codegen (types from the migrated schema).

## Rules [ALL]
1. **Forward-only.** Applied migrations are never edited. Rollback means a new forward migration. Keep an empty `-- migrate:down` section (dbmate expects the marker). Squawk is run on the up sections only: `tools/lint-migrations` removes the rest and keeps the line numbers. The down section and the lines before the first up marker hold only `--` comments and blank lines, no `/* */`. After a marker only `transaction:true` or `transaction:false` may stand, then a `--` comment that does not name the option, with only spaces or tabs between them. No other line contains `migrate:up` or `migrate:down`.
2. **Every breaking or locking change follows expand → migrate → contract.**
   - *Expand* (additive and safe): add nullable columns, new tables, new indexes (`CONCURRENTLY`), new constraints as `NOT VALID` then `VALIDATE` separately.
   - *Migrate*: backfill in batches in a job (never one giant update), dual-write or read-fallback in code, ship code that uses the new shape.
   - *Contract* (destructive): drop columns, drop tables, rename, change type, set `NOT NULL`, drop old constraints. Only after the new shape has been live for at least one full release (default 7 days) and no code reads the old shape.
3. **Renames and type changes** are expressed as add-new, copy, switch, drop-old. Never `ALTER ... RENAME` or `ALTER COLUMN TYPE` on a live table.
4. **Indexes:** `CREATE INDEX CONCURRENTLY`, without `IF NOT EXISTS`, in a migration marked `transaction:false` that contains only that statement, without the two `SET` lines. It is the only pending migration of its run. If the build is stopped, drop the invalid index with `DROP INDEX CONCURRENTLY` before running it again (ADR-0057).
5. **Timeouts:** every migration sets `SET lock_timeout = '5s'; SET statement_timeout = '60s';` unless a batch job or a concurrent index. The run of a concurrent index sets `lock_timeout=60s` and `statement_timeout=0` in the connection URL, on a direct connection to PostgreSQL (ADR-0057). Other long operations are jobs, not migrations.
6. **Large tables** (orders, events, ledger lines) are partitioned by month from creation; attach and detach partitions rather than rewriting.
7. **Personal-data tags:** every column in every migration carries `COMMENT ON COLUMN <schema>.<table>.<column> IS 'PII:<class>';` where `<class>` is one of `identity`, `contact`, `location`, `financial`, `device`, `behavioural`, or `none` (see [DATA_CONVENTIONS.md](DATA_CONVENTIONS.md) and [SECURITY_COMPLIANCE.md](../security/SECURITY_COMPLIANCE.md)). CI fails on untagged columns or `PII:identity`/`PII:contact`/`PII:location` columns outside approved schemas.
8. **Stage tags:** each migration header states `-- stage: A`. Migrations for later stages are not added early.

## Migration file header (required)
Every migration except a concurrent index:

```sql
-- migrate:up
-- change: CHG-0042-order-delivery-code
-- phase: expand            -- expand | migrate | contract
-- stage: 0
-- requires:                -- migration ids that must already be deployed (contract phase: the expand and data migration)
-- risk: low                -- low | medium | high (high needs a second reviewer)
SET lock_timeout = '5s';
SET statement_timeout = '60s';
...
-- migrate:down
```

A concurrent index has the same header fields, `transaction:false` on the up marker and no `SET` lines (rules 4 and 5):

```sql
-- migrate:up transaction:false
-- change: CHG-0043-item-name-index
-- phase: expand            -- expand | migrate | contract
-- stage: 0
-- requires:                -- migration ids that must already be deployed (contract phase: the expand and data migration)
-- risk: low                -- low | medium | high (high needs a second reviewer)
CREATE INDEX CONCURRENTLY item_name_idx ON item (name);
-- migrate:down
```

## Enforcement in CI
1. **Squawk** runs on every new or changed migration (`pnpm db:lint`). `.squawk.toml` pins the PostgreSQL version and enables the safety rules, including: no non-concurrent index creation, no concurrent index inside a transaction, lock and statement timeouts required, no drop column, no drop constraint, no rename, no type change, no adding a `NOT NULL` or a volatile default without the safe pattern.
2. **Contract gate:** Squawk's destructive-operation rules fail by default. A contract migration may suppress them only through an inline ignore with a reason (`-- squawk-ignore <rule> -- <reason>`; without the second pair of dashes the ignore does not work), and only if `tools/check-migrations` confirms: `phase: contract`; each `requires` entry exists in `docs/architecture/migration-ledger.md` with a `deployed_at` at least 7 days ago; the PR carries the `contract` label; the generated Kysely types no longer contain the removed element and the TypeScript build passes.
3. **Ledger:** `docs/architecture/migration-ledger.md` records change ID, phase, migration file, merged date, deployed date. Updated by the deploy job.
4. **Header check:** missing header fields, wrong stage tag, or an edited applied migration fail CI.
5. **Dry run:** migrations are applied to a copy of a production-shaped synthetic database in CI, and the lock wait times are recorded.

## `.squawk.toml` (starting point; verify option names against the Squawk version pinned in T0-023)
```toml
pg_version = "<pinned>"
assume_in_transaction = true      # also for transaction:false: PostgreSQL runs a section's statements as one transaction
excluded_rules = []               # exclusions require an ADR
```

## Deploy order
Expand migration → deploy code that tolerates both shapes → migrate (backfill job) → deploy code that uses only the new shape → (≥ 7 days) contract migration. Never deploy code and a destructive migration together.
