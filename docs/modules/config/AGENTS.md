# Configuration, flags and app versions — module guide for agents

Read ../../STAGES.md first. Implement only requirements tagged with the current stage or earlier.

- Owns tables: core.feature_flags, core.config_values; [E] sites, site_switchovers, drill_records
- Publishes events: config.changed, site.switched
- Consumes events: (none)
- May call (facades only): permissions
- Business rules: (CONFIG_CATALOGUE.md)
- Errors used: APP_VERSION_UNSUPPORTED, SYSTEM_MAINTENANCE, APPROVAL_REQUIRED, STATE_INVALID_TRANSITION
- Permissions: admin.config, resilience.switchover, resilience.view
- Config keys: APP_MIN_VERSION_ANDROID, APP_MIN_VERSION_IOS, SITE_REPLICATION_LAG_ALERT_SECONDS, PUBLIC_TIER_MAX_STALE_SECONDS, RELEASE_FLAG_REMOVAL_DAYS

## Invariants
- A setting not in CONFIG_CATALOGUE.md must not exist
- Every change is audited

## Layout
`apps/server/src/modules/config/{domain,infra,http}` with a public `index.ts` facade. Domain code has no framework, database or cross-module imports (see ../../../AGENTS.md).

## Before coding
Read SPEC.md and TESTS.md here, ../../architecture/STATE_MACHINES.md, ../../architecture/DATA_SCHEMA.md (config section), ../../ethiopia/README.md. Write the acceptance tests first.
