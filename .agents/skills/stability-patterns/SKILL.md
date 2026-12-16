---
name: stability-patterns
description: Use when code calls a provider, Redis, the object store or another process; when setting a timeout, retry, circuit breaker, concurrency limit or connection pool; when writing a list route, export, batch, sweeper or bulk action; when a table, log or store keeps growing; when work on the request path is CPU-heavy; or when planning for campaign traffic.
---

# Stability patterns

Most outages are not one bug. One slow dependency holds requests open, they use up the pool, and checkout stops because the SMS provider was slow. These patterns stop a crack from spreading. Source: Nygard, Release It! (2nd edition), chapters 4 and 5.

## Every integration point will fail

- **Timeouts everywhere.** Every outbound call and connection attempt has an explicit timeout from CONSISTENCY_AND_SAGAS.md §8 (10 s, payments 15 s). Every database statement and lock wait has one from `DB_STATEMENT_TIMEOUT_MS`, `DB_LOCK_TIMEOUT_MS` and `DB_IDLE_IN_TX_TIMEOUT_MS` (CONFIG_CATALOGUE.md). Library defaults are often "forever". (R-OPS-001)
- **Circuit breaker per provider.** After repeated failures, stop calling for a while and fail fast into the degradation mode RELIABILITY_AND_DR.md names: search falls back to category browsing, the fiscal queue holds invoices, payments shows "retry or use another method". Never let requests pile up behind a slow provider. (R-OPS-002)
- **A timeout is an unknown, not a failure.** Record it and reconcile (`idempotent-effects`).

## Contain the damage

- **Bulkheads.** Give each workload its own budget, so one cannot starve another. (R-OPS-003)
  - The HTTP and worker entrypoints are separate processes (ADR-0001).
  - Each job type and provider has its own concurrency, so an SMS burst cannot starve payment confirmation.
  - Reports and exports read through their own pool or a replica (`replication-and-failover`).
  - Webhook intake verifies, records and enqueues, then returns. No provider calls inline.
- **Unbalanced capacities.** The storefront can make more requests than a provider allows. Per-provider concurrency and queue smoothing protect both (SCALING.md, [A]).
- **Don't block the event loop.** Node runs every request on one thread. Image resizing, PDF rendering, large `JSON.parse`, synchronous hashing or `fs.*Sync` on the request path stall every customer. Move them to a job or use the asynchronous API. (R-OPS-009)

## Bound everything

- **Results.** List routes use cursor pagination with a maximum `limit` (API_GUIDELINES.md). Jobs and sweepers take a batch with `LIMIT` and loop. Exports stream. An `IN (...)` list never grows with the data. (R-OPS-004)
- **Payloads.** Request, upload and webhook sizes are capped at the edge and in the parser (`domain-primitives`).
- **Steady state.** Anything that accumulates has a purge, archive or rotation job with its period recorded: `core.idempotency_keys`, `core.inbox`, published `core.outbox` rows, sessions, OTP challenges, job history, logs, temporary files. A disk that fills up quietly is a top Year 1 risk (RELIABILITY_AND_DR.md). (R-OPS-005)

## Don't make it worse

- **Retries.** Retry only idempotent calls, a capped number of times, with exponential backoff and jitter. Scheduled jobs start at jittered times. When a cache entry expires, one caller refreshes it while the rest get the stale value; a thousand callers never hit the database at once (dogpile). (R-OPS-008)
- **Governors.** Automation goes wrong fast. A staff bulk price or stock edit, a mass refund or notification, a payout batch or a retention purge has a rate and size limit, and stops for a person past its threshold, for example "this would archive 4,000 products". A correctness sweeper, such as the reservation sweeper that must release expired stock (INV-003), is never paused: it alerts on an unusual volume instead. (R-OPS-007)
- **Shed load.** When the queue, pool or a dependency is saturated, reject early with the rate-limit or unavailable problem response and `Retry-After`. Don't accept work that will time out anyway. (R-OPS-006)
- **Self-denial.** Our own campaigns and creator drops are the biggest spikes. Campaign mode switches off heavy features (recommendations, live facets) before checkout degrades (SCALING.md). (R-OPS-006)

## By stage

Your stage is the task's `stage`, never later than `CURRENT_STAGE` in docs/STAGES.md. Apply every row up to it. A later row only tells you what to keep compatible; build nothing from it.

| Stage | What applies |
|---|---|
| [0] | Timeouts on every adapter, statement and lock timeouts, breakers around the sandbox adapters, separate HTTP and worker entrypoints, per-job-type concurrency, cursor pagination, batched sweepers, purge jobs for the core tables, and governors on bulk staff actions. |
| [A] | Live providers bring real failures: breakers into the degradation modes, per-provider concurrency for SMS and webhooks, load shedding with `Retry-After`, campaign-mode flags, and replica or separate pools for reports. Stability is proven by the 3× load test and failure-injection run at the A exit gate (`production-readiness`). |
| [B] | When the breaker opens, the payment router fails over to the second provider. Patroni automation gets governors: failover limits and split-brain guards. Payout and automated-refund batches are bounded and governed. |
| [C] | Recommendations, change data capture and the columnar store get their own budgets, so analytics load never touches checkout. |
| [D] | Extracted services add network hops: each one has timeouts, breakers and bulkheads at its edge. |
| [E] | Cross-site replication and the public tier are integration points too: timeouts, lag alerts and fail-safe degradation (CFG-006, CFG-007). |

## Project binding

- Timeouts, retries, backoff and breakers: [CONSISTENCY_AND_SAGAS.md](../../../docs/architecture/CONSISTENCY_AND_SAGAS.md) §8. Degradation modes and failure modes: [RELIABILITY_AND_DR.md](../../../docs/architecture/RELIABILITY_AND_DR.md).
- Pressure points by stage and campaign mode: [SCALING.md](../../../docs/architecture/SCALING.md). Pagination and rate limits: [API_GUIDELINES.md](../../../docs/api/API_GUIDELINES.md) and [SECURITY_TESTING.md](../../../docs/security/SECURITY_TESTING.md) §6.
- Job queue and outbox: ADR-0038. Retention periods: [PRIVACY_AND_RETENTION.md](../../../docs/security/PRIVACY_AND_RETENTION.md).
- Locks and timeouts inside a transaction: `transactions-and-concurrency`. Operating it all: `production-readiness`.
