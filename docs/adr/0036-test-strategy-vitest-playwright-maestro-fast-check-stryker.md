# ADR-0036: Test strategy: Vitest, Playwright, Maestro, fast-check, StrykerJS and coverage floors

Status: Accepted
Stage: 0
Date: 2026-12-04
Owner: Repository owner
Supersedes: None
Superseded by: None
RFC/Issue: None

## Context
TESTING_GUIDE.md lists test types and tools but left the mutation tool open ("confirm in T0-012"), gave no coverage rule, and named no mobile end-to-end tool. Agents write most of the code, so a green suite must mean something: tests that pass while the code is wrong are the main risk. Evidence in this ADR is documentation read on 2026-12-04, not executed; T0-027 runs each tool on fixtures before this decision is relied on for a gate.

## Decision
1. **Runner:** Vitest for unit, property and integration tests in every package and app (the storefront already uses it). The NestJS server needs `unplugin-swc` in its Vitest config so decorator metadata is emitted (verified: NestJS documentation). Repository tools written in Python or plain Node keep their own test runners (`python3 -I tools/test_*.py`, `node --test`). One `pnpm test` runs all of it.
2. **Layout and names:** tests sit beside the code as `*.test.ts`; integration tests are `*.int.test.ts` and need the Testcontainers harness; end-to-end tests live in `tests/e2e/`. A test title starts with the requirement ID it proves (TEST_INFRASTRUCTURE.md section 4).
3. **Web end to end and accessibility:** Playwright with `@axe-core/playwright`, run on a preview or staging stack with synthetic data. Visual-regression screenshots are not used.
4. **Mobile end to end (Stage B):** Maestro flows (YAML) on emulators and a real low-end Android device. EAS Workflows has a Maestro job type, still in alpha (verified), so the build service decision in S-009 decides whether flows run there or on our own runner. Detox is not adopted.
5. **Property tests:** fast-check, required for every invariant in TESTING_GUIDE.md "Required invariants". Pull requests run the default number of runs; the nightly job runs ten times as many with a recorded seed. A failing seed becomes a permanent example test beside the property.
6. **Mutation testing:** StrykerJS with its Vitest runner, on the strict zone's domain code only (`packages/domain-et`, ledger, pricing, stored value, inventory, refunds and returns domain folders). The Vitest runner is single-threaded and stops a mutant's run at the first failing test (verified), so scope stays narrow. Pull requests run incremental mode on changed files; a weekly job runs the full zone. Starting break threshold 75 per cent mutation score, raised by hand as survivors are killed. T0-027 confirms Stryker works with the Vitest major in use; if it does not, the fallback is a hand-written mutant set for ledger and pricing and an ADR.
7. **Coverage:** `@vitest/coverage-v8`. Floors by area, kept in one file, `tools/test/coverage-thresholds.mjs`, imported by every Vitest config: strict zone 95 per cent lines and 90 branches; other domain and package code 85 and 75; apps' UI and glue code 70 and 60. These numbers are starting values, not evidence; the floors only go up. A change that lowers a floor needs a written reason in the pull request and founder review (the file is under `tools/`, which CODEOWNERS protects). Coverage is a floor against neglect; mutation score and property tests are the quality signal.
8. **Flaky tests:** a flaky test is a failing test. No quarantine folder, no skip without a task ID. Playwright may retry once in CI and reports any test that needed the retry; two reports in a week make it a task.
9. **Determinism:** `Clock` and ID generators are injected; tests never read the wall clock or `Math.random` (TEST_INFRASTRUCTURE.md section 2). Snapshots are not used for business results.
10. **Time budgets:** unit and property suite under 3 minutes and integration under 8 minutes on the CI runner for a typical pull request; if a budget is missed the suite is split and cached before tests are deleted.
11. **Load and failure injection:** k6 and scripted failure injection as in TESTING_GUIDE.md; they run on staging before a stage gate, not on every pull request.

## Consequences
- One runner and one set of fixtures for agents to learn. The mutation tool is decided, with a stated fallback.
- Coverage floors stop silent erosion; they do not prove correctness, and the documents say so.
- Mobile end-to-end cost is deferred to Stage B and tied to S-009.
- TESTING_GUIDE.md and TEST_INFRASTRUCTURE.md reference this ADR; their "confirm in T0-012" for the mutation tool is replaced by T0-027.

## Revisit trigger
Stryker cannot run the zone within the weekly window, or does not support the Vitest major: replace it. Mutation score stays above 90 per cent for six months: widen the zone. A mobile build service that bundles its own end-to-end tool is chosen in S-009: compare with Maestro.
