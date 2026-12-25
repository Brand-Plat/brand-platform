# Stage: merge

Deterministic: code runs this stage, not an agent (factory/DECISIONS.md). The founder's approval credential is only in GitHub's `factory-merge` environment, which must admit the branch `main` alone; `pnpm factory run` and `land.mjs` refuse when it does not. No agent, and nothing on the founder's machine, holds it.

Before it lands anything, the runtime asks GitHub whether the pull request is already merged (a spike is below). If it is, the stage passes, and `handoff.md` says when the merged commit is not the reviewed one. It waits instead when the worktree holds commits the merged pull request may not, because the clean-up after the run would delete them. If it is not merged and the task is `done` or `retired` on the newest `main`, the run waits: `founder_merge` stays closed, nothing is dispatched, and nothing goes back to `implement`. The runtime reads the task's row again before a refused or dropped merge goes back for more work, because the founder may retire the task while the merge queue works. A pull request GitHub cannot show, or a row that cannot be read, pauses the run as a machine problem.

1. If any changed file is covered by `.github/CODEOWNERS` on `main`, the `founder_merge` gate opens first. After a fallback review (possible only if a review worker runs off Claude Code, factory/DECISIONS.md item 8) the runtime first sets the pull request's `Reviewed-by` line to the provider that really reviewed and waits for the checks that edit starts. One exception: when the task's own file, `docs/product/tasks/<id>.yaml`, changes only its `status`, that file does not count (factory/decisions/FD-013.md). The founder answers on GitHub: merging the pull request approves it, and a change request on the head commit sends the task back to `implement`.
2. Otherwise the runtime posts the factory's verdict comment from the agent account, one line each for `audit-tests`, `review` and `e2e`, all for the reviewed SHA. `review` is `SHALLOW` when the runtime found that the change needs no review and launched no reviewer. Then it dispatches `.github/workflows/factory-merge.yml` with the pull request number and that SHA.
3. The workflow's one job installs nothing and checks out only the merge scripts. First `tools/factory/merge-gate.mjs` runs with a read-only token, and re-checks everything from GitHub's own records:
   - the head is the reviewed SHA, and the branch is not behind `main`;
   - every check run on it is green, and `gates` succeeded;
   - the verdict comment is the pull request author's and names that SHA;
   - a `SHALLOW` review is accepted only when fewer than five changed files are outside `docs/`;
   - no changed file needs the founder.
4. Only then does `tools/factory/land.mjs`, the one step given the token, run. It approves on the founder's account, with a note saying no human read the diff, and squash-merges with the SHA pinned.

The runtime reads the workflow's `FACTORY-MERGE-RESULT` line and writes `merge.json` in the run record directory:
- `commit`: a head, check or verdict problem sends the task back to `implement`, through every check again.
- `behind`: the runtime asks GitHub to merge `main` into the branch, and the new head goes through every check. If GitHub cannot, because the branch conflicts with `main`, the runtime starts that merge in the worktree and returns to `implement` to resolve it (factory/decisions/FD-010.md item 5).
- `founder`, `setup` or `blocked`: the run waits at `merge` for the founder.

Before it dispatches, the runtime fetches `main` and checks that the branch merges into it; a `main` that cannot be fetched pauses the run as a machine problem. That holds while `founder_merge` is open too; there, a branch git cannot compare with `main` leaves the run waiting for the founder. The runtime never takes a pull request out of the merge queue: one whose task is retired while it is queued can still merge, unless the founder removes it.

A spike is never merged (FD-001 item 11). `founder_merge` does not open, and nothing is posted or dispatched. The stage checks that the reviewed commit is the head and that the pull request is still open, then writes `merge.json` with `spike: true`. A spike pull request that was merged anyway, or closed, leaves the run waiting for the founder, and so does a worktree whose head moved once the task is `done` or `retired`; one GitHub cannot show pauses the run as a machine problem.
