---
name: slo-alerting
description: Use when adding or changing an alert, an SLO, SLI or error budget, a paging rule, a Grafana dashboard, an incident severity, a postmortem or its action items, or telemetry sampling; or when deciding whether a signal should page someone, open a ticket or only appear on a dashboard.
---

# SLOs and alerting

We are a small team with one owner on call, so a noisy alert costs a lot. People who get paged for nothing stop answering, and then the real page is missed. Alert on what customers feel and on what must never happen, and make every alert something a person can act on. Source: Majors, Fong-Jones and Miranda, Observability Engineering, chapters 8 to 10, 12, 13 and 17.

## SLOs from our service levels

Each service level in RELIABILITY_AND_DR.md becomes an SLO. (R-OBS-007)

| Part | Meaning | Example |
|---|---|---|
| SLI | good events / valid events, from telemetry | order approvals within 10 s of payment confirmation / all confirmed payments |
| Objective | the target over a rolling window | 95% over 30 days (RELIABILITY_AND_DR.md: p95 < 10 s; calibrated before Stage A) |
| Error budget | how much may fail | 5% of approvals may take longer than 10 s in the window |

When the budget is spent, risky releases pause until it recovers. The budget, not a mood, decides how fast to ship. Exclude what isn't ours from "valid", such as customers abandoning checkout, as RELIABILITY_AND_DR.md does.

## What pages

(R-OBS-008)
- **Symptoms customers feel:** SLO burn rate over a short window and a long window together (for example 1 hour and 6 hours), so a blip doesn't page but a real fire does.
- **Invariants that must never break:** stock below zero, ledger imbalance, `UNKNOWN` payments older than 30 minutes, dead letters above 0, outbox age above 5 minutes. These page at once; no budget applies.
- **Not causes.** CPU, one instance restarting, one slow query: these go on dashboards or become tickets. A cause pages only if it reliably predicts a symptom.

## Every alert is actionable

Each alert states: (R-OBS-009)
1. its severity, from the incident policy (`SEV-1` to `SEV-4`);
2. the runbook it links to in `docs/ops/runbooks/`;
3. the first thing to check ("open the payments dashboard and look at the UNKNOWN age by provider").

An alert nobody acted on twice is fixed or deleted. Review the alert list at every stage gate.

## Debug from telemetry, learn from incidents

- Start from the data: slice the completion events by field (provider, release, route, outcome) until the odd group appears. Don't start by guessing a cause and hunting for proof.
- The postmortem records the queries that found the cause. Each question the telemetry could not answer becomes an action item that adds the missing instrumentation (`instrumentation`). (R-OBS-010)
- Write postmortems about the system and its signals, not about who made a mistake, and follow the template in `docs/ops/incidents/`.

## Sampling, when volume forces it

Sample routine successes. Keep every error, every slow request and every money-path event (payments, refunds, ledger). Record the sample rate on each kept event so counts and SLIs stay correct. Don't sample before the volume makes it necessary. (R-OBS-011)

## By stage

Your stage is the task's `stage`, never later than `CURRENT_STAGE` in docs/STAGES.md. Apply every row up to it. A later row only tells you what to keep compatible; build nothing from it.

| Stage | What applies |
|---|---|
| [0] | No paging yet. Design the SLIs, so that each Stage 0 flow emits the good and valid events its future SLO needs (approval latency, webhook delay, refund success). The incident policy and postmortem template exist. |
| [A] | Production begins. SLOs for each RELIABILITY_AND_DR.md service level, with calibrated objectives. Burn-rate and invariant pages to the owner, escalating to a second person after 15 minutes. Every alert has a severity, runbook and first check. Error-budget burn appears on the platform dashboard. Postmortems for every SEV-1 and SEV-2. |
| [B] | Mobile app SLOs (crash-free sessions, API success from the app). HA failover and second-provider routing get their own invariant alerts. Recovery targets tighten (RPO 1 minute). |
| [C] | Sampling may begin for high-volume events (analytics, feeds, search) under R-OBS-011. Recommendation and analytics pipelines get freshness SLOs. |
| [D] | Each extracted service has its own SLOs and burn alerts. A page names the service, not the whole platform. |
| [E] | The second site has replication-lag and switchover SLOs (CFG-006). |

## Project binding

- Service levels, recovery targets and degradation: [RELIABILITY_AND_DR.md](../../../docs/architecture/RELIABILITY_AND_DR.md). Alert list, dashboards and paging rules: [OBSERVABILITY.md](../../../docs/architecture/OBSERVABILITY.md).
- Severity levels, communications and the postmortem archive: [incidents/README.md](../../../docs/ops/incidents/README.md) and the postmortem template. Runbooks: `docs/ops/runbooks/`. Service owners: `docs/ops/service-ownership.md`.
- The events these SLOs count: `instrumentation`. Operability per feature: `production-readiness`.
