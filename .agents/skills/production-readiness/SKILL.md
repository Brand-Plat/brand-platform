---
name: production-readiness
description: Use when adding or changing a health or readiness check, process startup or shutdown, a deploy, release or rollback step, configuration that differs between environments, metrics, alerts or runbooks for a feature; when writing or planning a load test, failure-injection run or drill; or when deciding whether a feature is ready to switch on in production.
---

# Production readiness

Code that passes its tests is not yet ready for production. It also has to start and stop safely, deploy beside the previous version, tell us when it is sick, and survive the failures we drill. Source: Nygard, Release It! (2nd edition), chapters 7, 8, 9, 10, 13, 14, 15 and 17.

## Health, start and stop

- **Liveness and readiness are different.** Liveness: the process runs; it checks no dependency, so a database outage does not get every instance restarted. Readiness: the process can serve, meaning database reachable, required config and secrets loaded, schema at the expected version. The deploy agent switches traffic on readiness. (R-OPS-010)
- **Health detail stays internal.** Version, commit, pool, queue and breaker state are useful to operators, and to attackers. Expose them on an internal endpoint only. The public probe sees a status and nothing else. (R-OPS-010)
- **Ready after warm-up.** Report ready only once pools, config and secrets are loaded. (R-OPS-011)
- **Graceful stop.** On SIGTERM, stop taking new requests and jobs, finish in-flight work within a deadline, and release job locks. A job killed midway must be safe to resume: idempotent steps, saga state in the database. (R-OPS-011)

## Deploy beside the previous version

- During a promotion the new version starts beside the old one, and rollback means redeploying the previous tag (ENVIRONMENTS.md). So every release must work with the schema before and after its expand migration. Removing or tightening anything comes in a later release (MIGRATIONS.md, `schema-evolution`). (R-OPS-012)
- **One artefact.** The same signed image goes from staging to production. Environments differ only in configuration. Code never says `if (env === 'production')`, except the documented environment guards: production refuses to boot with non-live provider modes, debug endpoints, or secrets read from files or the environment. (R-OPS-013)
- **Planned downtime is a fallacy.** Design changes so they deploy without a maintenance window. Maintenance mode is for database promotion, not for routine releases.

## Operability ships with the feature

Before a capability is switched on in production, it ships with: (R-OPS-014)
1. the metrics OBSERVABILITY.md lists for its area, with low-cardinality labels;
2. an alert if it can lose money, stock or data (UNKNOWN payments ageing, stock below zero, outbox lag, dead letters);
3. its degradation mode in RELIABILITY_AND_DR.md;
4. a runbook entry for its failure in `docs/ops/runbooks`.

Use a feature flag to land the code dark until all four exist.

## Prove it under load and failure

- **Model real traffic.** The 3× load test mixes real sessions: browse, search, product page, cart and checkout in a realistic ratio. Add crawlers and bots, a campaign spike, slow mobile connections and clients that retry. Hammering one endpoint proves little. (R-OPS-015)
- **Inject the failures you planned for.** Each degradation mode is exercised in staging before the gate: provider outage, duplicate and late webhooks, Redis down, replica loss, worker killed after commit. Write a report for each run. Fault injection in production needs an ADR. (R-OPS-016)
- **Drills are part of the system.** Restore, promotion, unseal and provider-outage drills run on the calendar in RELIABILITY_AND_DR.md, and each produces a written report with fixes.

## By stage

Your stage is the task's `stage`, never later than `CURRENT_STAGE` in docs/STAGES.md. Apply every row up to it. A later row only tells you what to keep compatible; build nothing from it.

| Stage | What applies |
|---|---|
| [0] | Liveness and readiness on both entrypoints, graceful shutdown for the web server and workers, environment guards and startup config validation (T0-015). One-image promotion, and deploy and rollback proven end to end (T0-050). No load test at Stage 0; its drills are T0-050. |
| [A] | Production begins. Every capability ships its metrics, alerts, degradation mode and runbook. The runbooks required before launch exist. The A exit gate runs the realistic 3× load test, a failure-injection run and a restore drill (STAGES.md rule 4). The monthly and quarterly drill calendar starts. |
| [B] | HA automation (Patroni) and second-site DR are drilled quarterly with a full failover. The mobile apps' minimum-version gate and kill switch are part of every release plan. The second payment provider's outage is drilled. |
| [C] | New stores (columnar, change data capture) each get readiness, metrics, alerts, a runbook and a restore drill before they serve anything. |
| [D] | Each extracted service has its own health checks, deploy and rollback, and runbook. Fault injection broadens to network faults between services. |
| [E] | Switchover and disaster-recovery drills at least yearly and after replication changes, recorded in the runbook (CFG-008). |

## Project binding

- Promotion flow, guards, rollback and break-glass: [ENVIRONMENTS.md](../../../docs/architecture/ENVIRONMENTS.md) and [HOSTING_AND_DEPLOYMENT.md](../../../docs/architecture/HOSTING_AND_DEPLOYMENT.md). Expand and contract: [MIGRATIONS.md](../../../docs/architecture/MIGRATIONS.md).
- Metrics, alerts and logging rules: [OBSERVABILITY.md](../../../docs/architecture/OBSERVABILITY.md). Service levels, degradation, recovery targets and drills: [RELIABILITY_AND_DR.md](../../../docs/architecture/RELIABILITY_AND_DR.md).
- Runbooks and drill reports: `docs/ops/runbooks/`. Stage exit gates: [STAGES.md](../../../docs/STAGES.md). Agents never touch production; promotion is the founder's (AGENTS.md).
- The patterns that make the system survive failures: `stability-patterns`. Config and secrets handling: `sensitive-data`.
