# Test infrastructure specification

Status: mixed specification and current-state record. Some tooling described below already exists; planned items name their owning task. Treat each command's availability and passing state as repository evidence, not as an assumption from this document. Directory names under `tests/fixtures/` remain proposals that the named task fixes; behaviour and failure conditions are not. The test-support package is `@repo/test-support` in `packages/test-support` (section 2, recorded in docs/architecture/TECH_STACK.md). Until that task is done, no agent may report the command as passing. Test categories and CI gates are in [TESTING_GUIDE.md](TESTING_GUIDE.md); completion rules are in [DEFINITION_OF_DONE.md](DEFINITION_OF_DONE.md). Tests are written before implementation and every test title starts with its requirement id (`REV-001: ...`) so the trace check can find it.

## Contents
- [1. Command contracts](#1-command-contracts)
- [2. Shared harness](#2-shared-harness)
- [3. Fixture catalogue](#3-fixture-catalogue)
- [4. Traceability directions that `check:trace` verifies](#4-traceability-directions-that-checktrace-verifies)
- [5. CI job graph](#5-ci-job-graph)
- [6. Test plans per later-stage requirement](#6-test-plans-per-later-stage-requirement)
- [7. Documentation gate reproduction, merge-level CI enforcement, and network exceptions](#7-documentation-gate-reproduction-merge-level-ci-enforcement-and-network-exceptions)

## 1. Command contracts
Each command is run from the repository root, writes nothing outside its stated outputs, prints a one-line summary last, and exits 0 only on success. A command that cannot run (missing tool, missing service) exits non-zero with a message; it never skips silently.

| Command | Purpose | Reads | Writes | Fails when | Built by |
|---|---|---|---|---|---|
| `pnpm test:arch` | Module and layer rules | source under `apps/*` and `packages/*`, `docs/modules/*/AGENTS.md` (allowed facades) | none | domain code imports a framework, database or another module's internals; an upward import; a frontend imports server code; a module not listed in docs/architecture/ARCHITECTURE.md exists | T0-011 |
| `pnpm test:int` | Integration tests against real PostgreSQL | the `*.int.test.ts` files of `packages/` and `apps/`; the setup SQL in `tools/test/int-global-setup.mjs` | none | a test fails; Docker is not running (the message says so); a filter (`pnpm test:int -- <name>`) matches no file; a Vitest option or the location of one test (`<file>:<line>`) is given, because some exit 0 without running a test and a location runs a part of a file | T0-148 |
| `pnpm test:e2e` | Browser tests with axe | `tests/e2e/`, `playwright.config.ts` | `test-results/` (ignored by git) | a test fails, in CI also on its one retry; the browser is not installed (`pnpm exec playwright install --only-shell chromium`) | T0-148 (fixture pages), T0-098 (journeys) |
| `pnpm test:contract` | API and adapter contracts | the `*.contract.test.ts` files of `packages/` and `apps/`, which `pnpm test` runs too; the committed OpenAPI document, `docs/api/contracts/*.md` and `docs/api/API_SURFACE.md`; recorded provider responses, once an adapter has them | none | a registered operation has no entry in `docs/api/contracts/` or no row in docs/api/API_SURFACE.md (only registered operations are compared, so a documented route that is not built yet is no failure); a field name, type, required flag, enum, success status or error code differs from the contract; a type notation is unknown; the keys in the Rules cell of an object row differ from those of the schema; a free-form field has no reason, or a reason names a field that is not free-form; the schema holds a form or keyword that the comparison does not know, at any depth (`apps/server/test/contract/field-tables.ts` has the list); an operation that is held back because its contract and schema disagree no longer disagrees and is still in the list of held-back operations in `apps/server/test/contract/field-tables.contract.test.ts`; the contract entry or a part of the operation holds text that the comparison does not know, such as a second table of one section, a code without backticks or an HTML comment (FD-021), while such text in the entry of a route that is not registered is no failure, unless it is a comment or fence without an end, which hides the registered entries below it; a filter (`pnpm test:contract -- <name>`) matches no file; a Vitest option or the location of one test is given. The task that builds a provider adapter adds the check that its recorded responses match the provider schema. That the client types match the document and compile is checked by G-019 and `pnpm typecheck` | T0-173 |
| `pnpm db:migrate` | Apply migrations (dbmate) | SQL migration files in `packages/db` | the target database and the migration ledger | an applied migration file was edited (checksum differs from docs/architecture/migration-ledger.md); a migration has no up marker | T0-023 |
| `pnpm db:lint` | Migration safety (Squawk and `tools/lint-migrations`) | new or changed migrations | none | an unsafe operation without an inline ignore carrying a reason; a contract migration without its expand step recorded | T0-023 |
| `pnpm db:codegen` | Typed query layer (kysely-codegen) | a migrated database | generated types in `packages/db` | generated output differs from the committed output after a clean migrate (the CI job fails on a diff) | T0-023 |
| `pnpm generate:openapi` | OpenAPI 3.1 from Zod | Zod schemas in `packages/contracts` (T0-022), read through the routes registered in the booted `apps/server` app (ADR-0055) | the committed OpenAPI 3.1 document in `packages/contracts` and the client types in `packages/api-client` | a component has no name; a change that breaks a client, or that `tools/openapi/compare.mjs` does not know, against the document at the merge base with `origin/main` (docs/api/API_GUIDELINES.md); git cannot read the merge base or its document. Spectral is a command of its own (G-020) | T0-171 |
| `pnpm generate:errors` | Error constants and enums | `docs/api/error-catalogue.yaml` | generated constants and enums in `packages/errors` | a missing or badly formed code; a duplicate code; a changed meaning (status or kind differs from the catalogue at the merge base); a removed or renamed code; a `kind: pending` code emitted as a problem type, or a status that does not fit the kind; an unknown kind; a `retryable` that is not true or false | T0-021 |
| `pnpm check:stages` | Stage-tag lint | module specs, task files, `docs/architecture/DATA_SCHEMA.md`, feature flags, screens | none | a requirement, task, table, flag or screen has no stage tag or an invalid one; a stage C to E table is created by a migration while the current stage is earlier | T0-004 |
| `pnpm check:trace` | Traceability | `docs/modules/*/SPEC.md`, `docs/product/tasks/`, `docs/api/contracts/*.md`, `docs/api/API_SURFACE.md`, tests | `docs/product/TRACEABILITY.md` | an orphan for the current stage or earlier in any direction listed in section 4 | T0-003 |

Until T0-003 and T0-004 exist, `python3 -I tools/trace_seed.py`, `python3 -I tools/check_docs.py` and `python3 -I tools/check_events.py` and `python3 -I tools/check_naming.py` stand in for the documentation half of these checks; `python3 -I tools/check_gates.py` keeps this document's commands in step with the gate catalogue.

## 2. Shared harness
The harness is the test-support package `@repo/test-support` in `packages/test-support` (T0-027); each later task extends it. Each piece has its own entry point, so a unit test loads only what it uses: today `.` (property run settings), `./setup` (the Vitest setup file that applies them: fast-check's default number of runs on pull requests, ten times as many with `FC_PROFILE=nightly`, and the seed from `FC_SEED`, printed so a run can be replayed), `./server-preset` (Vitest settings with `unplugin-swc`, which T0-167 removes: the server has no decorators, ADR-0056) and `./postgres` (`const database = await testDatabase()` at the top of an `*.int.test.ts` file gives it a PostgreSQL database of its own, T0-148). One root `vitest.config.mjs` makes every package and app a Vitest project; a package with `*.int.test.ts` files excludes them in its own `vitest.config`, because only `pnpm test:int` runs them (`tools/test/vitest.int.config.mjs`, which loads `./setup` too). Coverage is set only in the root `vitest.config.mjs`, with the floors of `tools/test/coverage-thresholds.mjs` (ADR-0032 Decision 7).

| Piece | Rule |
|---|---|
| PostgreSQL | Testcontainers starts one PostgreSQL per test run at the version pinned in `.squawk.toml`; until T0-023 creates that file, the pin is `POSTGRES_IMAGE` in `packages/test-support/src/postgres/server.ts`, by digest, and the template holds the harness's own setup SQL. Migrations run once into a template database; each test file clones the template. Tests never share a database across files and never use mocks for SQL. |
| Redis | One Redis per run; keys are prefixed per test file; flushed after the file. Job queues are named per file. |
| Clock | All domain code takes a `Clock`. Tests use a fake clock set in Africa/Addis_Ababa with UTC storage; no test reads the wall clock. Local-time boundaries (order cutoff, quiet hours, scheduled publish) have fixtures at 00:00, 15:00 and DST-free midnight edges. |
| Ids | A deterministic UUIDv7 generator seeded per test; production code receives it by injection (ADR-0012). |
| Outbox and workers | A helper drains the outbox and runs queued jobs to completion inside a test, so an assertion never races a worker. |
| Auth | Helpers create a customer session, a LIMITED session, a staff session with an explicit permission set, a warehouse device session and a provider-signed webhook. A test names the permissions it holds; there is no "admin" shortcut. |
| Provider fakes | SMS gateway, payment provider, fiscal provider and delivery partner each have a fake that can succeed, fail, time out, duplicate and reorder deliveries. Recorded sandbox responses live in `tests/fixtures/providers/<provider>/` and carry the date they were recorded. |
| Data builders | One builder per aggregate (customer, product with variants and offers, order, return, creator and look) producing synthetic data only. Phone numbers come from a reserved test range and never match a real subscriber format used in production data. |
| Money | All amounts are integer santim; helpers refuse floats. Known-answer vectors are in `tests/money/` and are never regenerated from code. |
| Personal data | Tests assert that logs, error details and URLs contain none of the planted phone, name or address strings (the scrubber test in T0-024 is the model). |
| Browser journeys | Every journey through a real app is a `*.spec.ts` file in `tests/e2e/journeys/` (T0-098); tests of fixture pages or a fixture app stay elsewhere in `tests/e2e/` (T0-148). The factory's `e2e` stage looks in that folder to decide whether a suite exists (FD-001). |
| Snapshots | Snapshot tests are not used for business results; a business result is asserted field by field. |

## 3. Fixture catalogue
| Path | Used by | Contents |
|---|---|---|
| `tests/fixtures/arch/violations/` | `test:arch` | One minimal file per forbidden pattern (domain imports Fastify, cross-module deep import, upward import, frontend imports server). Each must fail; the matching `ok/` folder must pass. |
| `tests/fixtures/stages/` | `check:stages` | A requirement row with no tag, an invalid tag, a task with a tag later than its requirement, a table created before its stage. |
| `tests/fixtures/trace/` | `check:trace` | A requirement with no task, a task naming an unknown requirement, a route with no requirement, a test with an unknown requirement id, an orphan in each direction. |
| `tests/fixtures/migrations/` | `db:lint` | Unsafe examples (non-concurrent index, column add with default on a large table without the expand step, destructive drop without an ignore reason) and safe counterparts. |
| `tests/fixtures/openapi/` | `generate:openapi` | Pairs of documents, `base.json` at the merge base and `head.json` on the branch: compatible change, removed field, renamed field, new enum value consumers must tolerate, changed type. The folder name starts with `accepts` or `rejects`. |
| `tests/fixtures/openapi-naming/` | Spectral (G-020) | A document with one snake_case property. |
| `tests/fixtures/errors/` | `generate:errors` | Pairs of catalogues, `base.yaml` on main and `head.yaml` on the branch: duplicate code, status change, kind change, removed code, pending code used as a problem, compatible changes. |
| `tests/fixtures/providers/` | contract and replay tests | Recorded sandbox responses and webhook payloads, including duplicate, late and out-of-order deliveries. |
| `tests/fixtures/csv/` | catalogue import (CAT-008), look import (CRT-015) | Valid file, file with one bad row, empty file, wrong encoding, oversized file. |
| `tests/search-judged/` | search (SRC-009, SRC-010) | The judged query set with expected top results; its score may not regress. |
| `tests/conformance/` | oracle tests | Behaviour cases labelled `universal`, `reference-quirk` or `ethiopia-override` (TESTING_GUIDE.md). |

## 4. Traceability directions that `check:trace` verifies
1. Every requirement of the current stage or earlier has at least one task in `docs/product/tasks/`.
2. Every requirement of the current stage or earlier has at least one test whose title starts with its id.
3. Every test title that starts with a requirement id names a defined id.
4. Every operation in `docs/api/API_SURFACE.md` has a requirement id (infrastructure routes say "none (infrastructure contract)" in their contract file) and every route in `docs/api/contracts/` appears in the surface.
5. Every table named in `docs/architecture/DATA_SCHEMA.md` belongs to a module whose AGENTS.md lists it.
6. Every event in `docs/architecture/EVENTS.md` has a producer module that lists it under "Publishes".
7. Every screen in `docs/ux/` cites requirement ids that exist.

## 5. CI job graph
Jobs run in this order; a failure stops later jobs for the pull request.
1. `typecheck`, `lint`, `format:check`
2. `test:arch`, `check:stages`, `check:trace`, `generate:errors` (diff must be empty), `python3 -I tools/check_docs.py`
3. `db:migrate` on an empty database, `db:lint`, `db:codegen` (diff must be empty)
4. `generate:openapi` (diff must be empty), Spectral, `test:contract`
5. unit and property tests, then integration tests against Testcontainers
6. replay and failure-injection tests for changed money, stock, payment or webhook code
7. secret scan, dependency and licence scan, bundle and page-weight budgets (`pnpm check:budgets`, built in `T0-059`; real optimised images are measured, `T0-058`)

Every automated check, with its tool, trigger, blocking status and owner task, is listed in [QUALITY_GATES.md](QUALITY_GATES.md) (generated from `gates/`); the job `gates` in that table is the one required status check. Test tools and coverage floors are decided in ADR-0032.

Load, end-to-end, accessibility, security and restore-drill runs follow TESTING_GUIDE.md and run on schedule or before a stage gate, not on every pull request. A pull request runs only the browser harness's own fixture pages (`pnpm test:e2e`, G-081).

## 6. Test plans per later-stage requirement
Stage C to E requirements are tested from the "Stage C to E test plan" table in each module's TESTS.md. These need infrastructure beyond Stage 0 and are built with the task that introduces them:

| Need | Used by | Built by |
|---|---|---|
| Consent fixtures (granted, withdrawn, never asked) in the data builders | REV, SAV, SOC, FIT, RCM, IDN-011 to IDN-013, CNT-010, SRC-011 | TC-006 |
| Recommendation conformance suite for `RecommendationSource` | RCM-001 to RCM-004 | TC-005 |
| Dual-run harness comparing two `SearchIndex` implementations on the judged set | SRC-010 | TC-007 |
| CDC replay and daily count reconciliation between PostgreSQL and the columnar store | ANL-008 | TC-008 |
| Forecast backtest fixtures (history with stock-out days) | PUR-012 to PUR-014 | TE-001 |
| Corrupted-archive fixture | ANL-009 | TE-002 |
| Two-location stock fixtures and offline scan replay | INV-012, INV-013, WHS-011, WHS-012 | TE-003 |
| Replication-lag and dual-write failure injection | CFG-006 to CFG-008 | TE-006 |

## 7. Documentation gate reproduction, merge-level CI enforcement, and network exceptions
The `docs-gate` job in `.github/workflows/ci.yml` runs on `pull_request` and `merge_group`, and not again on `main`, which takes only commits the queue passed (factory/decisions/FD-015.md). It executes all documentation, stage, trace, link, catalogue, metadata, and generated-freshness checks in a frozen Python virtual environment created from `tools/requirements.txt` (every package pinned with `==`). The ruleset on `main` requires one status check, `gates`, which needs `docs-gate` and every other job of the workflow (`.github/rulesets/main.json`).

### Local reproduction (Windows vs Linux/CI)
1. **Create the frozen virtual environment** (once per machine or when `tools/requirements.txt` changes):
   - **Windows (PowerShell):** `python -m venv .tmp-docs-venv` then `.tmp-docs-venv/Scripts/python.exe -m pip install -r tools/requirements.txt`
   - **Linux / macOS / CI:** `python3 -m venv .tmp-docs-venv` then `.tmp-docs-venv/bin/python -m pip install -r tools/requirements.txt`
2. **Run the complete documentation gate in isolated mode (`-I`):**
   - **Windows:** use `.tmp-docs-venv/Scripts/python.exe -I <script>` (on Windows, `python3 -I` excludes user-site packages).
   - **Linux / macOS / CI:** use `.tmp-docs-venv/bin/python -I <script>` (or `python3 -I <script>` when `tools/requirements.txt` is installed in that interpreter).
   - Scripts executed in order:
     the documentation checks listed in `.github/workflows/ci.yml` (job `docs`), then `tools/build_views.py`, which builds the generated views (`TRACEABILITY.md` among them); they are never committed, so there is nothing to compare (factory/decisions/FD-010.md).

### CI-only network exceptions
All documentation gate validators (`check_docs.py` through `trace_seed.py`) run **offline** against repository files and make zero network calls. Outbound network access in `.github/workflows/ci.yml` is restricted to **CI-only network exceptions** for toolchain/dependency installation and advisory audit steps (`actions/checkout`, `actions/setup-python`, `pip install -r tools/requirements.txt`, `pnpm/action-setup`, `actions/setup-node`, `pnpm install --frozen-lockfile`, `pnpm exec playwright install`, the container images of `pnpm test:int` and of `services`, and `pnpm audit --prod --json`). Once `.tmp-docs-venv` is populated, local reproduction requires no network access.
