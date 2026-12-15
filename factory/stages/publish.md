# Stage: publish

Deterministic: the runtime's own code runs this stage (T0-095). No agent decides its outcome.

1. Push the task branch from the agent account. Open the pull request from the template if none is open, with the plan's summary, the `verify.json` results and the `Task:` trailer, or update its body if one is open.
2. Wait for every required check on the head commit to finish.
3. Record the pull request number, the head SHA and each check's result in `publish.json` in the run record directory.

The outcome is `pass` only if the push succeeded and every required check passed on the head commit. Otherwise it is `fail`, and the failing checks' logs go to `implement`.
