# Test quality rules

Gate G-058 (`node tools/check-test-quality.mjs`) checks test files mechanically, so agents cannot satisfy coverage with tests that prove nothing. The rules come from the unit-testing book listed in [rule-register.md](../process/rule-register.md), which names the source chapter and the enforcement of every rule. The agent skills `unit-test-design`, `test-doubles-boundaries`, `testable-design`, `test-audit-refactor` and `integration-testing` under `.claude/skills/` teach them.

## What the gate checks

The gate reads every `*.test.ts` and `.test.tsx` file under `apps/` and `packages/` with the TypeScript compiler API and reports `path:line: rule: message`.

| Check | Fails when | Suppressible |
|---|---|---|
| TQ-001 | a focused test or suite (`it.only`, `describe.only`) is left in | no |
| TQ-002 | a skipped or todo test or suite (`it.skip`, `describe.skip`) has no task id on the line or the line above; a conditional `describe.skipIf` is not flagged | no |
| TQ-003 | a test has no assertion (a helper named `expect*`, `assert*` or `verify*` counts) | no |
| TQ-004 | a snapshot assertion is used | no |
| TQ-005 | a test asserts a call on a test double, through a call matcher or by reading `mock.calls` or `mock.lastCall` (also through a variable or helper) | with a written reason |
| TQ-006 | a test casts to `any` or an array of `any` | no |
| TQ-007 | a test reads the real clock or random value without faking time in the file | with a written reason |
| TQ-008 | the expected value is the same expression as the actual value | no |
| TQ-009 | a test mocks one of our own modules (`./` or `@/` path) | with a written reason |
| TQ-010 | a test body contains `if`, `switch` or a loop | with a written reason |
| TQ-011 | every assertion in a test is weak (defined, truthy, not null) | no |
| TQ-012 | a `tq-allow` comment names an unknown or hard rule, or gives less than ten characters of reason | no |
| TQ-013 | a test acts again after it has asserted: `fireEvent`, `userEvent` or `user` calls, `rerender`, `act`, or a helper in the file that makes one of them | with a written reason |

Suppress a judgment rule with `// tq-allow TQ-005 <reason>` on the violating line or the line above it. The suppression is counted and visible to the reviewer.

## The ratchet

New test files must have zero violations. Existing files may not exceed the counts recorded in `tools/test-quality-baseline.json`, and the baseline must be lowered the moment a count drops (the gate fails when it is stale), so a fixed violation cannot be traded for a new one. `node tools/check-test-quality.mjs --write-baseline` refuses to record an increase. Never edit the baseline by hand, and never raise it to get a change through; the file is a protected path for review.

## Commands

| Command | Purpose |
|---|---|
| `node tools/check-test-quality.mjs` | Run the gate over the repository |
| `node tools/check-test-quality.mjs --json` | Machine-readable findings for an audit |
| `node --test tests/test-quality/check-test-quality.test.mjs` | Run the gate's own tests, one failing and one passing fixture per check |
| `python3 -I tools/check_rules.py` | Verify the rule register and the agent skills (G-059) |

## What a tool cannot decide

The register also holds rules that need judgment, such as one behaviour per test, test names in shop words, or not changing production code for a test. For these the independent review agent answers the checklist question beside each rule in [rule-register.md](../process/rule-register.md) and records the answers in the review. Mutation testing (G-035) and the coverage floors (G-034) complement this gate; coverage is a floor, never a target.

## Limits

The checker reads structure, not intent. TQ-005 does not see calls that a hand-written fake records in its own array, or assertions made inside a helper outside the test body. TQ-013 sees only the interactions listed above, so a second direct call to a service or domain function is left to review (R-TEST-014), and a check of the starting state before the one act counts as a finding. A test can pass every check and still be poor, which is what the independent review and mutation testing are for. Do not treat a green gate as proof of a good test.
