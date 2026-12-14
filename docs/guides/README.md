# Developer guides

This directory holds developer onboarding and task-specific how-to guides for the `<BRAND>` platform. It is a navigation and procedural layer only; normative requirements, contracts, and architecture rules remain in their canonical sources listed in [`docs/process/authority.md`](../process/authority.md).

## Guides

| Guide | Navigation status — document class | Purpose |
|---|---|---|
| [selecting-module-docs.md](selecting-module-docs.md) | Current — canonical | Selecting the minimal authoritative module and cross-cutting docs for a task |
| [adding-or-changing-a-module.md](adding-or-changing-a-module.md) | Current — canonical | Updating module specs, `AGENTS.md`, `TESTS.md`, and indexes |
| [adding-an-api-operation-or-error.md](adding-an-api-operation-or-error.md) | Current — canonical | Adding REST operations, route contracts, and error-catalogue entries |
| [adding-configuration-or-a-flag.md](adding-configuration-or-a-flag.md) | Current — canonical | Registering runtime configuration keys, environment variables, and feature flags |
| [creating-a-migration.md](creating-a-migration.md) | Current — canonical | Authoring forward-only expand-migrate-contract PostgreSQL migrations |
| [adding-an-event.md](adding-an-event.md) | Current — canonical | Registering domain events, `camelCase` PII-free payloads, and outbox/inbox links |
| [running-traceability-checks.md](running-traceability-checks.md) | Current — canonical | Running documentation, contract, event, role, gate, and traceability checks |
| [updating-an-adr.md](updating-an-adr.md) | Current — canonical | Proposing, reviewing, accepting, and superseding Architecture Decision Records |
| [preparing-a-release-or-rollback.md](preparing-a-release-or-rollback.md) | Current — canonical | Preparing release candidates, checking release gates, and executing rollbacks |
