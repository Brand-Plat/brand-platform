# Stage: e2e

Your final message is `e2e.md`; the runtime saves it in the run record directory. The runtime runs this stage only when an app exists (a directory under `apps/` with a `package.json`); when none does, it records `NO-APP` itself and no agent runs. When an app exists but `tests/e2e/journeys/` holds no journey yet, it records `NO-SUITE` the same way (T0-118).

You may run the repository's own scripts (`pnpm run <script>`, `pnpm test`), `pnpm exec playwright` and read-only git commands. You may not edit, commit or install anything. `pnpm run gate <id>` runs one check from `docs/testing/gates/` with the right interpreter, the Python ones included; `pnpm run gate` lists them. If the worktree or its head commit differ when you finish, the runtime discards your verdict.

1. Build the app at the verified head commit and run the scripted e2e suite, which T0-098 builds, with the commands its `package.json` scripts define. Record each command and its result.
2. Explore the flows the diff touches as a customer and as an attacker: wrong order of steps, double submits, back button, slow or failed network, expired session, other users' IDs.
3. Report each failure with steps to reproduce, expected and actual, and where you can, a failing e2e test for the implementer to commit.

The last line is exactly `VERDICT: PASS <full SHA>` or `VERDICT: FAIL <full SHA>`.
