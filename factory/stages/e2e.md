# Stage: e2e

Write `e2e.md` in the run record directory.

1. If no runnable app exists under `apps/`, and the diff changes only documents, tooling or tests, write `VERDICT: NO-APP <full SHA>` and stop. If an app exists, this stage cannot be skipped.
2. Build the app at the approved commit and run the scripted e2e suite. Record the command and the result.
3. Explore the flows the diff touches as a customer and as an attacker: wrong order of steps, double submits, back button, slow or failed network, expired session, other users' IDs.
4. Report each failure with steps to reproduce, expected and actual.

The last line is exactly `VERDICT: PASS <full SHA>`, `VERDICT: FAIL <full SHA>` or `VERDICT: NO-APP <full SHA>`.
