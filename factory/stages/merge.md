# Stage: merge

Deterministic: the runtime's own code runs this stage (T0-095), not an agent. The agent guard refuses `gh pr merge` to every agent, and that stays.

1. The pull request's head must be the SHA in `review.md`'s APPROVE line, and every required check on that SHA must have passed. Otherwise the outcome is `fail`.
2. If any changed file is covered by `.github/CODEOWNERS`, or `docs/product/tasks.yaml` changes anything but the task's own `status`, open the `founder_merge` gate and wait.
3. Otherwise approve on the founder's account with a note naming the run record, the reviewed SHA and the verdict, and saying that no human read the diff. Then squash-merge with `--match-head-commit <full SHA>`.

Write `merge.md` in the run record directory with the merge commit SHA, or the reason the merge waits.
