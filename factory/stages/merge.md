# Stage: merge

Deterministic: the runtime's own code runs this stage (T0-095), not an agent. The agent guard refuses every agent merges, approvals and GitHub login changes, and that stays.

1. The pull request's head must be the SHA in `review.md`'s APPROVE line, and every required check on that SHA must have passed. Otherwise the outcome is `fail`.
2. If any changed file is covered by `.github/CODEOWNERS`, open the `founder_merge` gate and wait. One exception: when `docs/product/tasks.yaml` changes only the task's own `status`, that file, `docs/product/TASKS.md` and `docs/process/current-status.md` do not count, because G-064 proves the two are generated from it.
3. Otherwise approve on the founder's account with a note naming the run record, the reviewed SHA and the verdict, and saying that no human read the diff. Then squash-merge with `--match-head-commit <full SHA>`.

Write `merge.md` in the run record directory with the merge commit SHA, or the reason the merge waits.
