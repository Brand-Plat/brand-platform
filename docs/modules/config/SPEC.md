# Configuration, flags and app versions — specification

## Purpose
Feature flags with stage tags, typed config values, remote config, app-version gate and kill switches.

## Source of knowledge and reference study
Original design.

## Ethiopia notes
None specific.

## Data, events, permissions
Tables: core.feature_flags, core.config_values; [E] sites, site_switchovers, drill_records.
Publishes: config.changed, site.switched. Consumes: (none).
Permissions: admin.config, resilience.switchover, resilience.view. Configuration: APP_MIN_VERSION_ANDROID, APP_MIN_VERSION_IOS, SITE_REPLICATION_LAG_ALERT_SECONDS, PUBLIC_TIER_MAX_STALE_SECONDS, RELEASE_FLAG_REMOVAL_DAYS. Errors: APP_VERSION_UNSUPPORTED, SYSTEM_MAINTENANCE, APPROVAL_REQUIRED, STATE_INVALID_TRANSITION.
Business rules: (CONFIG_CATALOGUE.md) (../../product/BUSINESS_RULES.md).
Contracts: [stage-d-and-e.md](../../api/contracts/stage-d-and-e.md). Routes tagged with module `config` in those files.

## Requirements
Requirement IDs are `CFG-NNN`. Stage tag shows when to implement. Acceptance criteria are Given/When/Then and become tests first.

| ID | Stage | Requirement | Acceptance |
|---|---|---|---|
| CFG-001 | [0] | Feature flags carry a stage tag and rollout percentage; flags for later stages cannot be enabled when the current stage is earlier. | Given a stage B flag at stage A, when enabling, then it is refused. |
| CFG-002 | [0] | Config values are typed, validated against the catalogue, audited, and publish config.changed for cache invalidation. | Given a typed config key, when an invalid value type is submitted, then VALIDATION_FAILED. |
| CFG-003 | [0] | App-version gate: requests with App-Version below the minimum receive APP_VERSION_UNSUPPORTED; unknown versions are allowed with a log. | Given a minimum App-Version of 1.2, when a request arrives with version 1.0, then HTTP 426 problem. |
| CFG-004 | [A] | Public config endpoint returns only non-secret values for the storefront and apps. | Given a secret config key, when the public config endpoint is called, then it is never returned. |
| CFG-005 | [A] | Kill switches: pause all creator looks, maintenance mode, disable a payment method. | Given active creator looks, when the pause-looks kill switch is enabled, then all looks disappear from public reads within a minute. |
| CFG-006 | [E] | Second site, active-passive: the passive site receives continuous replication; replication lag above SITE_REPLICATION_LAG_ALERT_SECONDS alerts; a planned switchover needs approval and a written reason, sets the active site read-only first and records the outcome. | Given a switchover request without a reason, then VALIDATION_FAILED; given an approved switchover, then the old site is read-only before the new site accepts writes and no write is accepted by both. |
| CFG-007 | [E] | An optional offshore public read tier may serve cached public catalogue, content and images only; it holds no personal data and no account, cart or order endpoints; content older than PUBLIC_TIER_MAX_STALE_SECONDS is not served; the tier is activated only after counsel sign-off recorded in a decision record (docs/STAGES.md, Stage E). | Given counsel sign-off is not recorded, then the tier cannot be activated; given a request for /me on the public tier, then it is not routed there; given content older than the maximum stale age, then the tier returns a refresh rather than the stale content. |
| CFG-008 | [E] | Switchover and disaster-recovery drills run at least once a year and after any change to replication; each drill records start, end, data loss measured in seconds and the checklist result in the runbook. | Given a drill, when it completes, then a record with measured recovery time and data loss exists; given a missing record, then the release checklist fails. |
| CFG-009 | [B] | Android and iOS mobile apps ship together as one functional Stage B release under `TB-015` (ADR-0034); per-platform `APP_MIN_VERSION_ANDROID` and `APP_MIN_VERSION_IOS` gates, `mobile.enabled` kill switch, and at least a two-release compatibility window are enforced. | Given `App-Platform: IOS` and `App-Version` below `APP_MIN_VERSION_IOS` while Android is above `APP_MIN_VERSION_ANDROID`, then iOS receives HTTP 426 `APP_VERSION_UNSUPPORTED` and Android proceeds; given one store review is delayed at launch, then public rollout on both platforms is held until both stores approve. |
| CFG-010 | [0] | Every feature flag declares its kind in CONFIG_CATALOGUE.md and core.feature_flags: `STAGE`, `KILL_SWITCH` or `RELEASE`. A `RELEASE` flag names its owner and an existing removal task when it is added, and that task deletes the flag, its code branches, its tests of the old path and its catalogue row once the flag is fully on. | Given a `RELEASE` flag in the catalogue with no removal task, or one that is not in docs/product/tasks.yaml, when the flag check runs, then it fails; given a flag with no kind, when it is seeded, then it is refused. |
| CFG-011 | [A] | A daily job reports each `RELEASE` flag that has been fully on (enabled, 100% rollout) in production for more than RELEASE_FLAG_REMOVAL_DAYS, using the audit log of flag changes, to the flag's owner and on the platform dashboard. | Given a release flag fully on for 31 days with the default of 30, when the daily job runs, then the report names the flag, its owner and its removal task; given a kill switch fully on for a year, then it is not reported. |

## State machines
See ../../architecture/STATE_MACHINES.md for this module's machines. Transitions not listed are illegal.

## Out of scope for the current stage
Everything tagged with a later stage. Keep the interfaces compatible; do not build it.
