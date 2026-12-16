# Software factory decisions

The decisions that govern the software factory in `factory/`: how work moves from a task to a merged commit, who may merge, and where the founder's credential lives. They are about how this repository is built, not about the platform, so they are kept here rather than in `docs/adr/`, which holds platform decisions only (founder decision, 2026-12-16).

The founder owns this file (`.github/CODEOWNERS`). A change to a decision here is a pull request that edits it and records the founder's approval in `docs/testing/VERIFICATION_LOG.md`.

## FD-001: The factory runs locally on the Open Factory Spec and merges in GitHub; no agent holds the founder's credential

Status: Accepted (founder, 2026-12-16)
Stage: 0
Owner: Repository owner
Tasks: T0-094, T0-095

### Context
The factory follows the Open Factory Spec v0.2.0 (MIT, Warp, commit `b1eb020`), run locally through Claude Code, Codex and Antigravity rather than Warp's hosted product. Every agent runs on the founder's machine as the same Windows user. On Windows, `gh` reads its token from the Credential Manager whatever configuration it is given, so any program an agent starts can obtain the token of every account `gh` is logged in as. No setting hides it. The only way an agent cannot read the founder's credential is for the credential not to be on the machine, so the merge runs in GitHub (founder decision, 2026-12-16).

### Decision
1. The factory is the directory `factory/`, laid out as the spec's section 2 requires. `factory/schemas/0.2.0/` holds the spec's schemas unchanged, with its licence and source commit.
2. The repository is its own runtime. Settings the spec does not cover go under `x-local` keys, which the spec allows for extensions, and `factory/schemas/x-local.schema.json` defines them. The supported hook formats are `claude-code` (`.claude/settings.json`), `codex` (`.codex/hooks.json`) and `antigravity` (`.agents/hooks.json`); all three call the existing agent guard.
3. The blueprint is the only pipeline: `plan → implement → verify → publish → audit-tests → review → cross-review → e2e → merge → handoff`. The validator requires this order, so it cannot drift.
4. `verify`, `publish`, `merge` and `handoff` are deterministic: code runs them and records their outcome, and no agent decides it. Each is one leaf stage of the foreman; `x-local.deterministic` means the runtime's code runs it, which replaces the spec's model of running a foreman stage inside the foreman's session.
   - `verify` runs, on the head commit and before any agent sees the diff, every gate in `docs/testing/quality-gates.yaml` with `when: pr`, `status: exists` and a CI job in `tools-gate`, `docs-gate` or `workspace-gate`.
   - `publish` pushes the branch, opens or updates the pull request from the agent account and waits for every check on the head commit.

   Every failure, at any stage, returns the task to `implement`, and so does a plan revision; after `loopLimit` (3) returns the run stops and asks the founder.
5. The runtime is `pnpm factory run <task>` (`tools/factory/run.mjs`). It launches each agent stage headless in the task's worktree:
   - Claude Code with `-p`: `acceptEdits` and a command allowlist for the implementer; `dontAsk` for the others, which edit nothing. Every agent reads files and loads skills with the Skill tool. The planner also reads the web, to check a package, vendor or standard before relying on it. The judges (`audit-tests`, `review`, `cross-review`, `e2e`) also run the repository's own scripts (`pnpm test`, `pnpm run <script>`) and `git diff`, `show` and `log`, so they can prove a finding; `e2e` also drives the app with Playwright. They get no git identity, the agent guard refuses git's `--output`, and the runtime refuses a judge's verdict if the worktree or its head changed. Each Claude Code stage runs under `x-local.stageLimits` (turns and US dollars), and its cost and turns go into the run record;
   - Codex with `exec` and its `workspace-write` or `read-only` sandbox.

   The runtime, not an agent, records `NO-APP` at `e2e` when no directory under `apps/` has a `package.json`. A deterministic stage that fails the same way twice in a row stops the run before `loopLimit`, and so does a return to `implement` that makes no new commit. A failed judgement's findings go back to the implementer. The planner and the implementer also get the run's progress log (`progress.md`: one line per step); the judges do not, so they stay independent. After the plan, the review and the whole run, the scorers in `factory/scorers/` grade the result, on a provider other than the graded one where one is configured. A grade never changes an outcome: it is the factory's eval record. `pnpm factory pending` lists every run that waits for the founder or stopped, with its cost and grades.

   Antigravity is used only where it has a command-line mode. An agent's final message is its stage file. Run records and the founder's answers live in the main checkout's `.factory/runs/`, outside the worktree agents work in. A review of a sensitive module (the areas in `tools/check_pr_scope.py`) runs on a provider other than the builder's. The cross-review is a second, independent review of the same commit that always runs on a provider other than the one that ran the review, and is not given the first review; with no such provider configured, the stage cannot run. That independence is by omission only: the first review is in the run record in the main checkout, which a reviewer able to read the whole disk could find. Only the founder starts `pnpm factory run`, because a run reaches the merge stage.
