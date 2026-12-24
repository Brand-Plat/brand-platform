# How to prepare a release or rollback

- **Status:** Current
- **Stage:** `[0]`
- **Owner:** Repository owner
- **Effective date:** 2026-12-04
- **Last reviewed:** 2026-12-04
- **Next review:** 2027-03-04
- **Parent tasks:** `T0-012`, `T0-016`, `T0-018`, `T0-036`

This guide explains how to prepare a release candidate, verify release-mode gates (including placeholder and migration safety checks), and execute an application-first rollback if a release fails.

## Contents

- [Prerequisites](#prerequisites)
- [Steps](#steps)
- [Verification](#verification)
- [Rollback and fix guidance](#rollback-and-fix-guidance)
- [Canonical sources](#canonical-sources)

## Prerequisites

- Read [`docs/ops/runbooks/deploy-and-rollback.md`](../ops/runbooks/deploy-and-rollback.md), [`docs/process/ENGINEERING_WORKFLOW.md`](../process/ENGINEERING_WORKFLOW.md), and [`docs/testing/DEFINITION_OF_DONE.md`](../testing/DEFINITION_OF_DONE.md).
- Confirm all PRs in the release candidate passed `agent-review` where ENGINEERING_WORKFLOW.md section 4 requires it, required `CODEOWNERS` human review (for payment, ledger, stored-value, permissions, auth, privacy, migration, or fiscal changes), and CI gates.
- Confirm [`docs/PLACEHOLDERS.md`](../PLACEHOLDERS.md) tokens (`<BRAND>`, `<DOMAIN>`) are resolved before any customer-facing production release (`T0-016`).

## Steps

### Preparing a release

1. **Verify candidate gates and migrations:**
   - Ensure every migration in the release is `expand`-only or `contract`-after-soak ([`docs/architecture/MIGRATIONS.md`](../architecture/MIGRATIONS.md)). A migration that breaks the previous app version blocks the release.
   - Confirm staging ran the exact candidate digest with synthetic data and passed smoke checks.
2. **Tag and build the release:**
   - Server/web releases use `YYYY.MM.DD.N+<short-sha>` with tag `release/<id>` (`T0-018` generates `CHANGELOG.md` from squash commits).
   - Mobile releases follow [`docs/adr/0034-joint-mobile-release-versioning-and-platform-headers.md`](../adr/0034-joint-mobile-release-versioning-and-platform-headers.md) (joint Android/iOS release, `APP_MIN_VERSION_ANDROID` / `APP_MIN_VERSION_IOS`).
3. **Execute the deploy runbook sequence:**
   - Follow [`docs/ops/runbooks/deploy-and-rollback.md`](../ops/runbooks/deploy-and-rollback.md): announce release window → record database WAL restore point → apply migrations (`pnpm db:migrate` — **Stage 0 target `T0-023`**) → canary deploy one server instance and observe 10 minutes → shift traffic 10% / 50% / 100% → deploy workers last so in-flight jobs drain gracefully → record release log.

### Executing a rollback

1. **Disable the offending feature flag first** (if the regression is isolated to one flagged feature in `core.feature_flags`, `T0-036`).
2. **Redeploy the previous server and worker image** (application-first rollback). Because migrations are `expand`-only, the previous application image remains compatible with the database schema.
3. **Never roll back a database by dropping columns** that the new image wrote; fix forward with a new migration or, for data loss/corruption, follow [`docs/ops/runbooks/pitr-restore.md`](../ops/runbooks/pitr-restore.md).

## Verification

Implemented checks today before tagging a release:

```bash
node --test tests/money/money.test.mjs
python3 -I tools/check_docs.py
git diff --check
```

Stage 0 target release checks (not yet implemented in `package.json`):

- `pnpm test:arch` — **Stage 0 target (`T0-011`)**: module boundary check.
- `pnpm test:contract` — **Stage 0 target (`T0-012`, `T0-030`)**: API and adapter contract check.
- `pnpm db:lint` — **Stage 0 target (`T0-023`)**: Squawk migration safety check.
- `pnpm check:stages` and `pnpm check:trace` — **Stage 0 targets (`T0-004`, `T0-003`)**: stage-tag and traceability gates.
- Release placeholder gate — **Stage 0 target (`T0-016`)**: fails release builds if `<BRAND>` or `<DOMAIN>` remain unresolved.

## Rollback and fix guidance

- **Release fails during canary or traffic shift:** Stop traffic shift immediately, redeploy the previous image per [`docs/ops/runbooks/deploy-and-rollback.md`](../ops/runbooks/deploy-and-rollback.md), verify health endpoints, error rates, fiscal queue, and payment `UNKNOWN` counts stabilize, and file a post-incident report next to the runbook.
- **Placeholder check (`T0-016`) blocks release:** Resolve the remaining placeholder tokens in [`docs/PLACEHOLDERS.md`](../PLACEHOLDERS.md) with repository-owner sign-off before re-running the release build.

## Canonical sources

- [`docs/ops/runbooks/deploy-and-rollback.md`](../ops/runbooks/deploy-and-rollback.md)
- [`docs/ops/runbooks/pitr-restore.md`](../ops/runbooks/pitr-restore.md)
- [`docs/process/ENGINEERING_WORKFLOW.md`](../process/ENGINEERING_WORKFLOW.md)
- [`docs/testing/DEFINITION_OF_DONE.md`](../testing/DEFINITION_OF_DONE.md)
- [`docs/PLACEHOLDERS.md`](../PLACEHOLDERS.md)
