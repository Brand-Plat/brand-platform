# S-005 report: dbmate and Squawk against our migration rules

Spike date 2027-01-01. Branch `feat/s-005-squawk-dbmate`, a draft that is never merged (factory/decisions/FD-001.md, item 11). Versions: dbmate 2.39.0, squawk-cli 2.77.0, PostgreSQL 17 (the image pinned in `packages/test-support/src/postgres/server.ts`).

## Result

**Keep dbmate and Squawk. ADR-0006's revisit trigger did not fire:** the tests found no incompatibility between the two tools. They did find that `docs/architecture/MIGRATIONS.md` asks for things that cannot all be true for a concurrent index:

1. **Rules 4 and 5 conflict.** A concurrent index must be alone in its section, so it cannot carry the two `SET` lines that Rule 5 requires of every migration. With them, the migration fails.
2. **`transaction:false` is invisible to Squawk.** Squawk also skips a file with one statement, so a concurrent index without the option passes its concurrent-index rule and then fails on deploy. Our linter has to check this.
3. **A failed index build can look finished.** It leaves an invalid index. A second run with `IF NOT EXISTS` then records the migration as applied, and the index stays invalid. Squawk's `prefer-robust-stmts` rule, on by default, asks for `IF NOT EXISTS` (linter test AC-7, "Squawk asks for IF NOT EXISTS"). Without the clause, PostgreSQL refuses the second run and nothing is recorded (dbmate test AC-5, "without IF NOT EXISTS").

## Decisions asked of the founder

| Decision | Recommendation |
|---|---|
| How a concurrent index gets its time limits | In the connection URL of the migration run |
| Which limits | `statement_timeout=0` and `lock_timeout=60s`, for that run only. The 60s is a proposal, not a measured value |
| How that migration is released | Alone: no other pending migration in the same run |
| `IF NOT EXISTS` on a concurrent index | Leave it out, as Rule 4 does today. See the next table |
| How an invalid index is caught | The migration run fails when any index is invalid afterwards |
| Accept the ADR and the rule text below | Yes, in the documentation pull request that marks S-005 done |

The two forms of a concurrent index, after a build was stopped:

| Form | Second run | Squawk |
|---|---|---|
| `CREATE INDEX CONCURRENTLY` (recommended) | Refused, "already exists"; no version is recorded, so the failure stays visible | `prefer-robust-stmts` fires, so the linter must leave that rule out for a `transaction:false` section. The prototype does not do this yet |
| `CREATE INDEX CONCURRENTLY IF NOT EXISTS` | **Recorded as applied over the invalid index.** Only a check afterwards catches it | Passes |

## What MIGRATIONS.md says, and what happens

"dbmate test" is `packages/test-support/src/spike-s-005/dbmate.int.test.ts` (run with `pnpm test:int -- spike-s-005`). "Linter test" is `tests/lint-migrations/lint-migrations.test.mjs`. Each test title starts with the id given here.

| Claim | Holds? | Evidence |
|---|---|---|
| dbmate expects the down marker; an empty down section is fine (Rule 1) | Yes. A file without it is refused and applies nothing | dbmate test AC-1 |
| Our header works after the up marker | Yes | dbmate test AC-1 |
| Squawk must see only the up section (Rule 1) | Yes. On the raw file it reports the down section | Linter test AC-6 |
| dbmate wraps a migration in a transaction by default (`.squawk.toml` comment) | Yes, for each section on its own. Without the option, a concurrent index fails because it is inside a transaction. AC-2 (a failed section leaves nothing behind) does not prove it alone, because PostgreSQL also rolls back statements sent together. Nothing here shows that a file with several sections fails as a whole | dbmate tests AC-3 ("the same file without the option fails") and AC-2 |
| `transaction:false` lets a concurrent index run alone (Rule 4) | Yes. Without the option it fails | dbmate test AC-3 |
| Every migration sets both timeouts (Rule 5) | **No**, not for a concurrent index: with the `SET` lines in its section, it fails | dbmate test AC-4a |
| `assume_in_transaction = true`, "unless transaction:false" | **No.** Keep it on for `transaction:false` too. PostgreSQL runs the statements of one section as one transaction, so turning it off would pass a file that fails | dbmate test AC-4a, linter test AC-7c |
| Squawk refuses a concurrent index inside a transaction (Enforcement 1) | **Only when the file has a second statement.** The linter adds one | Linter tests AC-7 ("Squawk itself lets a concurrent index") and AC-7a |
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
| `transaction:FALSE`, or `transaction:false--why` | **Ignores it** and runs the section in a transaction (AC-3) | Refuses |
| Another unknown option, such as `lock:false` | Ignores it, from its source (`pkg/dbmate/migration.go`); not tested | Refuses |
| A non-breaking space after `transaction:false` | **Ignores the option** (AC-3) | Refuses |
| A non-breaking space between `--` and `migrate:up` | Refuses: it sees no up marker (AC-1) | Refuses |
| `transaction:false` inside the comment after a marker | **Obeys it** | Refuses |
| A down section with statements | Not tested | Refuses (Rule 1) |
| A `/* */` comment before the first up marker | Refuses: it takes it for a statement (AC-1) | Refuses |
| A `/* */` comment in the down section | Not tested | Refuses: only `--` comments pass, in the down section and before the first up marker (founder, 2027-01-01) |