6. No agent is given a GitHub credential, and no credential that can approve as the founder is left on the machine.
   - Agents start with every token, password and credential variable removed, `gh` pointed at an empty configuration, and git with no credential helper; they commit as the agent account, and the runtime pushes.
   - That alone does not hide a stored login: on Windows `gh` reads the Credential Manager whatever its configuration. So `pnpm factory run` refuses to start while an account that owns code in `.github/CODEOWNERS` is logged in to `gh` here, or git's credential helper (Git Credential Manager) holds a github.com login for one.
   - An SSH key cannot approve or merge, so the runtime does not refuse it. `pnpm factory doctor` reports a code owner's SSH key, because an agent program could push branches as that account.
7. The merge runs in GitHub. The merge stage posts the factory's verdicts for the reviewed commit as a comment from the agent account. Then it dispatches `.github/workflows/factory-merge.yml` for that pull request and SHA. Its one job runs from `main` alone, in the `factory-merge` environment that holds the founder's token as `FOUNDER_MERGE_TOKEN`. It installs nothing and checks out only three scripts, which import nothing but Node's built-ins, so no package code runs next to the token:
   - `tools/factory/merge-gate.mjs` decides with the workflow's read-only token and fails closed. It checks GitHub's own records: the head is that SHA; the pull request is open against `main` and not behind it; every check run on it finished green, and `gates` succeeded; GitHub listed every changed file; the pull request author's comment records `audit-tests` PASS, `review` and `cross-review` APPROVE, and `e2e` PASS or NO-APP for that SHA; and, with CODEOWNERS read from `main`, no changed file needs the founder. The status-only backlog exception compares lines, so it needs no YAML parser.
   - `tools/factory/land.mjs`, the only step given the founder's token, runs only when that passed. It re-checks that the environment admits `main` alone and that the head is still the SHA, then approves and squash-merges with the SHA pinned.

   What keeps a branch's workflow from the token is the environment's deployment-branch rule (Selected branches: `main`, nothing else), a GitHub setting no file can enforce. `pnpm factory run` and `doctor` refuse unless it is in place, and `land.mjs` refuses too.

   A refusal says who acts. A problem with the commit returns the task to `implement`. A branch behind `main` is updated by the runtime and checked again. A founder or configuration problem leaves the run waiting at `merge`.
