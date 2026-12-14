# Site power loss or hosting provider outage

- **Owner:** On-call engineer and Warehouse supervisor
- **Environment:** Warehouse (offline mode) and onshore hosting
- **Version:** 0.1.0
- **Last validated:** Never (Stage 0 baseline)
- **Validation state:** Unvalidated — illustrative
- **Exercise report:** None yet (file under [drill-reports/README.md](drill-reports/README.md))

**Trigger:** Warehouse or office power cut; hosting provider incident

**Roles:** On-call engineer; warehouse supervisor

**Drill frequency:** Annual power-loss drill at the warehouse

## Preconditions
- Warehouse devices have charged batteries and offline mode (WHS-004); the status page and customer banner are ready.

## Steps
> Note: Procedures and commands below are **illustrative** until the hosting target is chosen and validated by a drill.

1. Warehouse: continue scanning offline; keep the pending-scan count visible; do not re-scan items to 'help' the sync.
2. Hosting: check the provider status; move to maintenance mode if writes fail; keep the storefront static pages if reachable.
3. If the provider is down for longer than the RTO, start restoration to another host at the same provider or a second operator (docs/architecture/RELIABILITY_AND_DR.md) using the PITR runbook.
4. After recovery: let offline scans sync; review exceptions; reconcile stock, payments and fiscal queue.

## Verification
- All offline scans synced or in the exception queue; reconciliation jobs clean.

## Rollback
- Not applicable.

## Record
Write the date (UTC), who, timings, what was different from this text, and the fixes. File the report under [`drill-reports/README.md`](drill-reports/README.md) without embedding logs inline in this runbook.
