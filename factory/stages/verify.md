# Stage: verify

Deterministic: the runtime's own code runs this stage (T0-095). No agent decides its outcome.

On the head commit, run the command of every gate in `docs/testing/quality-gates.yaml` whose `when` includes `pr`, whose `status` is `exists` and whose `ci_job` is `tools-gate`, `docs-gate` or `workspace-gate`. These are the gates that need no pull request to exist; the rest run in CI, and `publish` waits for them. Record each gate's ID, command, exit code and log in `verify.json` in the run record directory, with the commit SHA.

The outcome is `pass` only if every command exited 0. Otherwise it is `fail`, and the failing gates' logs go to `implement`.
