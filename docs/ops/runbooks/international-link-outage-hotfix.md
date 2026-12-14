# International link outage and break-glass hotfix

- **Owner:** Release owner (founder / `OWNER` break-glass role)
- **Environment:** Onshore build runner, onshore registry, and production
- **Version:** 0.1.0
- **Last validated:** 2026-12-05
- **Validation state:** Tabletop validated; live procedure unvalidated — illustrative
- **Exercise report:** none in this repository. The 2026-12-05 tabletop report from the earlier repository is archived outside it.

**Trigger:** International upstream link outage blocking offshore Git/package/image remotes during an urgent production fix

**Roles:** Release owner (`OWNER` break-glass role with MFA, VPN, and audit trail); second reviewer when reachable

**Drill frequency:** Semi-annual onshore-mirror build and deploy drill; first drill before Stage A gate

## Preconditions
- Onshore Git mirror, onshore signed container registry, onshore package mirror (Verdaccio), and cached base images are available (`docs/architecture/HOSTING_AND_DEPLOYMENT.md`).
- Break-glass `OWNER` credentials (MFA, VPN) are active and audited (`docs/architecture/ROLE_PERMISSION_MATRIX.md`).
- Only server-side/web changes are eligible; mobile native releases cannot be hotfixed offline (`docs/architecture/ENVIRONMENTS.md`).

## Steps
> Note: Commands and targets below are **illustrative** until the hosting target is chosen and validated by a drill.

1. Confirm the outage is an international link failure and not a local host or DNS issue; switch the build runner to the onshore Git mirror and onshore Verdaccio/base-image cache (illustrative).
2. Create the minimal hotfix commit from the onshore Git mirror and run local verification checks (illustrative: `pnpm typecheck`, `pnpm test`, and `pnpm db:lint` if migrations are present; migrations remain expand-only).
3. Build the container image on the onshore runner, sign it with the release signing key, and push to the onshore registry (illustrative).
4. Trigger pull-based deployment on production hosts (illustrative) following `deploy-and-rollback.md` health-check and traffic-shift gates.
5. Record the break-glass action in the release/audit log (commit SHA, signing key id, operator, UTC timestamp, and reason).
6. Once international connectivity returns, reconcile the break-glass commit into `main` within one working day (`docs/architecture/ENVIRONMENTS.md`).

## Verification
- Production health endpoints, error rate, and order rate are green; no new error codes spiking.
- Break-glass audit log entry is recorded and reconciled into `main` within one working day.

## Rollback
- Redeploy the previous signed image tag from the onshore registry (`deploy-and-rollback.md`); disable feature flags if a single feature is affected.

## Record
Write the date (UTC), who, timings, what differed from this text, and the fixes. File the drill or incident report under [`drill-reports/README.md`](drill-reports/README.md) without embedding logs inline in this runbook.
