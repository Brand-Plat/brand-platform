# Rule register

Generated from [rule-register.yaml](rule-register.yaml) by `python3 -I tools/check_rules.py --write`. Do not edit by hand: change the YAML, regenerate, and commit both files. `python3 -I tools/check_rules.py` fails when this file is out of date.

Every rule an agent must follow, where it comes from, and what enforces it. **Gate** means a check in [QUALITY_GATES.md](../testing/QUALITY_GATES.md) fails the pull request. **Review** means no tool can decide, so the independent review agent must answer the checklist question and record the answer. A rule with no enforcement is not a rule, and a new book's rules are added here, never only in a skill.

| ID | Rule | Source | Enforced by | Stage | Skills |
|---|---|---|---|---|---|
| R-TEST-001 | No focused tests (.only) are committed. | docs/testing/TESTING_GUIDE.md | gate G-058 (TQ-001) | [0] | `unit-test-design` |
| R-TEST-002 | A skipped or todo test names a task id; a flaky test is quarantined within one day, never retried until green. | docs/testing/TESTING_GUIDE.md | gate G-058 (TQ-002) | [0] | `unit-test-design`, `test-audit-refactor` |
| R-TEST-003 | Every test asserts something; coverage that executes code without asserting is worthless. | Khorikov ch. 1 | gate G-058 (TQ-003) | [0] | `unit-test-design`, `test-audit-refactor` |
| R-TEST-004 | Do not use snapshot assertions; assert the specific behaviour. | Khorikov ch. 4 | gate G-058 (TQ-004) | [0] | `unit-test-design`, `test-audit-refactor` |
| R-TEST-005 | Assert the result a caller or user can observe, not the calls the code made to its collaborators; assert an interaction only at an unmanaged boundary, with a written reason. | Khorikov ch. 5, 6 and 9 | gate G-058 (TQ-005) | [0] | `unit-test-design`, `test-doubles-boundaries`, `test-audit-refactor` |
| R-TEST-006 | Tests use the same typed API as production code; no any-casts to reach into the system under test. | Khorikov ch. 11 | gate G-058 (TQ-006) | [0] | `unit-test-design`, `test-audit-refactor` |
| R-TEST-007 | Time and randomness are explicit inputs or are faked; a test never depends on the real clock or a real random value. | Khorikov ch. 11 | gate G-058 (TQ-007) | [0] | `test-doubles-boundaries`, `testable-design` |
| R-TEST-008 | Expected values are literals written in the test, never the same expression or constant the production code uses. | Khorikov ch. 9 | gate G-058 (TQ-008) | [0] | `unit-test-design` |
| R-TEST-009 | Fake only what sits outside the unit of behaviour (network, clock, framework, process boundary); do not mock our own modules. | Khorikov ch. 2, 5 and 9 | gate G-058 (TQ-009) | [0] | `test-doubles-boundaries`, `test-audit-refactor` |
| R-TEST-010 | A test is straight-line arrange, act, assert; no if, switch or loops in the test body. | Khorikov ch. 3 | gate G-058 (TQ-010) | [0] | `unit-test-design` |
| R-TEST-011 | A test asserts the actual value; toBeDefined and toBeTruthy alone prove almost nothing. | Khorikov ch. 4 | gate G-058 (TQ-011) | [0] | `unit-test-design`, `test-audit-refactor` |
| R-TEST-012 | A tq-allow suppression names a suppressible rule and gives a reason of at least ten characters. | docs/process/ENGINEERING_WORKFLOW.md | gate G-058 (TQ-012) | [0] | `unit-test-design` |
| R-TEST-013 | Coverage is a floor and a negative indicator, never a target; the mutation score on money and state code is the quality signal. | Khorikov ch. 1 | gate G-034 | [0] | `test-audit-refactor` |
| R-TEST-014 | Each test verifies one unit of behaviour with one act; a second act means a second test. | Khorikov ch. 2 and 3 | review: Does any test perform two separate actions, or assert two unrelated behaviours? | [0] | `unit-test-design` |
| R-TEST-015 | A test name describes the scenario and expected outcome in domain words, with no method or function name. | Khorikov ch. 3 | review: Could a non-programmer who knows the shop read each test name as a true statement about the product? | [0] | `unit-test-design` |
| R-TEST-016 | Test only observable behaviour through the public API; never export or loosen visibility, or add production code, only for a test. | Khorikov ch. 5 and 11 | review: Does the diff export, rename or add anything in production code that only a test uses? | [0] | `unit-test-design`, `testable-design` |
| R-TEST-017 | Prefer output-based tests, then state-based, and use communication-based tests last. | Khorikov ch. 6 | review: Could this behaviour be asserted on a return value or resulting state instead of on a call? | [0] | `unit-test-design`, `testable-design` |
| R-TEST-018 | Spend unit tests on domain logic and algorithms, cover controllers briefly with integration tests, and do not test trivial code; split code that is both complex and wide. | Khorikov ch. 7 | review: Is each new test aimed at logic that can be wrong, and is complex logic separated from orchestration? | [0] | `testable-design`, `unit-test-design` |
| R-TEST-019 | Build fixtures with factory functions inside each test; do not share mutable state through beforeEach or module-level variables. | Khorikov ch. 3 | review: Does any test depend on state created or changed by another test or a shared beforeEach? | [0] | `unit-test-design` |
| R-TEST-020 | Use real instances of managed dependencies (our own database) in integration tests and mock unmanaged ones (payment, SMS, fiscal, email) at the outermost adapter we own. | Khorikov ch. 8 and 9 | review: Is every mock a boundary the outside world can observe, and is the database real? | [0] | `integration-testing`, `test-doubles-boundaries` |
| R-TEST-021 | Cover edge cases with unit tests; an integration test covers one happy path and the cases a unit test cannot reach. | Khorikov ch. 8 | review: Is any edge case covered only by a slow test that a unit test could cover? | [0] | `integration-testing`, `unit-test-design` |
| R-TEST-022 | Database tests run on the production database engine, clean leftover data at the start of the test, run sequentially, and give each arrange, act and assert section its own transaction or unit of work. | Khorikov ch. 10 | gate G-032 | [0] | `integration-testing` |
| R-TEST-023 | Delete a test whose cost exceeds its value; a test must score on regression protection, resistance to refactoring, fast feedback and maintainability, and a zero in any one makes it worthless. | Khorikov ch. 1 and 4 | review: Would this test fail only when behaviour breaks, and would it survive a refactor that keeps behaviour? | [0] | `test-audit-refactor`, `unit-test-design` |
| R-TEST-024 | Every bug fix adds a test that fails without the fix. | docs/testing/TESTING_GUIDE.md | review: Does every bug fix in the diff add a test that fails when the fix is removed? | [0] | `unit-test-design`, `test-audit-refactor` |
| R-TEST-025 | A test does not drive the code again after it has asserted; the next step is its own test. | Khorikov ch. 3 | gate G-058 (TQ-013) | [0] | `unit-test-design` |

25 rules; 15 enforced by a gate and 10 by review.
