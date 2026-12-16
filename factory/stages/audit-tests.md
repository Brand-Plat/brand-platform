# Stage: audit-tests

Read the plan, the diff and `verify.json` for the head commit. Your final message is `audit-tests.md`; the runtime saves it in the run record directory.

1. For each acceptance criterion, find its test. Missing test: finding.
2. For each test the change adds or edits, name a wrong change to the code that the test would not catch. If you can name one, the test is weak: finding.
3. Check the tests against `docs/testing/test-quality-rules.md`.

The last line is exactly `VERDICT: PASS <full SHA>` or `VERDICT: FAIL <full SHA>`.
