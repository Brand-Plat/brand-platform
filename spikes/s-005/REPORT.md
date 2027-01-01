# S-005 report: dbmate and Squawk against our migration rules

Spike date 2027-01-01. Branch `feat/s-005-squawk-dbmate`, a draft that is never merged (factory/decisions/FD-001.md, item 11). Versions: dbmate 2.39.0, squawk-cli 2.77.0, PostgreSQL 17 (the image pinned in `packages/test-support/src/postgres/server.ts`).

## Result

**Keep dbmate and Squawk. ADR-0006's revisit trigger did not fire:** the tests found no incompatibility between the two tools. They did find that `docs/architecture/MIGRATIONS.md` asks for things that cannot all be true for a concurrent index:

1. **Rules 4 and 5 conflict.** A concurrent index must be alone in its section, so it cannot carry the two `SET` lines that Rule 5 requires of every migration. With them, the migration fails.
2. **`transaction:false` is invisible to Squawk.** Squawk also skips a file with one statement, so a concurrent index without the option passes its concurrent-index rule and then fails on deploy. Our linter has to check this.
3. **A failed index build can look finished.** It leaves an invalid index. A second run with `IF NOT EXISTS` then records the migration as applied, and the index stays invalid. Squawk's `prefer-robust-stmts` rule, on by default, asks for `IF NOT EXISTS`.

## Decisions asked of the founder

| Decision | Recommendation |
|---|---|
| How a concurrent index gets its time limits | In the connection URL of the migration run |
| Which limits | `statement_timeout=0` and `lock_timeout=60s`, for that run only. The 60s is a proposal, not a measured value |
| How that migration is released | Alone: no other pending migration in the same run |
| How an invalid index is caught | The migration run fails when any index is invalid afterwards |
| Accept the ADR and the rule text below | Yes, in the documentation pull request that marks S-005 done |

## What MIGRATIONS.md says, and what happens

"dbmate test" is `packages/test-support/src/spike-s-005/dbmate.int.test.ts` (run with `pnpm test:int -- spike-s-005`). "Linter test" is `tests/lint-migrations/lint-migrations.test.mjs`. Each test title starts with the id given here.

| Claim | Holds? | Evidence |
|---|---|---|
| dbmate expects the down marker; an empty down section is fine (Rule 1) | Yes. A file without it is refused and applies nothing | dbmate test AC-1 |
| Our header works after the up marker | Yes | dbmate test AC-1 |
| Squawk must see only the up section (Rule 1) | Yes. On the raw file it reports the down section | Linter test AC-6 |
| dbmate wraps a migration in a transaction by default (`.squawk.toml` comment) | Yes. A failed migration leaves nothing behind | dbmate test AC-2 |
| `transaction:false` lets a concurrent index run alone (Rule 4) | Yes. Without the option it fails | dbmate test AC-3 |
| Every migration sets both timeouts (Rule 5) | **No**, not for a concurrent index: with the `SET` lines in its section, it fails | dbmate test AC-4a |
| `assume_in_transaction = true`, "unless transaction:false" | **No.** Keep it on for `transaction:false` too. PostgreSQL runs the statements of one section as one transaction, so turning it off would pass a file that fails | dbmate test AC-4a, linter test AC-7c |
| Squawk refuses a concurrent index inside a transaction (Enforcement 1) | **Only when the file has a second statement.** The linter adds one | Linter test AC-7a |
| Squawk requires both timeouts (Enforcement 1) | Yes, for statements it counts as slow. The rules are `require-lock-timeout` and `require-statement-timeout` | Linter test AC-7e |
| An inline ignore can carry a reason (Enforcement 2) | Yes, but only after two dashes: `-- squawk-ignore ban-drop-column -- <reason>`. A bare reason is read as part of the rule name, and the rule still fires | Linter test AC-9 |

Rules 2, 3, 6, 7 and 8, the contract gate, the ledger, the header check and the dry run were not tested. T0-023 builds those checks.

### Broken marker layouts

| Layout | dbmate | Our linter |
|---|---|---|
| No down marker | Refuses | Refuses |
| A statement before the first up marker | Refuses | Refuses |
| A second down marker with no up marker of its own | Refuses | Refuses |
| A down marker before the up marker, with another after it | **Applies the file** | Refuses |
| `transaction:FALSE` or another unknown option | Ignores it, from its source (`pkg/dbmate/migration.go`); not tested | Refuses |
| `transaction:false` inside the comment after a marker | **Obeys it** | Refuses |
| A down section with statements | Not tested | Refuses (Rule 1) |

dbmate exits with code 2, not 1, when it refuses a file or a migration fails.

## Ways to set the limits for a concurrent index