8. Merge rule (founder decisions, 2026-12-15 and 2026-12-16): the merge stage lands a change only when two reviewers on different providers approved that exact commit and no changed file is covered by `.github/CODEOWNERS` on `main`. One exception: when `docs/product/tasks.yaml` changes only the task's own `status`, that file and the two files generated from it (`docs/product/TASKS.md`, `docs/process/current-status.md`, proven current by G-064) do not count. Anything else opens `founder_merge`: the founder approves by merging on GitHub, or asks for changes with a change request on the head commit. `.github/CODEOWNERS` covers only what the founder must see: the money, sign-in, privacy and permissions code and their module specs, the architecture documents that define how money, stock and identity code must behave (`CONSISTENCY_AND_SAGAS.md`, `PAYMENTS_AND_LEDGER.md`, the `DATA_SCHEMA*.md` files, `STATE_MACHINES.md` and `IDENTITY_AND_SESSIONS.md`; founder decision, 2026-12-16, T0-117), migrations, security documents, ADRs, the business and stage documents, the verification log, and every file that defines a check (CI, git hooks, the agent guard and hook configuration, the factory, tools, the tests under `tests/`, root configuration, the gate catalogue and the Definition of Done). Other module specs, the testing guides and the skills merge after the two reviews (founder decision, 2026-12-16). Gate G-069 fails if check code, root configuration, the gate catalogue, the Definition of Done or an instruction file is not covered.
9. No agent merges, approves, starts the merge or answers the founder's gates. The agent guard refuses:
   - every agent `gh pr merge`, `gh pr review --approve`, the merge API calls, and any review API call that is not literally a comment or a change request;
   - `gh workflow run`, `gh run rerun` and the workflow dispatch API, which start the merge;
   - `pnpm factory run`, which reaches the merge stage, and `pnpm factory approve|revise`, which answer `founder_plan`;
   - the known ways to print or change the GitHub login.

   The guard is a guardrail on an agent's own commands; the boundary is items 6 and 7.
10. `tools/factory/validate.mjs` checks every factory file against the schemas, the spec's semantic rules, the `x-local` keys and the pipeline above (gate G-067); G-068 deletes each rule's report in turn and requires a test assertion to fail. `tests/factory/runtime.test.mjs` runs the runtime's acceptance cases with stub harnesses (gate G-070). `ajv` and `yaml` are dev dependencies for them (founder approvals, 2026-12-15 and 2026-12-16).

### Consequences
- The pipeline, its stages, its gates and the merge rule are files that a tool checks, not prose. A worker prompt is the one place a role's instructions live.
- Skills stay in `.claude/skills`, mirrored to `.agents/skills`. `factory.yaml` points at them under `x-local`, so there is one copy.
- Setup, in this order:
  1. The founder logs their own account out of `gh` on the machine where the factory runs (`gh auth logout --hostname github.com --user <login>`), removes any github.com login of theirs from Git Credential Manager, and approves and merges on GitHub from then on.
  2. The founder creates the `factory-merge` environment with its deployment branches set to Selected branches, `main` only.
  3. Only then does the founder add the secret `FOUNDER_MERGE_TOKEN`: a fine-grained token limited to this repository, with pull-request and contents write access.

  `pnpm factory run` refuses to start until steps 1 and 2 are done. Without the secret, the merge stage reports `setup` and the run waits at `merge`.
- GitHub records each factory merge as the founder's approval; the approval names the reviewed commit and says no human read the diff.
- Residual risk: the agent account's own token is reachable by agent programs on Windows, for the same reason as above. With it an agent program could push, or post a verdict comment and dispatch the merge itself, so a change outside the code-owned paths could land with every check green but without the factory's two reviews: the verdict comment is the agent account's word that both reviewers approved, and it does not record which providers they ran on. Those paths are product code outside money, sign-in, privacy and permissions, the module specs other than theirs and pricing's and promotions', the testing guides and plain skills. Code-owned paths, which include every check, still need the founder. A code owner's SSH key, if one is loaded, lets an agent program push branches as that account, though not approve or merge. Removing these risks needs agents to run as a separate Windows user with no stored credentials; that is the revisit trigger below.
- Spec features this runtime does not run (webhooks, benchmarks, factory or worker-scoped skills) are rejected by the validator, as the spec requires of a runtime that cannot enforce them.

### Revisit trigger
A new spec version, a harness that cannot run headless, a merge the founder would not have approved, or a factory merge of unreviewed code. Any of these moves agents to a separate operating-system user.
