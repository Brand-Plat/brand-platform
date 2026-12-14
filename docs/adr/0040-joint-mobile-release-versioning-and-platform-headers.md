# ADR-0040: Joint mobile release, versioning, and platform headers

Status: Accepted
Stage: B
Date: 2026-12-04
Owner: Repository owner
Supersedes: None
Superseded by: None
RFC/Issue: DA-007

## Context
ADR-0023 established one Expo codebase for Android and iOS, and the owner decided that Android and iOS ship together at Stage B (`TB-015`). However, `Q-006` remained open with no stage-`[B]` requirement ID, `CONFIG_CATALOGUE.md` contained an Android-only flag (`mobile.android_enabled`), and `docs/architecture/MOBILE.md` left the operational and API semantics of a joint release unspecified (store build numbers, review delays, platform headers, compatibility window, staged rollouts, OTA updates, remote config, and Apple distribution blockers).

## Decision
1. **Owning requirement (`CFG-009`, Stage `[B]`, `config` module):** Android and iOS ship together as one functional release under `TB-015`.
2. **Functional parity, not identical build numbers:** "Ship together" means both platforms ship the same functional release and API compatibility level at Stage B. Store build numbers increment independently per platform build pipeline.
3. **Joint release-train behavior:** Public release and staged rollout begin only after both Google Play and Apple App Store approve the release. If one store review is delayed, the approved build is held from public rollout until both stores are ready, rather than launching Android-first.
4. **Apple enrolment/distribution feasibility:** Apple Developer enrolment and iOS distribution constraints are a release blocker for Stage B launch, never permission to silently revert to an Android-first release.
5. **Platform and version headers:** Mobile clients send `App-Platform` (`ANDROID` or `IOS`) and `App-Version` (semantic version `MAJOR.MINOR.PATCH`) on API requests.
6. **Independent per-platform minimum versions and compatibility window:** `APP_MIN_VERSION_ANDROID` and `APP_MIN_VERSION_IOS` in `core.config_values` are evaluated independently per `App-Platform`. Requests below the platform minimum receive HTTP 426 `APP_VERSION_UNSUPPORTED`. Both platforms maintain at least a two-release backward-compatibility window (`N`, `N-1`, `N-2`) for non-breaking API evolution (ADR-0016).
7. **Staged rollout:** Both platforms use staged rollouts when releasing to production.
8. **OTA updates:** Over-the-air (OTA) updates are permitted for JavaScript-only changes once the update-server decision is made; any native code, permission, or minimum-API-version change requires a store release on both platforms.
9. **Remote config and kill switch:** `mobile.android_enabled` is retired and replaced by `mobile.enabled` (`false` at Stage 0/A, Stage `[B]`) in `core.feature_flags`. Per-platform minimum versions and feature flags govern forced updates and kill-switch behavior without Android-only enablement.

## Consequences
- `CFG-009` is added to `docs/modules/config/SPEC.md` and `docs/modules/config/TESTS.md` and linked to `TB-015`.
- `Q-006` in `docs/process/OPEN_QUESTIONS.md` is closed as `decided`.
- `mobile.android_enabled` is replaced by `mobile.enabled` in `docs/product/CONFIG_CATALOGUE.md`.

## Revisit trigger
An explicit founder decision to change the joint-release policy or Apple distribution strategy at the Stage A to B gate.
