---
name: replication-and-failover
description: Use when adding a read replica, routing a query to a replica, writing reporting, export or analytics queries, building a read path for back office or Metabase, changing connection or pooler settings, or writing a failover, promotion, restore or disaster-recovery runbook, drill or plan; also when a user might not see their own change.
---

# Replication and failover

A replica is a copy that is behind by an unknown amount, usually milliseconds and sometimes minutes. A promoted replica may be missing the writes the old primary committed last. Both facts are harmless if the code expects them and costly if it does not. Source: Kleppmann chapters 5 and 9.

## Which reads may go to a replica

| Read | Where |
|---|---|
| Anything that decides a write: stock, price at checkout, payment or refund state, ledger, idempotency lookups | Primary, inside the transaction that writes |
| A page that shows the user what they just did (order placed, address saved, cart changed) | Primary, or the result the write returned (read-your-writes) |
| Back-office screens staff act on (approve a refund, adjust stock) | Primary |
| Browsing, category pages, reports, exports, Metabase, index rebuilds, reconciliation scans | Replica allowed, labelled as possibly behind |

Make the choice in one place, the repository layer, by query purpose. Never decide it per call site. (R-DATA-014)

Watch for the anomalies:
- **Stale read-your-writes:** "my order is gone" just after paying.
- **Non-monotonic reads:** a list that goes back in time on refresh because two requests hit different replicas.
- **Inconsistent prefix:** a refund shown before the payment it refunds.

If a screen can show these, read it from the primary or pin a user's reads to one source for the session.

## Failover is a data question, not only an uptime question

- With asynchronous replication, promotion loses whatever had not reached the replica. Every runbook states the loss window and how to find what was lost. Find it by comparing provider records, the outbox and the old primary's WAL where it can be recovered. Then repair it through the normal sagas, never by hand-editing rows. (R-DATA-015)
- Split brain, where two primaries accept writes, is the worst case. The promotion procedure fences the old primary before the new one takes writes.
- Reconciliation is what catches the rest: provider transactions against intents, ledger against control totals (`idempotent-effects`).
- Heavy reads compete with checkout. Reports, exports and analytics run on a replica or the columnar store, never on the primary's hot path. (R-DATA-015)

## By stage

Your stage is the task's `stage`, never later than `CURRENT_STAGE` in docs/STAGES.md. Apply every row up to it. A later row only tells you what to keep compatible; build nothing from it.

| Stage | What applies |
|---|---|
| [0] | One primary, no replica. Keep compatible: route every query through the module's repository so a replica can be added in one place later, and never assume a read of your own write can come from anywhere but the primary. The restore drill (T0-050) proves backups, not failover. |
| [A] | A streaming replica behind a pooler with a stable hostname, a manual promotion script with split-brain safeguards, lag alerts, and point-in-time restore. Route reads by the table above (R-DATA-014). The exit gate needs a manual failover drill within 30 minutes and a restore. Each needs a runbook that states the loss window and the repair (R-DATA-015). A transaction-mode pooler does not keep session settings between transactions, so set timeouts with `SET LOCAL` inside the transaction. Metabase reads a read-only replica or user. |
| [B] | Patroni with quorum commit (or provider HA) and automated failover under 60 s. Synchronous commit shrinks the loss window for money tables, so state which tables it covers. A second-site warm standby: restore within target and quarterly drills. In-flight transactions abort on failover; they must be safe to retry whole (`transactions-and-concurrency`). |
| [C] | Read replicas for reporting and index builds. Columnar analytics with change data capture takes analytics off PostgreSQL. Replica lag becomes a search freshness question (`derived-data`). |
| [D] | An extracted service gets its own database. It is no longer a replica of ours: integrate by events and reconciliation, never by reading our replica. |
| [E] | Active-passive across sites stays single-writer. Archive large tables before they slow replication and restore. |

## Project binding

- Database operation at MVP, Patroni triggers and backups: [HOSTING_AND_DEPLOYMENT.md](../../../docs/architecture/HOSTING_AND_DEPLOYMENT.md). The managed versus self-managed decision is ADR-0039.
- RPO and RTO per stage, failure modes, degradation modes and drills: [RELIABILITY_AND_DR.md](../../../docs/architecture/RELIABILITY_AND_DR.md). Read the promotion runbook in `docs/ops/runbooks/` before changing failover.
- The scaling ladder (replica at A, quorum at B, reporting replicas at C): [SCALING.md](../../../docs/architecture/SCALING.md).
- Analytics reads: ADR-0018. A replica holds the same personal data as the primary; it stays onshore with the same access controls (AGENTS.md, [PRIVACY_AND_RETENTION.md](../../../docs/security/PRIVACY_AND_RETENTION.md)).
