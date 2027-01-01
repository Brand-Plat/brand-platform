# Stage: publish

Deterministic: the runtime's own code runs this stage (T0-095). No agent decides its outcome.

1. Fetch main and check that the head merges into it (`git merge-tree`). If it conflicts, start the merge of `origin/main` in the worktree and return to `implement` with the conflicting files, to resolve them and commit the merge; never rebase a pushed branch (factory/decisions/FD-010.md item 5). GitHub runs no checks on a pull request that conflicts.
2. Push the task branch from the agent account, whose token only the runtime holds. It asks `gh` for the token before every command that needs it, and pushes once more when GitHub refuses the login, because `gh` replaces the token while a run works (factory/DECISIONS.md, FD-021). Open the pull request if none is open, with the plan's title and summary, the `verify.json` result, the notes of the review that approved it (factory/DECISIONS.md, FD-017), or the test audit's when the change gets no review (FD-016), the `Built-by:` and `Reviewed-by:` providers (`Reviewed-by: none` when the change gets no review), `Review-context: none` and the `Task:` trailer, or update it if one is open.
3. Wait for every required check on the head commit to finish. If GitHub reports the pull request conflicting while they wait, because main moved, do as step 1.
4. Record the pull request number, the head SHA and each check's result in `publish.json` in the run record directory.

For a spike (factory/DECISIONS.md, FD-001 item 11), the pull request is opened as a draft, and its body says it is never merged.

The outcome is `pass` only if the push succeeded and every required check passed on the head commit. Otherwise it is `fail`, and the failing checks' logs go to `implement`. A `main` that cannot be fetched, a push that cannot reach GitHub, a pull request that cannot be opened, or checks that do not finish in time pause the run instead: they say nothing about the change.
