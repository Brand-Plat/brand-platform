# Personal data breach: 72-hour notification

- **Owner:** Incident lead (Security / Operations lead)
- **Environment:** Production and incident response (onshore)
- **Version:** 0.1.0
- **Last validated:** Never (Stage 0 baseline)
- **Validation state:** Unvalidated — illustrative
- **Exercise report:** None yet (file under [drill-reports/README.md](drill-reports/README.md))

**Trigger:** Suspected or confirmed loss, exposure or unauthorised access of personal data

**Roles:** Incident lead (owner), engineer, counsel (external), communications owner

**Drill frequency:** Quarterly tabletop; the exercise is a stage gate item

## Preconditions
- Counsel contact and the regulator notification route are known (Proclamation 1321/2024; confirm details with counsel, COMPLIANCE_REGISTER C-016..C-020).

## Steps
> Note: Procedures and commands below are **illustrative** until validated by a tabletop/drill exercise.

1. Start the incident clock and record the time you became aware.
2. Contain: revoke credentials and sessions, rotate affected keys, block the vector, preserve logs and disk images.
3. Scope: what data, which customers (pseudonymous ids first), time window, whether data was encrypted and keys safe (crypto-shredding limits exposure).
4. Decide with counsel whether notification is required; prepare the regulator notice within 72 hours of awareness with what is known, and update later.
5. Notify affected customers in plain English by SMS and email where the risk is high; do not include personal data in the message.
6. Fix the root cause; write the post-incident report; update the threat model and tests.

## Verification
- Regulator notice sent and recorded; customer notices sent; evidence preserved; fixes merged with tests.

## Rollback
- Not applicable; the runbook records decisions, not reversals.

## Record
Write the date (UTC), who, timings, what was different from this text, and the fixes. File the report under [`drill-reports/README.md`](drill-reports/README.md) (or `docs/ops/incidents/` for real incidents) without embedding logs inline in this runbook.
