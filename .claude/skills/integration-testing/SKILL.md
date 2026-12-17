---
name: integration-testing
description: Use when writing or reviewing a test for a webhook handler, a provider callback, a repository, a database query, a migration, a job or an HTTP route, or any test that crosses a process boundary such as the database, Redis, an HTTP API or a webhook; also when deciding whether a case belongs in a unit test or an integration test. Most relevant from the first backend task onward.
---

# Integration testing

Unit tests cover the domain; integration tests cover the controllers that wire it to the outside. The bar for an integration test is higher, because it is slower and costlier to maintain, so it must buy real protection. Source: Khorikov chapters 8, 9 and 10. This repository has no server yet, so use this as the standard the first server tasks are held to.

## What to cover where

- Put every edge case you can in unit tests of the domain. An integration test covers **one happy path** for a business scenario plus the cases only a real boundary can show: constraints, transactions, serialisation, idempotency, concurrency. (R-TEST-021)
- An integration test goes through every layer that touches the managed dependency, from the controller to the database and back, and then checks the final state. Do not test repositories on their own: they earn their coverage through the controller tests.
- Test reads less than writes; only the complex or important queries.

## What is real and what is faked

- **Managed** dependencies (our Postgres, Redis keys only we use): use the real thing. Check the resulting state, never the queries sent. (R-TEST-020)
- **Unmanaged** dependencies (payment provider, SMS, email, fiscal, message bus, anything another party sees): replace the outermost adapter we own with a spy or fake and assert on what it received, and that nothing unexpected was sent. See `test-doubles-boundaries`.
- A database that others also read is both: treat the observable part as unmanaged and the rest as managed.

## Database rules

1. Same engine as production: PostgreSQL, started with Testcontainers. Never SQLite or an in-memory substitute. (R-TEST-022)
2. The schema comes from the real migrations (`pnpm db:migrate`), never hand-built tables in the test.
3. Clean leftover data **at the start** of each test, not in teardown, so a crash cannot poison the next run. Run these tests sequentially.
4. Give arrange, act and assert their own transaction or unit of work. Reusing one hides persistence bugs, because the second read comes from memory instead of the database.
5. Build data with a small object mother (named, ready-made fixtures) and let a test override only what it cares about. Do not hide the values the assertion depends on.
6. Money is integer santim and times are UTC in fixtures, with no personal data.

## Fail fast is not a substitute

Contracts, assertions and constraints in the code and schema that fail loudly on bad state catch bugs early, and are worth adding. They complement integration tests; they do not replace the happy-path run.

## By stage

Your stage is the task's `stage`, never later than `CURRENT_STAGE` in docs/STAGES.md. Apply every row up to it. A later row only tells you what to keep compatible; build nothing from it.

| Stage | What applies |
|---|---|
| [0] | Testcontainers with real PostgreSQL and Redis; migrations, outbox, inbox and replay tests; the failure matrix in docs/architecture/FAILURE_MATRIX.md; the restore drill (T0-050). |
| [A] | Load (k6 at 3× peak) and failure injection run on staging before the stage gate, not in pull-request CI. Tests cover replica routing and a monthly point-in-time restore. |
| [B] | Automated failover, second-site restore, and the reconciliation engine against settlement fixtures. |
| [C] | Change-data-capture replay and the daily count reconciliation with the columnar store (TC-008). The OpenSearch implementation passes the `SearchIndex` contract tests. |

## Project binding

- Stage 0 harness, Testcontainers, tags and the command contracts (`pnpm test:int`, `pnpm test:contract`, `pnpm db:migrate`): [docs/testing/TEST_INFRASTRUCTURE.md](../../../docs/testing/TEST_INFRASTRUCTURE.md); gates G-027 to G-033 in [docs/testing/QUALITY_GATES.md](../../../docs/testing/QUALITY_GATES.md).
- Migration rules and expand/contract: [docs/architecture/MIGRATIONS.md](../../../docs/architecture/MIGRATIONS.md); never edit an applied migration.
- Replay and failure-injection tests for duplicate, late and out-of-order webhooks: [docs/testing/TESTING_GUIDE.md](../../../docs/testing/TESTING_GUIDE.md).
- Idempotency of every state-changing endpoint and event handler is part of the definition of done: [docs/testing/DEFINITION_OF_DONE.md](../../../docs/testing/DEFINITION_OF_DONE.md).
- Provider fakes must match recorded sandbox responses; staging and CI hold synthetic data only.