| Way | Applies? | Limits in force? | Verdict |
|---|---|---|---|
| (a) Both `SET`s and the index in one `transaction:false` section | No (AC-4a) | — | Impossible |
| (b) Each `SET` and the index in `transaction:false` sections of their own | Yes (AC-4b) | Yes (AC-4b) | Not chosen |
| (c) The index alone, limits in the connection URL | Yes (AC-4c) | Yes, also `statement_timeout=0` (AC-4c) | **Chosen** |

Why not (b): it works only while each section gets the same database connection. In dbmate's source (`pkg/dbmate/db.go`), a `transaction:false` section runs on the connection pool, and nothing there keeps the sections on one connection. It also needs three up and three down markers for one index.

## Connection and time limits

### Do limits in the connection URL need a direct connection?

**Yes: use one.** The migration URL should go straight to PostgreSQL, not through the pooler ADR-0006 puts in front of the database. **None of this was tested with PgBouncer.** It comes from its documentation (https://www.pgbouncer.org/config.html and https://www.pgbouncer.org/features.html, read on 2027-01-01 while planning), and no pooler is chosen yet (T0-068).

- **By default the connection is refused.** PgBouncer allows only startup parameters it tracks; "All other parameters will raise an error." `lock_timeout` and `statement_timeout` are not on its default list.
- **`ignore_startup_parameters` is not a fix.** It lets the connection through by ignoring the parameters. The page does not say that their values reach PostgreSQL, so the migration could run with other limits and nobody would notice.
- **`track_extra_parameters` is not confirmed as a fix.** It adds parameters to track. I could not confirm that it can track these two.
- **`SET` is no way round it.** In transaction pooling, PgBouncer lists `SET` as not supported.

So the deployment needs a second database address, for migrations only. In the tests every connection was direct.

### Is 60 seconds enough for a concurrent index on a large table?

**Do not rely on it.** No build on a large table was measured, so this report names no table size for which 60s is enough.

- `statement_timeout` covers the whole statement, from its arrival until it completes (https://www.postgresql.org/docs/17/runtime-config-client.html).
- A concurrent build scans the table twice and waits for existing transactions that could use the index (https://www.postgresql.org/docs/17/sql-createindex.html). Its time grows with the table and with other people's open transactions.
- When the limit ends the build, an invalid index stays behind (dbmate test AC-5). PostgreSQL does not use it for queries but still updates it on every write.

**Use instead, for that run only:**

| Limit | Value | Why |
|---|---|---|
| `statement_timeout` | `0` (off) | A build that is making progress is not stopped. AC-4c shows that `0` takes effect |
| `lock_timeout` | `60s` (proposal) | Waiting for an open transaction counts as a lock wait: in AC-5 one open transaction ended the build through `lock_timeout`. The build's lock does not conflict with the one that inserts, updates and deletes take (https://www.postgresql.org/docs/17/explicit-locking.html), so a longer wait does not stop them |

**Run it apart.** The `SET` lines of an earlier migration stay in force on the same connection and replace the URL's limits (dbmate test AC-4c, "SETs of an earlier default section"; shown with two sections of one file). In a mixed run, a normal migration's 60s would therefore apply to the index build too. Release a concurrent index as the only pending migration.

**Watch it.** `pg_stat_progress_create_index` shows the command and its phase (https://www.postgresql.org/docs/17/progress-reporting.html). Not tried here.

**Recover from a stopped build:**

1. Find invalid indexes: `SELECT indexrelid::regclass FROM pg_index WHERE NOT indisvalid;`. An index that is still being built can appear here too, so check that no build is running.
2. Drop the invalid index. On a live table use `DROP INDEX CONCURRENTLY`; the test used a plain `DROP INDEX`.
3. Run the same migration again. It was not recorded as applied, and it now builds a valid index (dbmate test AC-5, "after the invalid index is dropped").

If the second run came first, the migration is already recorded over an invalid index. Then drop the index and create it in a new forward migration. `REINDEX INDEX CONCURRENTLY` is PostgreSQL's documented alternative; neither was tested.

## Draft ADR

For `docs/adr/0057-concurrent-index-migrations-take-their-limits-from-the-connection.md`, if 0057 is still the next free number:

```markdown
# ADR-0057: Concurrent index migrations take their time limits from the connection

Status: Proposed
Stage: 0
Date: <date>
Owner: Repository owner
Supersedes: None
Superseded by: None
RFC/Issue: S-005

## Context
ADR-0006 chose dbmate and Squawk, with S-005 as its revisit trigger. S-005 (draft pull request, never merged; `spikes/s-005/REPORT.md`) found no incompatibility between the tools, so ADR-0006 stands. It found that a concurrent index cannot share its section with the `SET` lines every migration had to carry: dbmate sends a section in one call, and PostgreSQL runs its statements as one transaction. It also found that a stopped build leaves an invalid index, which a second run with `IF NOT EXISTS` records as done.

## Decision
1. A `CREATE INDEX CONCURRENTLY` migration holds only that statement, in a `transaction:false` section. Its `lock_timeout` and `statement_timeout` come from the connection URL.
2. That run uses `statement_timeout=0` and `lock_timeout=60s`, and has no other pending migration.
3. Migrations connect directly to PostgreSQL, never through the pooler.
4. A migration run fails when an index is invalid afterwards.
5. `tools/lint-migrations` checks the markers itself, gives Squawk only the up sections, and always assumes a transaction.

## Consequences
- The deployment keeps a second, direct database address for migrations.
- A release with a concurrent index needs a run of its own.
- Our linter depends on how dbmate reads markers, so an upgrade of dbmate or Squawk runs the linter's tests again.

## Revisit trigger
dbmate sends statements one by one, Squawk reads dbmate's markers, or the chosen pooler is shown to pass both limits through.
```

## Replacement text

### docs/architecture/MIGRATIONS.md

Rule 1, its last sentence:

> Squawk is run on the up sections only: `tools/lint-migrations` removes the rest and keeps the line numbers. The down section holds only comments and blank lines. After a marker only `transaction:true` or `transaction:false` may stand, then a comment that does not name the option.

Rule 4:

> **Indexes:** `CREATE INDEX CONCURRENTLY IF NOT EXISTS` in a migration marked `transaction:false` that contains only that statement, without the two `SET` lines. It is the only pending migration of its run. If the build is stopped, drop the invalid index before running it again (ADR-0057).

Rule 5:

> **Timeouts:** every migration sets `SET lock_timeout = '5s'; SET statement_timeout = '60s';`. The exception is a concurrent index, whose run sets `lock_timeout=60s` and `statement_timeout=0` in the connection URL, on a direct connection to PostgreSQL (ADR-0057). Other long operations are jobs, not migrations.

Enforcement in CI, item 2, after "an inline ignore with a reason":

> (`-- squawk-ignore <rule> -- <reason>`; without the second pair of dashes the ignore does not work)

`.squawk.toml`, the `assume_in_transaction` line:

```toml
assume_in_transaction = true      # also for transaction:false: PostgreSQL runs a section's statements as one transaction
```

Open items: remove the S-005 line.

### docs/guides/creating-a-migration.md

Step 2, its first bullet:

> Include `-- migrate:up`, `-- change: CHG-XXXX-<slug>`, `-- phase: expand|migrate|contract`, `-- stage: 0`, `-- requires:`, `-- risk: low|medium|high`, `SET lock_timeout = '5s';`, `SET statement_timeout = '60s';`, and an empty `-- migrate:down` marker. A concurrent index is the exception: its marker is `-- migrate:up transaction:false`, and it has no `SET` lines, because it must be the only statement.

Rollback and fix guidance, a new bullet:

> **A concurrent index build was stopped:** drop the invalid index, then run the migration again. Do not simply run it again: `IF NOT EXISTS` would record it as applied with the index still invalid.

### .claude/skills/writing-migrations/SKILL.md

In "Our rules first", replace "`lock_timeout` 5 s and `statement_timeout` 60 s; `CREATE INDEX CONCURRENTLY` alone in a `transaction:false` file;" with:

> `lock_timeout` 5 s and `statement_timeout` 60 s; `CREATE INDEX CONCURRENTLY` alone in a `transaction:false` file, with no `SET` lines and in a run of its own (ADR-0057);

## What T0-023 must build

`tools/lint-migrations.mjs` on this branch is a prototype. T0-023 writes the real tool, and can start from its tests.

1. The linter as in the draft ADR, plus snake_case names and the header check. The root `.squawk.toml` replaces `spikes/s-005/squawk.toml`.
2. Close the prototype's known gaps:
   - `-- squawk-ignore-file` with no rule names, an ignore that names the concurrent-index rule, and `-- squawk-disable-assume-in-transaction` each silence a check. Decide which ignores are allowed.
   - A `transaction:false` section may hold any statement, and its timeout rules are off. Allow only a concurrent statement there.
3. `pnpm db:migrate`: a direct connection, the two sets of limits, a refusal to mix a concurrent index with other pending migrations, and a failure when an index is invalid afterwards.
4. Treat any exit code of dbmate except 0 as a failure.

## Limits of the evidence

- Tests ran on Windows 11 with PostgreSQL 17 in Docker. CI runs them on Linux.
- Tables were empty or nearly so. Nothing here measures build time or lock waits under load.
- No pooler ran.
- Tests pin dbmate 2.39.0 and squawk-cli 2.77.0 only. Statements about their source come from reading the main branch on 2027-01-01, not the release tag.
- All data is synthetic.