The linter's rule for a marker line: `-- migrate:up` or `-- migrate:down`, then at most `transaction:true` or `transaction:false`, then at most a `--` comment that does not name the option, with only spaces or tabs between them. Any other line that contains `migrate:up` or `migrate:down` is refused, also a comment. dbmate read such a file the same way, with tabs, several spaces and Windows line ends together (AC-3).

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

**Yes: use one.** The migration URL should go straight to PostgreSQL, not through the pooler ADR-0006 puts in front of the database. **None of this was tested with PgBouncer.** It comes from its documentation (https://www.pgbouncer.org/config.html and https://www.pgbouncer.org/features.html, read on 2027-01-01 while planning). Those pages describe the current release, whose number was not noted. No pooler is chosen yet (T0-068).

- **By default the connection is refused.** PgBouncer allows only startup parameters it tracks; "All other parameters will raise an error." `lock_timeout` and `statement_timeout` are not on its default list.
- **`ignore_startup_parameters` is not a fix.** It lets the connection through by ignoring the parameters. The page does not say that their values reach PostgreSQL, so the migration could run with other limits and nobody would notice.
- **`track_extra_parameters` may pass the values on, but do not rely on it.** Two things differ here:
  - **The value given at connection start.** A reviewer of this report read the page on 2027-01-01: for a listed parameter that PostgreSQL does not report to clients, PgBouncer can still set the startup value on the server when the client becomes active. That would cover limits in the URL. I could not open the page again to check.
  - **A later change with `SET`.** The same reviewer read that other limits apply to these. Neither timeout is on PostgreSQL's list of parameters it reports (https://www.postgresql.org/docs/17/protocol-flow.html#PROTOCOL-ASYNC), so do not expect PgBouncer to follow a later `SET` of them.

  Before anyone uses a pooler for migrations, its exact version has to be tested with the AC-4c probe.
- **`SET` is no way round it.** In transaction pooling, PgBouncer lists `SET` as not supported.

So the deployment needs a second database address, for migrations only. In the tests every connection was direct.

### Is 60 seconds enough for a concurrent index on a large table?

**Do not rely on it.** No build on a large table was measured, so this report names no table size for which 60s is enough.

- `statement_timeout` covers the whole statement, from its arrival until it completes (https://www.postgresql.org/docs/17/runtime-config-client.html).
- A concurrent build scans the table twice and waits for existing transactions that could use the index (https://www.postgresql.org/docs/17/sql-createindex.html). Its time grows with the table and with other people's open transactions.
- When the limit ends the build, an invalid index stays behind (dbmate test AC-5). PostgreSQL does not use it for queries. Whether writes still update it depends on how far the build got, which `pg_index.indisready` shows: when it is false, inserts and updates skip the index (https://www.postgresql.org/docs/17/catalog-pg-index.html). In AC-5 the build stopped while it waited for the open transaction, and the index was neither valid nor ready. A build that stops later can leave an index that slows every write; that was not tested.

**Use instead, for that run only:**

| Limit | Value | Why |
|---|---|---|
| `statement_timeout` | `0` (off) | A build that is making progress is not stopped. AC-4c shows that `0` takes effect |
| `lock_timeout` | `60s` (proposal) | Waiting for an open transaction counts as a lock wait: in AC-5 one open transaction ended the build through `lock_timeout`. The build's lock does not conflict with the one that inserts, updates and deletes take (https://www.postgresql.org/docs/17/explicit-locking.html), so a longer wait does not stop them |

**Run it apart.** The `SET` lines of an earlier migration stay in force on the same connection and replace the URL's limits (dbmate tests AC-4c, "SETs of an earlier default section" within one file and "SETs of an earlier migration" across two files of one run). In a mixed run, a normal migration's 60s can therefore apply to the index build too; it did in both tests. Release a concurrent index as the only pending migration.

**Watch it.** `pg_stat_progress_create_index` shows the command and its phase (https://www.postgresql.org/docs/17/progress-reporting.html). Not tried here.

**Recover from a stopped build:**

1. Find invalid indexes: `SELECT indexrelid::regclass FROM pg_index WHERE NOT indisvalid;`. An index that is still being built can appear here too, so check that no build is running.
2. Drop the invalid index. On a live table use `DROP INDEX CONCURRENTLY`; the test used a plain `DROP INDEX`.
3. Run the same migration again. It was not recorded as applied, and it now builds a valid index (dbmate test AC-5, "after the invalid index is dropped").

If the migration used `IF NOT EXISTS` and the second run came first, it is already recorded over an invalid index. Then drop the index and create it in a new forward migration. `REINDEX INDEX CONCURRENTLY` is PostgreSQL's documented alternative; neither was tested.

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
ADR-0006 chose dbmate and Squawk, with S-005 as its revisit trigger. S-005 (draft pull request, never merged; `spikes/s-005/REPORT.md`) found no incompatibility between the tools, so ADR-0006 stands. It found that a concurrent index cannot share its section with the `SET` lines every migration had to carry: dbmate sends a section in one call, and PostgreSQL runs its statements as one transaction. It also found that a stopped build leaves an invalid index. A second run with `IF NOT EXISTS` records it as done; without that clause the second run is refused.

## Decision
1. A `CREATE INDEX CONCURRENTLY` migration holds only that statement, without `IF NOT EXISTS`, in a `transaction:false` section. Squawk's `prefer-robust-stmts` rule is off for that section. Its `lock_timeout` and `statement_timeout` come from the connection URL.
2. That run uses `statement_timeout=0` and `lock_timeout=60s`, and has no other pending migration.
3. Migrations connect directly to PostgreSQL, never through the pooler.
4. A migration run fails when an index is invalid afterwards.
5. `tools/lint-migrations` checks the markers itself, gives Squawk only the up sections, and always assumes a transaction.

## Consequences
- The deployment keeps a second, direct database address for migrations.
- A release with a concurrent index needs a run of its own.
- Our linter depends on how dbmate reads markers, so an upgrade of dbmate or Squawk runs the linter's tests again.

## Enforcement
- **Planned gate G-027** (`pnpm db:migrate && pnpm db:lint`, T0-023) enforces items 1 and 5. Its fixtures in `tests/fixtures/migrations` include: a concurrent index without the option, one with the `SET` lines, one with `IF NOT EXISTS`, a marker with an unknown option, and a down section with a statement. Until T0-023 makes the gate exist, review enforces them.
- **Tests of `pnpm db:migrate`** (T0-023) enforce items 2 and 4: it refuses a concurrent index next to another pending migration, the limits are in force during the run, and a run that leaves an invalid index fails.
- **Item 3 cannot be checked in CI**, which has no pooler. A person checks the migration address when the deploy is set up, and again in the review of any change to it.

## Revisit trigger
dbmate sends statements one by one, Squawk reads dbmate's markers, or the chosen pooler is shown to pass both limits through.
```

## Replacement text

### docs/architecture/MIGRATIONS.md

Rule 1, its last sentence:

> Squawk is run on the up sections only: `tools/lint-migrations` removes the rest and keeps the line numbers. The down section and the lines before the first up marker hold only `--` comments and blank lines, no `/* */`. After a marker only `transaction:true` or `transaction:false` may stand, then a `--` comment that does not name the option, with only spaces or tabs between them. No other line contains `migrate:up` or `migrate:down`.

Rule 4:

> **Indexes:** `CREATE INDEX CONCURRENTLY`, without `IF NOT EXISTS`, in a migration marked `transaction:false` that contains only that statement, without the two `SET` lines. It is the only pending migration of its run. If the build is stopped, drop the invalid index before running it again (ADR-0057).

Rule 5:

> **Timeouts:** every migration sets `SET lock_timeout = '5s'; SET statement_timeout = '60s';` unless a batch job or a concurrent index. The run of a concurrent index sets `lock_timeout=60s` and `statement_timeout=0` in the connection URL, on a direct connection to PostgreSQL (ADR-0057). Other long operations are jobs, not migrations.

"Unless a batch job" stays as it is today: S-005 tested no batch job.

Migration file header (required), the text under the heading, up to "Enforcement in CI":

> Every migration except a concurrent index:
>
> ```sql
> -- migrate:up
> -- change: CHG-0042-order-delivery-code
> -- phase: expand            -- expand | migrate | contract
> -- stage: 0
> -- requires:                -- migration ids that must already be deployed (contract phase: the expand and data migration)
> -- risk: low                -- low | medium | high (high needs a second reviewer)
> SET lock_timeout = '5s';
> SET statement_timeout = '60s';
> ...
> -- migrate:down
> ```
>
> A concurrent index has the same header fields, `transaction:false` on the up marker and no `SET` lines (rules 4 and 5):
>
> ```sql
> -- migrate:up transaction:false
> -- change: CHG-0043-item-name-index
> -- phase: expand            -- expand | migrate | contract
> -- stage: 0
> -- requires:                -- migration ids that must already be deployed (contract phase: the expand and data migration)
> -- risk: low                -- low | medium | high (high needs a second reviewer)
> CREATE INDEX CONCURRENTLY item_name_idx ON item (name);
> -- migrate:down
> ```

The first example is today's, unchanged. The second was run once by hand, not in a test that stays: dbmate applied it and the index was valid. The prototype linter reports only `prefer-robust-stmts` on it, the rule T0-023 leaves out.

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

> **A concurrent index build was stopped:** drop the invalid index, then run the migration again. Until the index is dropped, a second run fails because the index already exists. Do not add `IF NOT EXISTS` to get past that: the migration would be recorded as applied with the index still invalid.

### .claude/skills/writing-migrations/SKILL.md

In "Our rules first", replace "`lock_timeout` 5 s and `statement_timeout` 60 s; `CREATE INDEX CONCURRENTLY` alone in a `transaction:false` file;" with:

> `lock_timeout` 5 s and `statement_timeout` 60 s; `CREATE INDEX CONCURRENTLY` alone in a `transaction:false` file, with no `SET` lines and in a run of its own (ADR-0057);

### docs/architecture/ENVIRONMENTS.md

Three lines need the direct address or the separate run.

Section 3, the row of `kv/<env>/server/database`:

> | `kv/<env>/server/database` | connection details for the application role and the migrator role (two roles: the application cannot alter schema); the migrator's address goes straight to PostgreSQL, never through the pooler (ADR-0057) | server HTTP and worker (application); deploy agent (migrator) |

Section 5, item 3, replace "runs expand-only migrations, restarts services and runs health checks." with:

> runs expand-only migrations over the migrator's direct address, restarts services and runs health checks. A concurrent index is the only pending migration of its run, with its own time limits in the connection URL (MIGRATIONS.md, rules 4 and 5).

Section 5, item 4, replace "runs expand-only migrations first, starts the new version beside the old," with:

> runs expand-only migrations first, over the migrator's direct address, starts the new version beside the old,

and add after its last sentence:

> A concurrent index is a promotion of its own too: it is the only pending migration of its run, with its own time limits in the connection URL (MIGRATIONS.md, rules 4 and 5).

### docs/ops/runbooks/deploy-and-rollback.md

Steps, step 3:

> 3. Apply migrations (illustrative: `pnpm db:migrate`) over the direct database address, never through the pooler, with a lock timeout; stop if it waits more than the configured limit. A concurrent index is the only pending migration of its run, with `lock_timeout=60s` and `statement_timeout=0` in the connection URL (docs/architecture/MIGRATIONS.md, rules 4 and 5). If that build stops, drop the invalid index before you run it again.

## What T0-023 must build

`tools/lint-migrations.mjs` on this branch is a prototype. T0-023 writes the real tool, and can start from its tests.

1. The linter as in the draft ADR, plus snake_case names and the header check. The root `.squawk.toml` replaces `spikes/s-005/squawk.toml`.
2. Close the prototype's known gaps:
   - `-- squawk-ignore-file` with no rule names, an ignore that names the concurrent-index rule, and `-- squawk-disable-assume-in-transaction` each silence a check (linter tests AC-9). Decide which ignores are allowed.
   - A `transaction:false` section may hold any statement, and its timeout rules are off. Allow only a concurrent statement there.
   - `prefer-robust-stmts` still fires on a concurrent index without `IF NOT EXISTS`. If the founder takes that form, leave the rule out for a `transaction:false` section and refuse the clause there.
3. `pnpm db:migrate`: a direct connection, the two sets of limits, a refusal to mix a concurrent index with other pending migrations, and a failure when an index is invalid afterwards.
4. Treat any exit code of dbmate except 0 as a failure.

## Limits of the evidence

- Tests ran on Windows 11 with PostgreSQL 17 in Docker. CI runs them on Linux.
- Tables were empty or nearly so. Nothing here measures build time or lock waits under load.
- No pooler ran.
- Tests pin dbmate 2.39.0 and squawk-cli 2.77.0 only. Statements about their source come from reading the main branch on 2027-01-01, not the release tag.
- All data is synthetic.
