# Stage: verify

Deterministic: the runtime's own code runs this stage (T0-095). No agent decides its outcome.

On the head commit, run the command of every gate in `docs/testing/gates/` whose `when` includes `pr`, whose `status` is `exists` and whose `ci_job` is `tools-gate`, `docs-gate`, `workspace-gate` or `harness-gate`. These are the gates that need no pull request to exist; the rest run in CI, and `publish` waits for them. Record each gate's ID, command, exit code, time and log in `verify.json` in the run record directory, with the commit SHA.

What is not run twice (factory/DECISIONS.md, FD-018): a gate whose tests `pnpm test` runs is recorded with `ranIn`, the ID of the gate that ran them, and G-068 runs only when the change touches a file it reads, as in CI; a package it does not use is no reason (factory/DECISIONS.md, FD-023). In a later round of the same run it also needs no second run when nothing it reads changed since the commit it last passed on (factory/DECISIONS.md, FD-020).

Before the gates, the newest `main` is fetched. A branch that conflicts with it is merged first: the runtime settles a conflict in `docs/testing/VERIFICATION_LOG.md` alone, keeping `main`'s text and then the branch's entries, and starts any other for `implement` to finish. A benchmark replay skips this.

Then it runs CI's pull-request job (`pr-checks`) on what `publish` will send (T0-152): the pull request title, body and branch (G-002), every commit message on the branch (G-001), the money, sign-in and security scope (G-065) and the accepted ADRs (G-063), compared with the commit the branch left `main` at. They are recorded in `verify.json` beside the gates, so a pull request that CI would refuse is never pushed. The title comes from the plan, which the implementer cannot change, so the `plan` stage already checks it with `tools/check_commit.py` and sends a failing title back to the planner.

The outcome is `pass` only if every command exited 0. Otherwise it is `fail`, and the failing gates' logs go to `implement`.

A failure this machine caused is not the change's: the worktree is gone or its head moved, git cannot read the changed files, the uncommitted changes or the branch's commits, tracked files disappeared while the gates ran, the shell could not start a gate's command, or `pnpm test:int` failed while Docker is not running (factory/DECISIONS.md, FD-019). The run then pauses with the reason, and `pnpm factory run <task>` runs the stage again once the machine is fixed.
