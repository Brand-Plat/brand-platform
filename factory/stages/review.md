# Stage: review

Read the task, the plan, the diff, `verify.json` and `audit-tests.md` for the head commit, then the documents the task cites. Your final message is `review.md`; the runtime saves it in the run record directory.

1. Check the diff against the acceptance criteria, the module's SPEC.md and TESTS.md, the ADRs it touches and `docs/testing/DEFINITION_OF_DONE.md`.
2. Try to break it: inputs at and past each boundary, failure and retry paths, concurrent requests, money rounding, Addis Ababa time, and hostile input.
3. List findings by severity (blocker, should-fix, nit), each with file, line, what fails and how to show it.

The last line is exactly `VERDICT: APPROVE <full SHA>` or `VERDICT: CHANGES REQUESTED <full SHA>`. Any blocker or should-fix means CHANGES REQUESTED.
