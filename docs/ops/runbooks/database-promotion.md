# Promote the replica to primary (planned or emergency)

- **Owner:** Database owner (Platform / Infra lead)
- **Environment:** PostgreSQL primary/replica (staging and production)
- **Version:** 0.1.0
- **Last validated:** Never (Stage 0 baseline)
- **Validation state:** Unvalidated — illustrative
- **Exercise report:** None yet (file under [drill-reports/README.md](drill-reports/README.md))

**Trigger:** Primary lost or unrecoverable; planned maintenance; drill

**Roles:** Database owner and a second person; owner decides split-brain questions

**Drill frequency:** Quarterly drill; first drill before the Stage A gate

## Preconditions
- Replica lag known and acceptable for the RPO (docs/architecture/RELIABILITY_AND_DR.md).
- The old primary is confirmed down or fenced (network and process) before promotion: split brain is worse than downtime.

## Steps
> Note: Commands and targets below are **illustrative** until the hosting target is chosen and validated by a drill.

1. Put the application in maintenance mode (flag) so writes stop; confirm outbox and queues are idle or paused.
2. Fence the old primary: stop the service and block its address at the firewall.
3. On the replica, check replay position against the last known primary WAL position; note any gap (this is the data loss window).
4. Promote the replica (illustrative: `pg_ctl promote` or the provider's promote action); confirm it accepts writes.
5. Repoint the stable hostname or pooler to the new primary; restart poolers; confirm application connections. Repoint the direct address that migrations use too (ADR-0057), before the next deploy.
6. Run the reconciliation jobs: stock levels vs movements, payments vs provider events, outbox drain, fiscal queue.
7. Exit maintenance mode; watch error rates for 30 minutes.
8. Rebuild a new replica from the new primary; re-enable WAL archiving to the same archive with a new timeline.

## Verification
- Writes succeed; replication to the new replica is streaming; backup freshness alert is green after the first new base backup.
- Duplicate events are harmless (inbox dedupe); verify no double payment or double stock allocation in the reconciliation reports.

## Rollback
- If promotion fails, restore from backup to another host (PITR runbook). Do not bring the old primary back as primary without a rewind or rebuild.

## Record
Write the date (UTC), who, timings, what was different from this text, and the fixes. File the report under [`drill-reports/README.md`](drill-reports/README.md) without embedding logs inline in this runbook.
