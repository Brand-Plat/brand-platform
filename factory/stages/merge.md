# Stage: merge

1. Confirm the pull request's head is the SHA in `review.md`'s APPROVE line, and that every required check on that SHA passed.
2. List the changed files. If any is covered by `.github/CODEOWNERS`, open the `founder_merge` gate and stop.
3. Otherwise approve on the founder's account with a note naming the run record, the reviewed SHA and the verdict, and saying that no human read the diff. Then squash-merge with `--match-head-commit <full SHA>`.

Write `merge.md` in the run record directory with the merge commit SHA, or the reason the merge waits.
