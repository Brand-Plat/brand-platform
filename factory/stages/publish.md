# Stage: publish

Deterministic: the runtime's own code runs this stage (T0-095). No agent decides its outcome.

1. Push the task branch from the agent account, whose token only the runtime holds. Open the pull request if none is open, with the plan's title and summary, the `verify.json` result, the `Built-by:` and `Reviewed-by:` providers (`Reviewed-by: none` when the change is not deep and gets no review), `Review-context: none` and the `Task:` trailer, or update it if one is open.
2. Wait for every required check on the head commit to finish.
3. Record the pull request number, the head SHA and each check's result in `publish.json` in the run record directory.

For a spike (factory/DECISIONS.md, FD-001 item 11), the pull request is opened as a draft, and its body says it is never merged.

The outcome is `pass` only if the push succeeded and every required check passed on the head commit. Otherwise it is `fail`, and the failing checks' logs go to `implement`. A push that cannot reach GitHub, a pull request that cannot be opened, or checks that do not finish in time pause the run instead: they say nothing about the change.
