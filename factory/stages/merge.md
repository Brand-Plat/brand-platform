# Stage: merge

Deterministic: code runs this stage, not an agent (ADR-0047). The founder's approval credential is only in GitHub's `factory-merge` environment, which admits workflows from `main` alone. No agent, and nothing on the founder's machine, holds it.

1. If any changed file is covered by `.github/CODEOWNERS` on `main`, the `founder_merge` gate opens first. One exception: when `docs/product/tasks.yaml` changes only the task's own `status`, that file, `docs/product/TASKS.md` and `docs/process/current-status.md` do not count, because G-064 proves the two are generated from it. The founder answers on GitHub: merging the pull request approves it, and a change request on the head commit sends the task back to `implement`.
2. Otherwise the runtime posts the factory's verdict comment from the agent account, one line each for `audit-tests`, `review` and `e2e`, all for the reviewed SHA. Then it dispatches `.github/workflows/factory-merge.yml` with the pull request number and that SHA.
3. The workflow runs `tools/factory/merge-gate.mjs`, which re-checks everything from GitHub's own records:
   - the head is the reviewed SHA;
   - every check run on it is green, `gates` among them;
   - the verdict comment is the pull request author's and names that SHA;
   - no changed file needs the founder.

   Only then does it approve on the founder's account, with a note saying no human read the diff, and squash-merge with the SHA pinned.

The runtime writes `merge.json` in the run record directory, with the merge commit SHA or the reason the commit did not land. A head or check problem sends the task back to `implement`, through every check again.
