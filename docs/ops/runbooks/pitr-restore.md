# Point-in-time restore of PostgreSQL

- **Owner:** Database owner (Platform / Infra lead)
- **Environment:** PostgreSQL and encrypted WAL archive (staging and production)
- **Version:** 0.1.0
- **Last validated:** Never (Stage 0 baseline)
- **Validation state:** Unvalidated — illustrative
- **Exercise report:** None yet (file under [drill-reports/README.md](drill-reports/README.md))

**Trigger:** Data corruption, wrong migration, accidental deletion, monthly drill

**Roles:** Database owner; second person witnesses

**Drill frequency:** Monthly, on a schedule with a written report

## Preconditions
- Backups encrypted client-side; the key is available from OpenBao (unseal first if needed).
- Choose the target time (UTC) and write down why.

## Steps
> Note: Procedures and commands below are **illustrative** until the hosting target is chosen and validated by a drill.

1. Restore the latest base backup before the target into a new empty host or directory; never over the live data.
2. Configure recovery to the target time from the WAL archive; start; wait for recovery to finish and for the server to accept connections in read-only mode.
3. Verify: row counts for key tables, the ledger trial balance sums to zero per currency, no order without a payment intent, latest order timestamps are as expected.
4. If replacing production: stop the application, take a final copy of the damaged database for investigation, then switch the stable hostname to the restored instance and rebuild a replica.
5. If only extracting data (wrong deletion): dump the needed rows from the restored copy and re-insert them through the application's repair tool with an audit entry.

## Verification
- Record RPO achieved (time between target and last recovered transaction) and the elapsed time (RTO) in the drill report.
- Run the full SQL integrity tests against the restored schema (tests/sql) in read-only mode where possible.

## Rollback
- The live database is untouched until the cut-over step; abandoning the restore is deleting the restored copy.

## Record
Write the date (UTC), who, timings, what was different from this text, and the fixes. File the report under [`drill-reports/README.md`](drill-reports/README.md) without embedding logs inline in this runbook.
