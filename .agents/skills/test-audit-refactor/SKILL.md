---
name: test-audit-refactor
description: Use when reviewing, auditing, fixing or deleting existing tests, when a test is flaky, brittle or breaks on refactors, when asked to improve test quality or coverage, or when reviewing a pull request that touches tests.
---

# Test audit and refactor

Judge every test by four attributes, then keep, fix or delete it. A test that scores zero on any one is worth nothing. Source: Khorikov chapters 1, 4, 5, 9 and 11. The catalogue of smells is in [references/anti-patterns.md](references/anti-patterns.md); the report format is in [references/audit-report-template.md](references/audit-report-template.md).

## The four attributes

1. **Protection against regressions**: does it fail when the behaviour breaks? More real code exercised, more protection.
2. **Resistance to refactoring**: does it stay green when behaviour is unchanged? Tests that pin implementation details (call order, private helpers, internal state, snapshots) fail this. This one is close to non-negotiable, because false alarms teach everyone to ignore red.
3. **Fast feedback**: how fast does it run?
4. **Maintainability**: how easy is it to read and to run? Short tests with few dependencies score high.

You cannot maximise the first three together. Give up fast feedback before resistance to refactoring: an integration test beats a brittle unit test.

## Audit procedure

1. Run `node tools/check-test-quality.mjs --json` for the mechanical findings, and `pnpm test:coverage` for coverage. Treat coverage only as a floor: a high number does not make a suite good, and a coverage target invites assertion-free tests. (R-TEST-013)
2. Read the tests as a reviewer, not just the tool output. For each file ask: what behaviour does this protect, what refactor would break it for no reason, and which bug would it miss?
3. Apply the smell catalogue. Classify each finding: **fix** (rewrite to assert the outcome), **move** (to an integration test or to the domain function), or **delete** (negative net value). (R-TEST-023)
4. Prove the change: break the production code on purpose and confirm the test still fails; refactor the production code without changing behaviour and confirm it stays green.
5. Lower the ratchet: after fixing, run `node tools/check-test-quality.mjs --write-baseline`. It refuses to go up. Never raise the baseline or add a suppression to make a change pass.

## Fix recipes

- **Asserts a call on a stub or on our own module.** Replace with an assertion on the result. If the result is invisible, expose the outcome through the public API, not the call. (R-TEST-005, R-TEST-009)
- **Mocks our own module.** Delete the mock, run the real module, and fake only the edge beneath it.
- **Weak or no assertion.** Assert the concrete value; if you cannot say what the value should be, the behaviour is not understood yet. (R-TEST-003, R-TEST-011)
- **Snapshot.** Replace with the three assertions the reader would actually check. (R-TEST-004)
- **`any` cast to reach inside.** The test is touching a private shape; go through the public API. (R-TEST-006)
- **Focused or skipped test.** Remove `.only`; give each skip a task id or fix it now. A flaky test is a bug with a task, not a retry. (R-TEST-002)
- **Reads the real clock.** Inject or fake time; see `test-doubles-boundaries`.

When the diff fixes a bug, check that it adds a test that fails without the fix. (R-TEST-024)

## What not to do

- Do not delete a test to turn the gate green unless the audit shows it has negative value, and say so in the pull request.
- Do not chase coverage by adding tests of trivial code.
- Do not rewrite a passing, behaviour-based test for style.

## By stage

Your stage is the task's `stage`, never later than `CURRENT_STAGE` in docs/STAGES.md. Apply every row up to it. A later row only tells you what to keep compatible; build nothing from it.

| Stage | What applies |
|---|---|
| [0] | Audit the tests a change touches against the R-TEST rules. |
| [A] | The mutation score on the strict zone is the signal; coverage is a floor. Playwright may retry once in CI, and a retried test is reported as flaky. Audit the suite before each stage gate. |
| [B] | Maestro mobile flows are audited like web end-to-end tests: few, journey-level, no duplicated unit checks. |
| [C] | Judged query sets and analytics checks are data tests: audit them for synthetic data and stable expectations. |

## Project binding

- [docs/testing/TESTING_GUIDE.md](../../../docs/testing/TESTING_GUIDE.md), "Review rules", says which pull requests need an independent review; this skill supplies the test half of that checklist. Answer each review-rule checklist question in [docs/process/rule-register.md](../../../docs/process/rule-register.md) and record the answers in the review.
- The ratchet and its rules: [docs/testing/test-quality-rules.md](../../../docs/testing/test-quality-rules.md); the baseline is `tools/test-quality-baseline.json`.
- Coverage floors are in `tools/test/coverage-thresholds.mjs`, which `vitest.config.mjs` imports; mutation testing on money and state code is planned as G-035 in [docs/testing/QUALITY_GATES.md](../../../docs/testing/QUALITY_GATES.md) and is the real quality signal once it exists.
- Record the audit result in [docs/testing/VERIFICATION_LOG.md](../../../docs/testing/VERIFICATION_LOG.md) (append-only) when a stage gate depends on it.
