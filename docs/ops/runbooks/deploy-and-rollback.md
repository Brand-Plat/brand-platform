# Deploy and roll back the application

- **Owner:** Release owner (Backend / Platform lead)
- **Environment:** Staging and production (onshore runner/registry)
- **Version:** 0.1.0
- **Last validated:** Never (Stage 0 baseline)
- **Validation state:** Unvalidated — illustrative
- **Exercise report:** None yet (file under [drill-reports/README.md](drill-reports/README.md))

**Trigger:** Every release; any failed release

**Roles:** Release owner; second person for production database changes

**Drill frequency:** Per release (staging rehearsal); production rollback drilled quarterly

## Preconditions
- CI is green on the release commit (typecheck, lint, unit, architecture, contract, SQL tests, Squawk).
- Migrations in the release are expand-only or contract-after-soak (docs/architecture/MIGRATIONS.md). A migration that is not backward compatible with the previous app version blocks the release.
- Staging ran the same release with synthetic data; smoke test passed.

## Steps
> Note: Commands and targets below are **illustrative** until the hosting target is chosen and validated by a drill.

1. Announce the release window in the team channel.
2. Take a database restore point marker (record the WAL position).
3. Apply migrations (illustrative: `pnpm db:migrate`) over the direct database address, never through the pooler, with a lock timeout; stop if it waits more than the configured limit. A concurrent index is the only pending migration of its run, with `lock_timeout=60s` and `statement_timeout=0` in the connection URL (docs/architecture/MIGRATIONS.md, rules 4 and 5). If that build stops, drop the invalid index with `DROP INDEX CONCURRENTLY` before you run it again.
4. Deploy the new server image to one instance; wait for readiness; watch error rate and p95 for 10 minutes.
5. Shift traffic gradually (10%, 50%, 100%) through Caddy upstream weights; watch the payment success rate and order rate at each step.
6. Deploy workers last, one at a time, so in-flight jobs finish (graceful shutdown drains in-flight jobs).
7. Record the release in the release log with commit, migration ids and who.

## Verification
- Smoke: browse, add to cart, checkout with the sandbox provider in staging only; in production check health endpoints, error rate, order rate, queue depth, outbox lag.
- No new error codes spiking; fiscal queue and payment UNKNOWN count unchanged.

## Rollback
- Rollback is application-first: redeploy the previous image. Because migrations are expand-only, the previous image still works.
- Never roll a database back by dropping a column the new image wrote; fix forward with a new migration or restore from PITR (separate runbook) only for data loss.
- Disable the feature flag first when the problem is one feature.

## Record
Write the date (UTC), who, timings, what was different from this text, and the fixes. File the report under [`drill-reports/README.md`](drill-reports/README.md) without embedding logs inline in this runbook.
