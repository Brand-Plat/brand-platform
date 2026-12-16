# Configuration, flags and app versions — tests that must pass

Written before implementation. Categories follow ../../testing/TESTING_GUIDE.md.

| Type | What |
|---|---|
| unit | Catalogue validation |
| integration | Cache invalidation on change |
| contract | Public config schema |
| security | No secrets exposed |

## Per-requirement tests
Every requirement ID in SPEC.md has at least one test named `CFG-NNN` in its title so the traceability check can find it.

| Requirement | Type | Test title |
|---|---|---|
| CFG-001 | unit | `CFG-001: later-stage feature flag cannot be enabled in earlier stage` |
| CFG-002 | unit | `CFG-002: config update rejects invalid type with VALIDATION_FAILED` |
| CFG-003 | contract | `CFG-003: request below minimum App-Version returns HTTP 426 APP_VERSION_UNSUPPORTED` |
| CFG-004 | contract | `CFG-004: public config endpoint excludes secret keys` |
| CFG-005 | integration | `CFG-005: pause-looks kill switch hides creator looks from public reads` |
| CFG-010 | unit | `CFG-010: release flag without an existing removal task fails the flag check` |
| CFG-010 | integration | `CFG-010: seeding a flag with no kind is refused` |
| CFG-011 | integration | `CFG-011: release flag fully on past RELEASE_FLAG_REMOVAL_DAYS is reported; kill switch is not` |

## Invariants (property or database level)
- A setting not in CONFIG_CATALOGUE.md must not exist
- Every change is audited

## Stage C to E test plan

Written before implementation. Every test title starts with the requirement id so `pnpm check:trace` finds it.

| Requirement | Type | Test title |
|---|---|---|
| CFG-006 | failure-injection | `CFG-006: replication lag alert fires above the threshold` |
| CFG-006 | integration | `CFG-006: switchover without approval returns APPROVAL_REQUIRED` |
| CFG-006 | failure-injection | `CFG-006: no write is accepted by both sites during switchover` |
| CFG-007 | contract | `CFG-007: public tier route list contains only public GET routes` |
| CFG-007 | integration | `CFG-007: stale content is not served` |
| CFG-007 | property | `CFG-007: no personal data class appears in the public tier export` |
| CFG-008 | integration | `CFG-008: drill record is required by the release checklist` |
| CFG-008 | unit | `CFG-008: recorded data loss is non-negative` |
| CFG-009 | integration | `CFG-009: per-platform App-Platform and App-Version enforce APP_MIN_VERSION_ANDROID and APP_MIN_VERSION_IOS independently` |
| CFG-009 | contract | `CFG-009: mobile.enabled feature flag governs both Android and iOS without Android-only enablement` |
