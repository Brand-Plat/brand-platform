# TLS certificate renewal failure or expiry

- **Owner:** Platform / Infra owner (on-call engineer)
- **Environment:** Edge / Caddy (staging and production)
- **Version:** 0.1.0
- **Last validated:** Never (Stage 0 baseline)
- **Validation state:** Unvalidated — illustrative
- **Exercise report:** None yet (file under [drill-reports/README.md](drill-reports/README.md))

**Trigger:** Expiry alert (30, 14, 7, 3 days), failed automatic renewal, wrong certificate

**Roles:** On-call engineer

**Drill frequency:** Alert test before each stage gate

## Preconditions
- Caddy manages ACME certificates; renewal and DNS are monitored; the domain and registrar are owned by the company account with MFA.

## Steps
> Note: Procedures and commands below are **illustrative** until the hosting target is chosen and validated by a drill.

1. Check Caddy logs for the failing challenge (DNS, port 80/443 reachability, rate limits).
2. Fix the cause; force renewal; if ACME is blocked use a prepared fallback certificate issued by a second authority and stored in OpenBao.
3. Verify with an external check from a mobile network and the app's pinned or trusted chain; verify HSTS has not locked users out with a bad certificate.
4. Add the cause to the postmortem list and extend monitoring.

## Verification
- Certificate valid and chain complete from outside; alert cleared.

## Rollback
- Revert to the last known-good Caddy configuration from version control.

## Record
Write the date (UTC), who, timings, what was different from this text, and the fixes. File the report under [`drill-reports/README.md`](drill-reports/README.md) without embedding logs inline in this runbook.
