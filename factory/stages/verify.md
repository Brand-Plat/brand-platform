# Stage: verify

Deterministic. The runtime runs this stage, not an agent.

Run, on the head commit, the command of every gate in `docs/testing/quality-gates.yaml` whose `when` includes `hook` or `pr` and whose `status` is `exists`. Record each gate's ID, command, exit code and log in `verify.json` in the run record directory, with the commit SHA.

The outcome is `pass` only if every command exited 0. Otherwise it is `fail`, and the failing gates' logs go to `implement`.
