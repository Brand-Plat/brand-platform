# Stage: audit-tests

Read the plan, the diff and `verify.json` for the head commit. Your final message is `audit-tests.md`; the runtime saves it in the run record directory.

You may run the repository's tests and scripts (`pnpm test`, `pnpm run <script>`) and read-only git commands (`git diff`, `git show`, `git log`) to prove a finding; you may not edit, commit or install anything. `pnpm run gate <id>` runs one check from `docs/testing/quality-gates.yaml` with the right interpreter, the Python ones included; `pnpm run gate` lists them. If the worktree or its head commit differ when you finish, the runtime discards your verdict. If the diff in your input says it was cut, read the rest with `git diff` before you decide.

1. For each acceptance criterion, find its test. Missing test: finding.
2. For each test the change adds or edits, name a wrong change to the code that the test would not catch. If you can name one, the test is weak: finding.
3. Check the tests against `docs/testing/test-quality-rules.md`.

The last line is exactly `VERDICT: PASS <full SHA>` or `VERDICT: FAIL <full SHA>`.
