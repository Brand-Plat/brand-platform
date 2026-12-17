# Architecture documentation

This index is **navigation-only** and does not define module boundaries, schemas, events, permissions, or lifecycle policy. Authority and classification rules live in [`docs/process/authority.md`](../process/authority.md).

## Architecture and design records

| Artifact | Classification | Purpose |
|---|---|---|
| [ARCHITECTURE.md](ARCHITECTURE.md) | Current — canonical | Modular monolith boundaries, 32-module inventory, and seams |
| [CONSISTENCY_AND_SAGAS.md](CONSISTENCY_AND_SAGAS.md) | Current — canonical | Cross-module consistency, outbox, and saga patterns |
| [DATA_CONVENTIONS.md](DATA_CONVENTIONS.md) | Current — canonical | Integer santim money, UTC timestamps, and UUIDv7 identifiers |
| [DATA_SCHEMA.md](DATA_SCHEMA.md) | Current — canonical | Stage 0 physical schema design |
| [DATA_SCHEMA_STAGE_A.md](DATA_SCHEMA_STAGE_A.md) | Current — canonical | Stage A physical schema design |
| [DATA_SCHEMA_STAGE_B_TO_E.md](DATA_SCHEMA_STAGE_B_TO_E.md) | Current — canonical | Stage B to E physical schema design |
| [DEPENDENCY_REGISTER.md](DEPENDENCY_REGISTER.md) | Current — canonical | Approved runtime dependency register and license/health tracking |
| [ENVIRONMENTS.md](ENVIRONMENTS.md) | Current — canonical | Environment topology, runtime pins, and promotion rules |
| [EVENTS.md](EVENTS.md) | Current — canonical | Central domain event catalogue |
| [EVENT_SCHEMAS.md](EVENT_SCHEMAS.md) | Current — canonical | Domain event payload schemas |
| [FAILURE_MATRIX.md](FAILURE_MATRIX.md) | Current — canonical | The saga failure cases to test, and where each case's test title lives |
| [HOSTING_AND_DEPLOYMENT.md](HOSTING_AND_DEPLOYMENT.md) | Current — canonical | Onshore hosting split, deployment topology, and runtime targets |
| [IDENTITY_AND_SESSIONS.md](IDENTITY_AND_SESSIONS.md) | Current — canonical | Authentication, OTP, device binding, and session mechanics |
| [MEDIA.md](MEDIA.md) | Current — canonical | Media upload, derivative processing, and storage rules |
| [MIGRATIONS.md](MIGRATIONS.md) | Current — canonical | Expand/contract migration rules, Squawk linting, and ledger policy |
| [MOBILE.md](MOBILE.md) | Current — canonical | Mobile architecture, joint Android/iOS release, and API headers |
| [NAMING_CONVENTIONS.md](NAMING_CONVENTIONS.md) | Current — canonical | Identifier, JSON, SQL, and file naming rules (ADR-0030) |
| [OBSERVABILITY.md](OBSERVABILITY.md) | Current — canonical | Structured logging, PII scrubbing, metrics, and tracing |
| [PAYMENTS_AND_LEDGER.md](PAYMENTS_AND_LEDGER.md) | Current — canonical | Prepaid payment flows, double-entry ledger, and reconciliation |
| [RELIABILITY_AND_DR.md](RELIABILITY_AND_DR.md) | Current — canonical | Availability targets, backups, failover, and disaster recovery |
| [ROLE_PERMISSION_MATRIX.md](ROLE_PERMISSION_MATRIX.md) | Current — canonical | Canonical permissions and roles |
| [SCALING.md](SCALING.md) | Current — canonical | Scaling assumptions, bottlenecks, and partitioning |
| [SEARCH.md](SEARCH.md) | Current — canonical | Search indexing, ranking, and query architecture |
| [STATE_MACHINES.md](STATE_MACHINES.md) | Current — canonical | Canonical entity state sets and transitions |
| [TECH_STACK.md](TECH_STACK.md) | Current — canonical | Runtime, framework, database, and tooling choices |
| [migration-ledger.md](migration-ledger.md) | Current — derived | Derived migration deployment ledger governed by [MIGRATIONS.md](MIGRATIONS.md) |

## SQL companions

| Artifact | Classification | Purpose |
|---|---|---|
| [sql/seed_roles_permissions.sql](sql/seed_roles_permissions.sql) | Current — canonical | Seed SQL for the permissions, roles and role-permission links |
| [sql/stage0_integrity.sql](sql/stage0_integrity.sql) | Current — canonical | Stage 0 database integrity triggers, partitions, and constraints |
| [sql/stage_a_to_e_integrity.sql](sql/stage_a_to_e_integrity.sql) | Current — canonical | Stage A to E database integrity triggers and constraints |

## Planned architecture artifacts

| Artifact | Classification | Owning task and notes |
|---|---|---|
| `packages/db/migrations` | Planned — planned placeholder | Future canonical applied-migration history (owning task: `T0-023`) |
