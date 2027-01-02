# ADR-0057: Concurrent index migrations take their time limits from the connection

Status: Accepted
Stage: 0
Date: 2027-01-02
Owner: Repository owner
Supersedes: None
Superseded by: None
RFC/Issue: S-005

## Context
ADR-0006 chose dbmate and Squawk, with S-005 as its revisit trigger. S-005 (draft pull request #160, never merged; its `spikes/s-005/REPORT.md` at commit `06749bb`) found no incompatibility between the tools, so ADR-0006 stands. It found that a concurrent index cannot share its section with the `SET` lines every migration had to carry: dbmate sends a section in one call, and PostgreSQL runs its statements as one transaction. It also found that a stopped build leaves an invalid index. A second run with `IF NOT EXISTS` records it as done; without that clause the second run is refused.

## Decision
1. A `CREATE INDEX CONCURRENTLY` migration holds only that statement, without `IF NOT EXISTS`, in a `transaction:false` section. Squawk's `prefer-robust-stmts` rule is off for that section. Its `lock_timeout` and `statement_timeout` come from the connection URL.
2. That run uses `statement_timeout=0` and `lock_timeout=60s`, and has no other pending migration. The 60 seconds is a starting value, not a measured one.
3. Migrations connect directly to PostgreSQL, never through the pooler.
4. A migration run fails when it leaves an invalid index behind.
5. `tools/lint-migrations` checks the markers itself, gives Squawk only the up sections, and always assumes a transaction.

## Consequences
- The deployment keeps a second, direct database address for migrations. After a database promotion it has to follow the new primary, as the pooler's does.
- A release with a concurrent index needs a run of its own.
- On an empty database every migration is pending at once, so T0-023 has to say how `pnpm db:migrate` applies them there.
- Our linter depends on how dbmate reads markers, so an upgrade of dbmate or Squawk runs the linter's tests again.

## Enforcement
- **Planned gate G-027** (`pnpm db:migrate && pnpm db:lint`, T0-023) enforces items 1 and 5. Its fixtures in `tests/fixtures/migrations` include: a concurrent index without the option, one with the `SET` lines, one with `IF NOT EXISTS`, a marker with an unknown option, and a down section with a statement. Until T0-023 makes the gate exist, review enforces them.
- **Tests of `pnpm db:migrate`** (T0-023) enforce items 2 and 4: it refuses a concurrent index next to another pending migration, the limits are in force during the run, and a run that leaves an invalid index fails.
- **Item 3 cannot be checked in CI**, which has no pooler. A person checks the migration address when the deploy is set up, and again in the review of any change to it.

## Revisit trigger
dbmate sends statements one by one, Squawk reads dbmate's markers, a concurrent index build stops at the 60-second `lock_timeout`, or the chosen pooler is shown to pass both limits through.
