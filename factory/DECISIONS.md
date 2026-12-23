# Software factory decisions

The decisions that govern the software factory in `factory/`: how work moves from a task to a merged commit, who may merge, and where the founder's credential lives. They are about how this repository is built, not about the platform, so they are kept here rather than in `docs/adr/`, which holds platform decisions only (founder decision, 2026-12-16).

The founder owns this file (`.github/CODEOWNERS`). A change to a decision here is a pull request that edits it and records the founder's approval in `docs/testing/VERIFICATION_LOG.md`.

## FD-001: The factory runs locally on the Open Factory Spec and merges in GitHub; no agent holds the founder's credential

Status: Accepted (founder, 2026-12-16)
Stage: 0
Owner: Repository owner
Tasks: T0-094, T0-095, T0-134, T0-150, T0-151, T0-152, T0-154, T0-162

### Context
The factory follows the Open Factory Spec v0.2.0 (MIT, Warp, commit `131a6e0`, which revised 0.2.0 in place on 2026-12-18; T0-150), run locally through Claude Code, Codex and Antigravity rather than Warp's hosted product. Every agent runs on the founder's machine as the same Windows user. On Windows, `gh` reads its token from the Credential Manager whatever configuration it is given, so any program an agent starts can obtain the token of every account `gh` is logged in as. No setting hides it. The only way an agent cannot read the founder's credential is for the credential not to be on the machine, so the merge runs in GitHub (founder decision, 2026-12-16).

### Decision
1. The factory is the directory `factory/`, laid out as the spec's section 2 requires. `factory/schemas/0.2.0/` holds the spec's schemas unchanged, with its licence and source commit.
2. The repository is its own runtime. Settings the spec does not cover go under `x-local` keys, which the spec allows for extensions, and `factory/schemas/x-local.schema.json` defines them. The supported hook formats are `claude-code` (`.claude/settings.json`), `codex` (`.codex/hooks.json`) and `antigravity` (`.agents/hooks.json`); all three call the existing agent guard.
3. The blueprint is the only pipeline: `plan → implement → verify → audit-tests → e2e → review → publish → merge → handoff` (order changed by FD-005). The validator requires this order, so it cannot drift. There is no second review (founder decision, 2026-12-18): agreement between two agents is not proof, so the tokens go to verification instead.
4. `verify`, `publish`, `merge` and `handoff` are deterministic: code runs them and records their outcome, and no agent decides it. Each is one leaf stage of the foreman; `x-local.deterministic` means the runtime's code runs it, which replaces the spec's model of running a foreman stage inside the foreman's session.
   - `verify` runs, on the head commit and before any agent sees the diff, every gate in `docs/testing/quality-gates.yaml` with `when: pr`, `status: exists` and a CI job in `tools-gate`, `docs-gate` or `workspace-gate`.
   - `verify` then runs CI's pull-request job (G-002, G-001, G-065, G-063) on the title, body and branch `publish` will send, so a pull request CI would refuse is not pushed (T0-152; run T0-070 `2e436a34` failed CI on a 90-character title after every local gate passed). The plan's title becomes the pull request title and only the planner can change it, so the `plan` stage checks it with `tools/check_commit.py` and sends a failing one back to the planner.
   - `publish` pushes the branch, opens or updates the pull request from the agent account and waits for every check on the head commit.

   Every failure, at any stage, returns the task to `implement`, and so does a plan revision (a provider outage, a machine problem, a question for the founder and a stop are not failures: they pause the run, items 5 and 8); after `loopLimit` (3) returns the run stops and asks the founder.
5. The runtime is `pnpm factory run <task>` (`tools/factory/run.mjs`). It launches each agent stage headless in the task's worktree:
   - Claude Code with `-p`: `acceptEdits` and a command allowlist for the implementer; `dontAsk` for the others, which edit nothing and get no git identity. Every agent reads files and loads skills; the planner also reads the web, to check a package, vendor or standard before relying on it. The judges (`audit-tests`, `review`, `e2e`) may run the repository's own scripts and read git history to prove a finding, and `e2e` drives the app but never downloads browsers. The planner, the judges and every grader work by `main`'s skills and review checklist, not the branch's (founder decision, 2026-12-18, T0-136). The runtime refuses the result of a read-only stage that changed the worktree, a crash included, and a grader that changes a file stops the run. `.claude/settings.json` allows no command, so each stage gets only its own tools, under `x-local.stageLimits` (turns and US dollars), and its cost and turns go into the run record. The agent guard refuses a git command that could write a file (`tests/agent-guard/guard.test.mjs`). The exact tools and the skill swap are proven by `tests/factory/runtime.test.mjs` ("a planner reads and searches the web; a judge runs tests and reads history; only implement edits", "read-only stages cannot edit", "every read-only stage runs on main's skills and puts the branch's back, however it ends", "a judge that edits files has its approval refused and stops the run") and `tests/factory/instructions.test.mjs`;
   - Codex with `exec` and its `workspace-write` or `read-only` sandbox.

   The builder keeps one session (founder decision, 2026-12-19, T0-151). With `x-local.builderSession: resume`, the plan, each plan revision, `implement` and every return to `implement` continue one Claude Code session (`claude -p --resume <session id>`), so a return sees the attempt it fixes instead of starting from nothing; three of the first six runs stopped because a fresh implementer could not. Each launch still gets its own stage's tools and permission mode, which a resumed print-mode session does not restore. A resume that ran no session starts a fresh one. The judges and graders never resume and are never given the session, so they stay independent. `pnpm factory pending` shows the session id of a run that is not running, so the founder can open it with `claude --resume` in the task's worktree and take over. Codex stages always start fresh.

   The runtime, not an agent, records `NO-APP` at `e2e` when no directory under `apps/` has a `package.json`, and `SHALLOW` at `review` when the change is not deep (below), launching no agent for either. A run that cannot make progress stops before `loopLimit`: a deterministic stage that fails the same way twice in a row, or a return to `implement` with no new commit, unless the implementer asks the founder (below); the runtime tests prove what counts as the same failure. A failed judgement's findings go back to the implementer. The planner and the implementer also get the run's progress log (`progress.md`); the judges do not, so they stay independent. The scorers in `factory/scorers/` grade the plan, the review and the whole run on the quick model; a grade never changes an outcome, it is the factory's eval record. `pnpm factory pending` lists every run that waits for the founder or stopped, with its cost and grades.

   A run pauses, resumable with `pnpm factory run <task>` and without counting a return, when what went wrong is not the change (T0-134):
   - **Machine problem.** In any stage: the worktree is gone. In `verify`: its head moved, tracked files disappeared while the gates ran, or the shell could not start a gate's command. In `publish`: GitHub cannot be reached, the pull request cannot be opened, or the checks never finish. In an agent stage: the agent ended without an answer (a crash, a turn or spend cap) or a judge gave no verdict for the commit. A gate that ran and failed is always the change's failure.
   - **Question for the founder.** An implementer that should not or cannot make the fix (a wrong finding, conflicting documents, a refused action) ends with `NEEDS FOUNDER: <question>`. The founder answers with `pnpm factory revise <task> "<decision>"`. The implementer gets the question and the answer; the judges get only the founder's decision, never the builder's question. One answer lets one return pass without a new commit, and every check and both reviews still run.
   - **Stop.** One process at a time runs a task, held by a lock in `.factory/runs/.locks/`, and its worktree is locked in git while it runs. `pnpm factory stop <task>`, from any terminal, asks that process to end everything it started and pause; it reports when the run has let go. It kills nothing itself. A process that detached from its parent and closed its output is not tracked; on Windows, a leftover process is found only while its own parent is the process the run started. The guard allows it to agents, because it starts, approves and merges nothing. A worktree is removed only after the run has stopped. A run that was killed instead continues at the stage it had reached.

   Antigravity is used only where it has a command-line mode. An agent's final message is its stage file. Run records and the founder's answers live in the main checkout's `.factory/runs/`, outside the worktree agents work in. Reviews are tiered (founder decisions, 2026-12-17 and 2026-12-18): the test audit and the graders run on the quick model (`x-local.models.quick`, Sonnet 5.5). Only a deep change is reviewed (`x-local.onlyWhenDeep`): a money, sign-in, privacy or migration path in `tools/check_pr_scope.py`, or five or more changed files outside `docs/` (`isDeep` in `tools/factory/runtime/harness.mjs`). Its review runs on the final model (`final`, Opus 5.5) at `--effort xhigh`. Any other change merges on the gates, the test audit and its evidence, and its pull request says `Reviewed-by: none`. The review is a fresh session given nothing from the build (no builder reasoning, progress notes or earlier failures; only the founder's own decisions on the change), and may run on the builder's provider, Claude Code included; the pull request says so with `Review-context: none` (G-065). It is given the test audit's findings, which judge the tests rather than the change; the inputs in `factory.yaml` list it. A run starts from the founder's request: the founder starts it, or asks the session that orchestrates the factory for them to start it (founder decision, 2026-12-17). That session runs outside the factory's worktrees, in the founder's own working session, which is not opened in this repository, so this repository's hooks and the agent guard do not load in it. This is a deliberate exception the guard does not grant and cannot tell apart: the guard still refuses `pnpm factory run` to every agent working in this repository, every agent a run launches included, and the exception rests on the founder's instruction alone. A run takes its task row from `origin/main`, refuses a task that is `done` or `retired` unless it resumes a run whose own merge may have made it so (waiting at `founder_merge`, interrupted at `merge`, or at `handoff`), refuses to start a new run while any task it depends on is not `done` or `retired` there, and refuses a checkout that does not contain `origin/main`.
6. No agent is given a GitHub credential, and no credential that can approve as the founder is left on the machine.
   - Agents start with every token, password and credential variable removed, `gh` pointed at an empty configuration, and git with no credential helper; they commit as the agent account, and the runtime pushes.
   - That alone does not hide a stored login: on Windows `gh` reads the Credential Manager whatever its configuration. So `pnpm factory run` refuses to start while an account that owns code in `.github/CODEOWNERS` is logged in to `gh` here, or git's credential helper (Git Credential Manager) holds a github.com login for one.
   - An SSH key cannot approve or merge, so the runtime does not refuse it. `pnpm factory doctor` reports a code owner's SSH key, because an agent program could push branches as that account.
7. The merge runs in GitHub. The merge stage posts the factory's verdicts for the reviewed commit as a comment from the agent account. Then it dispatches `.github/workflows/factory-merge.yml` for that pull request and SHA. Its one job runs from `main` alone, in the `factory-merge` environment that holds the founder's token as `FOUNDER_MERGE_TOKEN`. It installs nothing and checks out only three scripts, which import nothing but Node's built-ins, so no package code runs next to the token:
   - `tools/factory/merge-gate.mjs` decides with the workflow's read-only token and fails closed. It checks GitHub's own records: the head is that SHA; the pull request is open against `main`; every check run on it finished green, and `gates` succeeded; GitHub listed every changed file; the pull request author's comment records `audit-tests` PASS, `review` APPROVE (or SHALLOW, for a change with fewer than five files outside `docs/`), and `e2e` PASS or NO-APP for that SHA; and, with CODEOWNERS read from `main`, no changed file needs the founder. The status-only backlog exception compares lines, so it needs no YAML parser.
   - `tools/factory/land.mjs`, the only step given the founder's token, runs only when that passed. It re-checks that the environment admits `main` alone and that the head is still the SHA, then approves it and adds it to `main`'s merge queue with the SHA pinned (`enqueuePullRequest`, `expectedHeadOid`).

   `main` requires GitHub's merge queue and not an up-to-date branch (founder decision, 2026-12-19, T0-154; the repository moved to the Brand-Plat organization, since only an organization's repository has one). The queue runs the gates on each pull request on top of the newest `main` and the entries ahead of it, then squash-merges each on its own, so one merge no longer puts every other pull request behind. The merge stage waits for the queue: merged passes; a pull request the queue dropped is updated from `main` and checked again; one still queued waits, and a resumed run waits for it rather than queueing it twice.

   What keeps a branch's workflow from the token is the environment's deployment-branch rule (Selected branches: `main`, nothing else), a GitHub setting no file can enforce. `pnpm factory run` and `doctor` refuse unless it is in place, and `land.mjs` refuses too.

   A refusal says who acts. A problem with the commit returns the task to `implement`. A branch the merge queue dropped is updated from `main` by the runtime and checked again. A founder or configuration problem leaves the run waiting at `merge`.
8. Merge rule (founder decisions, 2026-12-15 and 2026-12-16): the merge stage lands a change only when the test audit passed that exact commit, a deep change's review (item 5; on any provider, Claude Code included, founder decision, 2026-12-17) approved it, and no changed file is covered by `.github/CODEOWNERS` on `main`. One exception: when `docs/product/tasks.yaml` changes only the task's own `status`, that file and the two files generated from it (`docs/product/TASKS.md`, `docs/process/current-status.md`, proven current by G-064) do not count. Anything else opens `founder_merge`: the founder approves by merging on GitHub, or asks for changes with a change request on the head commit. `.github/CODEOWNERS` covers only what the founder must see: the money, sign-in, privacy and permissions code and their module specs, the architecture documents that define how money, stock and identity code must behave (`CONSISTENCY_AND_SAGAS.md` and its `FAILURE_MATRIX.md`, `PAYMENTS_AND_LEDGER.md`, the `DATA_SCHEMA*.md` files, `STATE_MACHINES.md` and `IDENTITY_AND_SESSIONS.md`; founder decision, 2026-12-16, T0-117), migrations, security documents, ADRs, the business and stage documents, the verification log, and every file that defines a check (CI, git hooks, the agent guard and hook configuration, the factory, tools, the tests under `tests/`, root configuration, the gate catalogue and the Definition of Done). Other module specs, the testing guides and the skills merge on the factory's checks, with a review when the change is deep (founder decisions, 2026-12-16 and 2026-12-18). `tools/factory/merge-gate.mjs` accepts the runtime's `SHALLOW` review verdict only for a change with fewer than five files outside `docs/`, so a deep change cannot land unreviewed. Gate G-069 fails if check code, root configuration, the gate catalogue, the Definition of Done or an instruction file is not covered. Provider outages (founder decision, 2026-12-17): a provider that cannot serve the run (a usage or rate limit, quota, overload) is not a judgement and never sends the run back to implement; it pauses the stage, and `pnpm factory run <task>` resumes it there. A review on a harness other than Claude Code would instead go on in a fresh Claude Code session given the same prompt, and the runtime would set `Reviewed-by` to the provider that really reviewed, never over a founder's `Reviewed-by: human`. Only what the harness itself reports counts as an outage, never the prompt or the agent's work. `tests/factory/runtime.test.mjs` proves each case ("a review whose provider is out goes on in a fresh Claude Code session at extra high effort for money code", "an outage with no fallback, or of the fallback too, pauses the run; a crash pauses it too, with no fallback", "reads the provider that really reviewed, and puts it in the pull request body"). Every factory pull request says `Review-context: none`, so a change reviewed only on the builder's provider passes `tools/check_pr_scope.py`.
9. No agent merges, approves, starts the merge or answers the founder's gates. The agent guard refuses:
   - every agent `gh pr merge`, `gh pr review --approve`, the merge API calls, and any review API call that is not literally a comment or a change request;
   - `gh workflow run`, `gh run rerun` and the workflow dispatch API, which start the merge;
   - `pnpm factory run`, which reaches the merge stage, and `pnpm factory approve|revise`, which answer `founder_plan`. The orchestrating session of item 5 starts a run only at the founder's request and outside this repository's hooks, an exception the guard does not grant; it still never answers `founder_plan` or `founder_merge`, never approves or merges, and never dispatches the merge itself;
   - the known ways to print or change the GitHub login.

   The guard is a guardrail on an agent's own commands; the boundary is items 6 and 7.
10. `tools/factory/validate.mjs` checks every factory file against the schemas, the spec's semantic rules, the `x-local` keys and the pipeline above (gate G-067); G-068 deletes each rule's report in turn and requires a test assertion to fail. `tests/factory/runtime.test.mjs` runs the runtime's acceptance cases with stub harnesses (gate G-070). `ajv` and `yaml` are dev dependencies for them (founder approvals, 2026-12-15 and 2026-12-16).
11. A spike (`kind: spike`, an `S-` id) runs the same blueprint and is never merged (founder decision, 2026-12-20, T0-162). Its acceptance needs its evidence on a branch that is not merged, and the founder decides from its report. So for a spike:
   - `publish` opens the pull request as a draft, which GitHub neither merges nor queues, and its body says it is never merged;
   - `founder_merge` does not open, since there is no merge to approve;
   - `merge` checks that the reviewed commit is the head and the pull request is still open, records that, and dispatches nothing. A spike pull request that was merged anyway, or closed, leaves the run waiting for the founder; one GitHub cannot show pauses the run as a machine problem;
   - `handoff` names the draft pull request and its branch instead of a merge commit. After the run ends, the runtime removes the worktree and local branch but keeps the branch on GitHub;
   - `pnpm factory:metrics` does not count a spike as a merged pull request;
   - a new run of a spike is refused while its branch is still on GitHub: that branch holds the draft the founder decides from. To run it again, the founder closes the draft and deletes the branch first.

   Plan approval, verify, the test audit and the review of a deep change apply as to any task. The founder's decision is recorded by a separate documentation pull request: the result in `docs/testing/VERIFICATION_LOG.md`, or a successor ADR. That pull request marks the spike done, and the founder then closes the draft.

### Consequences
- The pipeline, its stages, its gates and the merge rule are files that a tool checks, not prose. A worker prompt is the one place a role's instructions live.
- Skills stay in `.claude/skills`, mirrored to `.agents/skills`. `factory.yaml` points at them under `x-local`, so there is one copy.
- Setup, in this order:
  1. The founder logs their own account out of `gh` on the machine where the factory runs (`gh auth logout --hostname github.com --user <login>`), removes any github.com login of theirs from Git Credential Manager, and approves and merges on GitHub from then on.
  2. The founder creates the `factory-merge` environment with its deployment branches set to Selected branches, `main` only.
  3. Only then does the founder add the secret `FOUNDER_MERGE_TOKEN`: a fine-grained token whose resource owner is the Brand-Plat organization, limited to this repository, with pull-request and contents write access.

  `pnpm factory run` refuses to start until steps 1 and 2 are done. Without the secret, the merge stage reports `setup` and the run waits at `merge`.
- GitHub records each factory merge as the founder's approval; the approval names the reviewed commit and says no human read the diff.
- Residual risk: the agent account's own token is reachable by agent programs on Windows, for the same reason as above. With it an agent program could push, or post a verdict comment and dispatch the merge itself, so a change outside the code-owned paths could land with every check green but without the factory's checks: the verdict comment is the agent account's word that the test audit passed and, on a deep change, the reviewer approved. Those paths are product code outside money, sign-in, privacy and permissions, the module specs other than theirs and pricing's and promotions', the testing guides and plain skills. Code-owned paths, which include every check, still need the founder. A code owner's SSH key, if one is loaded, lets an agent program push branches as that account, though not approve or merge. Removing these risks needs agents to run as a separate Windows user with no stored credentials; that is the revisit trigger below.
- Spec features this runtime does not run (webhooks, benchmarks, factory or worker-scoped skills, and shared Factory components: `extends`, `imports/` and `@<alias>` overrides) are rejected by the validator, as the spec requires of a runtime that cannot enforce them.

### Revisit trigger
A new spec version, a harness that cannot run headless, a merge the founder would not have approved, or a factory merge of unreviewed code. Any of these moves agents to a separate operating-system user.

## FD-002: The factory is frozen until five tasks merge through it end to end

Status: Superseded (founder, 2026-12-19, T0-149)
Stage: 0
Owner: Repository owner
Tasks: T0-142, T0-149

**Superseded.** The factory audit against the Open Factory Spec of 2026-12-19 found that none of the six runs merged, and why: every stage and every return to `implement` was a cold session, so a return could not see the failure it was sent to fix, and the plan's title failed CI only after the push. A freeze that waits for five merges would not end while those faults stay. The founder lifted it (2026-12-19): factory changes are allowed again, and each still needs a task in `docs/product/tasks.yaml` and the founder's merge (`.github/CODEOWNERS`). The decision below is kept as it was accepted.

### Context
The agent-setup audit of 2026-12-18 found that none of the factory's five runs reached `merge`: each stopped on a limit or a failure the runtime had no next step for, and the founder merged by hand. Most factory changes so far were made before a run had shown they were needed. Lauren Tan's method climbs one rung at a time: trust one agent's output before adding more machinery around it.

### Decision
1. No new factory feature (a stage, a gate, a scorer, a worker, a new kind of automation) is added until five tasks have merged through `pnpm factory run` end to end, from `plan` to `handoff`, without the founder merging by hand.
2. Until then, a factory change fixes only what a real run broke, and its pull request names the run (its id under `.factory/runs/`) and the step that failed.
3. `pnpm factory:metrics` counts the runs that reached `handoff`; its report is the evidence that the freeze has ended.

### Consequences
- Founder time and tokens go to running real tasks, not to building the factory.
- Changes already planned before this decision (T0-143 to T0-146) are not new features: they remove a review, sample merged work, run existing checks earlier, clean up after a merge and cut prose.

### Revisit trigger
The fifth end-to-end merge, or a run failure that cannot be fixed without a new feature; the founder decides that exception in its pull request.

## FD-003: Implement checks its own work in one session, a stuck run asks the founder, and the factory is measured on a fixed benchmark

Status: Accepted (founder, 2026-12-20)
Stage: 0
Owner: Repository owner
Tasks: none; factory work names this decision (decision 6)

### Context
By 2026-12-20 the factory had made eight runs for $94.30 and merged none. The records under `.factory/runs/` show why, and none of the causes is the blueprint's shape, which already loops back to `implement` from every later stage:
- **A refused push.** A task's worktree had no `.venv`, so its pre-push hook fell back to a `python3` without PyYAML and refused the push. This happened in four steps of T0-027 (run 3b0d94ed) and S-001. The runtime counted each refusal as a return.
- **No edge for a stuck implement.** When a return made no commit, `implement` failed, and the blueprint had no edge for that failure, so the run stopped. This happened in T0-125 (twice) and T0-133.
- **Checks failed after implement handed off.** A check failed after the implementer said it had passed: S-001 (G-034), T0-070 (CI and the pull request format), and T0-133 (audit-tests twice, review once). Each cost a full return through `verify`.
- **Questions arrived late.** S-001 paused four times inside `implement` on decisions the plan could have asked.

An audit on 2026-12-20 compared the factory with three current sources:
- Lauren Tan's (@poteto) posts on X of the last month on software factories and her AI Engineer talk;
- Addy Osmani's posts of the same month;
- Warp's walkthrough of the Open Factory Spec.

All three agree on two points:
- the coding agent should prove its own work inside its loop (a test or a Stop-style check that sends a failure straight back) before anything downstream looks at it;
- a factory change should be measured on a fixed set of past tasks, one change at a time, with cost per merged change as the number that matters.

### Decision
1. **Setup.** The runner's setup makes each worktree's own `.venv` with `uv` (`factory/runners/local-windows.yaml`). A worktree's setup marker is named by a hash of the setup commands, so a changed setup runs again in worktrees made before it. `pnpm factory doctor` reports a missing `uv`. A push refused because the hook could not run is a machine problem: the run pauses and no return is counted.
2. **The inner loop.** When `implement` passes, the runtime runs verify's own checks on its commit, the same gates and pull-request checks as `verify`. A failure goes back to the same builder session as `Why the run came back`, up to `x-local.innerChecks` rounds (2). A commit that passed is recorded, and `verify` reuses that result for the same commit instead of running the checks a second time. After the last round, a failure leaves the commit to `verify`, and the run returns as before.
3. **A stuck implement asks.** An attempt that commits nothing waits for the founder at `founder_answer`, with the reason the run came back, instead of stopping the run. Uncommitted changes are a `fail` that goes back to `implement` (its new `fail` edge).
4. **The plan settles questions.** The plan lists every decision the change needs before any code is written (`factory/stages/plan.md`, step 5). One the documents do not settle becomes an open question at `founder_plan`, not a pause in `implement`.
5. **Benchmark.**
   - `tools/factory/benchmark.yaml` holds ten tasks merged by hand, each with its merge commit and the commit before it.
   - `pnpm factory run <task> --bench <variant>` replays a task from that commit on its own branch and in its own worktree and record directory. The replay ends after `verify`, so it never pushes, reviews or merges.
   - `pnpm factory:bench score` judges a replay's correctness by running verify's gates with the merge's own test files in place.
   - `pnpm factory:bench compare` reports, per variant, how many replays were verified and correct, their cost, the cost per correct replay, the median agent time and the returns.
   - `pnpm factory:bench text` lists the agent-facing text largest first, which is the order in which to test removing it.
   - A variant changes one thing: a model, a stage or a skill.
6. **Factory work and the backlog.** Factory work names a decision in this file (`Task: FD-003`, branch `feat/fd-003-slug`), not a task in `docs/product/tasks.yaml`, which is the platform's backlog. `tools/check_commit.py` accepts an `FD-NNN` id only when this file has its heading, and refuses a change under it that touches `apps/` or `packages/`. This replaces the line in FD-002's note that factory changes need a task in `docs/product/tasks.yaml`.
7. **Cost.** Claude Code reports a resumed session's total so far, not a launch's own cost. A launch in a resumed session therefore costs what the session's total rose by (`ownCosts` in `tools/factory/runtime/harness.mjs`). Before this, the plan and implement launches of one builder session were counted again at every launch.

### Consequences
- A failed check costs a fix inside `implement`, in the session that wrote the code, instead of a trip through `verify` and a new launch. `verify` becomes a confirmation for a commit that already passed.
- A run no longer ends on a stuck `implement`: the founder reads `implement.md` and answers with `pnpm factory revise`.
- Each inner check runs every verify gate, so `implement` takes longer in exchange for fewer returns. `innerChecks: 0` turns it off.
- A replay costs as much as a real run up to `verify`, so the benchmark is run when a factory change is to be judged, not on every change.
- `pnpm factory:metrics` leaves out replays, which live under `.factory/runs/.bench/` and never merge.

### Revisit trigger
When the benchmark shows that a variant without the inner loop costs less per correct replay, or when five tasks have merged through the factory end to end, review the benchmark set and the `innerChecks` limit.

## FD-004: Rules become checks, a panel reviews deep changes, CI runs locally first, and prose is gardened weekly

Status: Accepted (founder, 2026-12-20)
Stage: 0
Owner: Repository owner
Tasks: none; factory work names this decision (FD-003 item 6). The platform checks it builds came with T0-011 and T0-018.

### Context
After FD-003, the founder asked for the rest of the 2026-12-20 audit to be applied. The audit drew on Lauren Tan's (@poteto) posts on X and her pstack skills (MIT; ideas taken, nothing vendored), Addy Osmani's posts, and Anthropic's articles on Claude Code best practices, AI-native delivery and securing coding agents. Five findings:
- **Prose carried rules a check could enforce.** AGENTS.md listed "never edit an applied migration", "no personal data in logs", the module and VAT boundaries and "a fix comes with a test" as rules. It also listed four product features as if they were rules.
- **One reviewer.** A deep change got one review, from one model.
- **CI ran only on GitHub.** A push that CI refused cost a round trip, which the factory paid on every return.
- **Agent-facing text kept growing.** It was 329 KB in 71 files. In the five factory sessions of the last 60 days (spike S-001), agents loaded 1 of 52 skills.
- **Security gaps.** No hook ran when settings changed during a session. The guard hook did not fail closed. Credential stores were readable. Destructive git and publish commands were not denied. Native Windows has no Claude Code sandbox.

### Decision
1. **Checks, not prose.**
   - The four feature bullets leave AGENTS.md.
   - T0-011 (`pnpm test:arch`) and T0-018 (G-001's fix-needs-a-test rule, G-074 applied migrations, G-075 log fields) make the four rules checks, and the AGENTS.md lines they replace go.
   - A rule stays prose only while no script can check it.
2. **Review panel.** `review` may name `x-local.panel`, two or more harnesses and models. Each member reviews the same commit in a fresh session, on the same prompt, with no git identity, at the same time. Any `CHANGES REQUESTED` fails the stage. A member that cannot answer is named in `review.md` and left out. When no member answers, the run waits. The pull request names a reviewer from another provider than the builder when one approved. The panel is Claude Opus 5.5 and Codex `gpt-6.3-astra`, both at high effort (founder, 2026-12-20).
3. **CI on this machine first.**
   - `pnpm ci:local` runs every job of `.github/workflows/ci.yml` in an Ubuntu 24.04 container with CI's pinned Node and pnpm, on the pull request's merge with `main` cloned to each checkout's `fetch-depth`, with its services. The image is pinned by digest.
   - A step, key, action or expression it cannot run as GitHub does is refused, not skipped. G-076 plans the real workflow on every pull request, so the mirror cannot drift.
   - The pre-push hook runs it and records a pass per commit. Without Docker, a branch push is refused (FD-012).
   - WSL Ubuntu was the first choice, but it lacks sudo-free packages and Docker integration, so the container is the runner and WSL is optional.
4. **Security** (Anthropic's guide to securing coding agents):
   - the guard hook fails closed (`onFailure: block`);
   - a `ConfigChange` hook refuses settings changed mid-session;
   - the Stop hook also runs the test-quality check;
   - reads of SSH, cloud, GPG, gh, Docker and git credential stores are denied, in settings and in the guard;
   - destructive git commands, force pushes, merges, releases and publishes are denied;
   - `REVIEW.md` says what a reviewer reports and what it leaves to CI.
   - Native Windows has no Claude Code sandbox, so `tools/sandbox/` holds the settings and setup for running Claude Code sandboxed in WSL2, which needs bubblewrap and socat.
5. **Gardening.**
   - `pnpm factory:garden report` reads the factory's own Claude Code transcripts and lists the agent-facing files by size, how often agents used each, the skills no agent loaded, and the review findings that cite code.
   - `pnpm factory:garden run` gives that report to one Claude Code session. The session turns checkable rules and repeated findings into checks, deletes the prose they replace and cuts what nothing uses. It keeps a security, privacy, money or migration rule until a check enforces it.
   - The result is a draft pull request under `Task: FD-004`, and the founder decides. It runs weekly from the founder's machine.
6. **Leaner prompts are tested, not assumed.** `tools/factory/bench-variants.yaml` defines variants that each change one thing:
   - lean worker prompts (`tools/factory/variants/lean`, 2.9 KB instead of 8.1 KB, without the skill lists);
   - no skills;
   - no reading-route manifest;
   - implement at 150 or 400 turns.

   Hidden files are marked skip-worktree while an agent runs, so a replay cannot commit their removal. A variant that wins on cost per correct replay with no loss in correctness replaces the factory's own text or caps.
7. **The engine is model-checked (spike).**
   - `tools/factory/models/engine.tla.ts` models the engine's walk, and G-077 keeps its edges equal to the blueprint's.
   - `pnpm factory:model` checks it with TLA-ts 0.0.21 in a Linux container with no network. The model has 627 states, and every run ends (`@eventually`), returns stay within `loopLimit`, and a merge is only of a head every check passed on.
   - Three of four engine bugs put into the model were found; the fourth was equivalent.
   - TLA-ts stays out of the repository's dependencies: it has one maintainer, is weeks old and overflows its stack on native Windows even on its README example.

### Consequences
- AGENTS.md shrinks, and a rule that moved to a check fails CI instead of relying on an agent having read it.
- A deep change costs two reviews instead of one. The panel is measured with the benchmark like any variant.
- A push takes as long as the full CI run, about 15 minutes, unless that commit already passed. The factory's pushes pay that once instead of a return each time.
- Gardening opens one draft pull request a week at most, and nothing merges without the founder.

### Revisit trigger
When the benchmark has compared every variant in `bench-variants.yaml`, or when TLA-ts has a release that runs on Windows and a second maintainer. Then decide whether the lean prompts replace the workers' and whether the model check becomes a CI gate.

## FD-005: Every check and judgement runs before publish, cheapest first, so GitHub's CI runs once

Status: Accepted (founder, 2026-12-21)
Stage: 0
Owner: Repository owner
Tasks: none; factory work names this decision (FD-003 item 6).

### Context
FD-001 item 3 put `publish` straight after `verify`, so `audit-tests`, `review` and `e2e` judged a commit GitHub's CI had already passed. Every return from any of them sent the change back through `implement → verify → publish`: a new push and a full CI run before the next judgement. In the eight runs to 2026-12-21, `publish` was the second commonest place work came back from (5 returns), and returns after it used up the three `loopLimit` allows. Since FD-004 item 3, `verify` and the pre-push hook run CI's jobs on this machine first, so a commit that reaches the judgement stages has already passed what GitHub would run.

### Decision
1. A passing task goes `plan → implement → verify → audit-tests → e2e → review → publish → merge → handoff`. The validator, the engine model (G-077) and the runtime's tests require this order.
2. The order is cheapest and most certain first. `verify` costs no tokens. `audit-tests` runs on the quick model and catches missing tests, the commonest cheap fix. `e2e` shows how the change behaves in the running app. `review`, a panel of two models on a deep change, is the costliest, so it goes last and reads `e2e.md` as well as `audit-tests.md`. A return from an earlier stage makes a new commit, which voids every verdict after it, so the costly verdicts are paid once.
3. The judgement stages judge the verified head commit on the task branch, before it is pushed. All are read-only, so the commit `publish` pushes is the one they judged.
4. Nothing else changes. Every failure still returns to `implement` and counts against `loopLimit`. `merge` still lands only the head every check passed on and every verdict names; a head that moved goes back through every check.

### Consequences
- A return from the test audit, e2e or the review costs a local `verify`, not a push and a GitHub CI run.
- The pull request opens later, once every judgement has passed, so a task that never passes them never opens one.
- `publish` can still fail on something only GitHub runs. That return goes to `implement`, and the change passes every check and judgement again.
- A return from `review` reruns `e2e` on the new commit, which costs time while an app exists; until then `e2e` records that there is no app and costs nothing.
- `publish` is now the first place GitHub runs anything, so a check that passes or fails by chance shows there and sends the run back. On 2026-12-22 a runtime test failed on GitHub after passing local CI on the same commit: it asserted that `git worktree list` did not match `/wt/`, and the random temporary directory was named `factory-clean-45Wkwt`. Local CI cannot catch what depends on a random draw, so the hygiene check's `chance-absence` rule rejects a test that asserts a 1-3 letter pattern is absent, which is the shape of that flake.

### Revisit trigger
When five tasks have run in this order, compare returns, cost and time per run with the runs before it, and keep or revert the order.

## FD-006: A code comment links a URL or cites one of our documents, and a check enforces it

Status: Accepted (founder, 2026-12-21)
Stage: 0
Owner: Repository owner
Tasks: none; factory work names this decision (FD-003 item 6). The check extends G-005 (T0-018).

### Context
Lauren Tan (@poteto) explains her rule in her talk "All Code Is Slop (Except Mine)" (AI Engineer, https://www.youtube.com/watch?v=O_zcc6Xl12g) and on Syntax (https://www.youtube.com/watch?v=oUxt3qG3QvE). Her team bans about 99% of comments; a comment stays only if it links a URL, an upstream problem out of their control. Her reasons:
- agents write a comment to justify a shortcut instead of fixing the cause;
- comments go stale, and stale text steers later agents;
- a comment is not enforceable, so telling the next agent something in a comment is not something to trust;
- code comments, unlike Markdown, have a syntax, so a script can find them.

Here the rule was prose only. R-DESIGN-012 asked the reviewer to keep comments that say what code cannot. On 2026-12-21 the repository's JavaScript and TypeScript held 782 comments, and one linked a URL.

### Decision
1. **A comment the change adds must link a URL or cite one of our documents.** A document is cited by a task, requirement, rule, gate, decision or ADR id, or by a path under `docs/` or `factory/`. The founder chose this over URLs only, so a comment can point at the decision that owns it.
2. **Exempt:** a doc comment directly above an `export` (R-DESIGN-011 requires it), tool directives such as `@ts-expect-error` with its reason, and YAML comments, which are configuration notes.
3. **Only added lines are checked**, as her talk advises: first stop new cases, then clean up the old ones. G-005 reads them at `pre-commit` (`--staged`), at `pre-push` (`--since origin/main`) and in CI (`--since HEAD^1`, the pull request's base, with `fetch-depth: 2`). A full scan without either option leaves existing comments alone.
4. **The error tells the agent what to do instead:** fix the cause rather than explain a workaround, and turn a rule into a check rather than a comment.
5. **R-DESIGN-017** records the rule with `enforcement: gate G-005`. R-DESIGN-012 stays a review question about whether a comment is worth keeping.

### Consequences
- An agent can no longer leave a justification in a comment. It has to fix the cause or cite the decision that allows the code.
- The existing comments stay until a cleanup removes or sources them. That cleanup is its own pull request.
- Work that adds many comments, such as the factory watch dashboard, fails pre-commit until those comments are sourced or removed.

### Revisit trigger
When the cleanup has removed the existing comments. Then decide whether the full scan also fails unsourced comments, so the rule covers every comment and not only new ones.

## FD-008: A change to a skill description or trigger case is evaluated before it merges

Status: Accepted (founder, 2026-12-21)
Stage: 0
Owner: Repository owner
Tasks: none; factory work names this decision (FD-003 item 6).

### Context
Lauren Tan (@poteto) keeps evals for her rules and skills, so a rule written after one bug is caught when it makes the agent worse elsewhere ("All Code Is Slop (Except Mine)", https://www.youtube.com/watch?v=O_zcc6Xl12g). Our trigger cases (`tests/skill-triggers/cases.json`, 106 cases) say which skill each prompt should load, but nothing ran them: the skill-authoring skill asked the founder to run them by hand, and the weekly gardening run (FD-004) could reword descriptions without running any.

A trigger case is not deterministic. On 2026-12-21 one case picked no skill in one run, then its skill in three runs out of three.

### Decision
1. **Which skill a prompt loads depends only on the descriptions.** So a change to any description reruns every case, since a description can take a prompt from another skill. A change to a case reruns that case. A change to a skill's body needs no trigger eval.
2. **Each case runs three times and passes on a majority.** `node tools/run-skill-triggers.mjs --record --for-change <base>` runs what the change needs and records each case's runs, and a hash of what it ran against, in `tests/skill-triggers/results.json`.
3. **A run that did not run is never a verdict.** The first full run, on 2026-12-21, was made while the account hit its usage limit; the runner counted each error as "picked no skill", so 51 cases failed and the negative cases would have passed for nothing. Now a run that errors, hits a usage limit, times out or crashes is retried three times, then left out. A case short of three real runs keeps its old entry, and the runner exits 2.
4. **G-078 (`tools/skill-evals.mjs`) checks the record on every pull request**, without running a model. It fails when the record is missing or stale, or when a case that passed in the base's record now fails. A case that already failed does not block, so the gate holds the line instead of demanding a perfect suite.
5. **Gardening records its own eval.** When its session changes a description or a case, `pnpm factory:garden run` runs the eval and commits the record before it pushes.
6. **R-SKILL-003** records the rule with `enforcement: gate G-078`.

### Consequences
- A full eval is 318 short read-only model runs, about an hour at three at a time, on the account that runs it. A body-only change costs nothing.
- The first complete record was made on 2026-12-22; its failing cases are the baseline later changes are held to.
- Whether a skill's body overfits is still measured by the benchmark (FD-003), one variant at a time, not by this gate.

### Revisit trigger
When the record's failing cases grow, or a case flips between records with no change to its skill. Then raise the runs per case, or fix the description the case depends on.

## FD-009: The factory's flow is reviewed as a state chart generated from its blueprint

Status: Accepted (founder, 2026-12-22)
Stage: 0
Owner: Repository owner
Tasks: none; factory work names this decision (FD-003 item 6).

### Context
Lauren Tan (@poteto) reviews proof instead of diffs: videos, screenshots, and diagrams of state machines, which pstack draws with a statechart skill ("All Code Is Slop (Except Mine)", https://www.youtube.com/watch?v=O_zcc6Xl12g). The factory is our one state machine at stage 0, and its flow lives as nested YAML in `factory/factory.yaml`. A change of one edge's `stage:` reads as a one-word diff; it took a conversation on 2026-12-21 to see that `publish` ran before the judgements (FD-005).

### Decision
1. **`node tools/factory/statechart.mjs --write` generates `docs/process/factory-statechart.md`** from the blueprint: a Mermaid state diagram of every stage, edge and outcome, with the founder gates marked, then a table of each edge with the rule that takes it.
2. **G-079 fails when the chart differs from the blueprint**, so every change to the flow carries a change to the picture, and the review reads that diff.
3. **R-LOOP-004** records the rule with `enforcement: gate G-079`, and the factory-loops skill tells a reviewer to read the chart's diff.

### Consequences
- A pull request that changes `factory/factory.yaml`'s stages or edges also regenerates the chart; GitHub draws the Mermaid diagram on the page.
- The chart shows the blueprint, not what the runtime does. The engine model (FD-004) is what checks the runtime against the same edges.

### Revisit trigger
When the platform has its first state machine (an order, payment or return lifecycle). Then decide whether its SPEC.md gets a generated chart the same way.

## FD-007: A failing gate tells the agent how to fix the cause

Status: Accepted (founder, 2026-12-21)
Stage: 0
Owner: Repository owner
Tasks: none; factory work names this decision (FD-003 item 6). The check extends G-026 (T0-018).

### Context
In her talk "All Code Is Slop (Except Mine)" (https://www.youtube.com/watch?v=O_zcc6Xl12g), Lauren Tan (@poteto) says her lint errors are written for the agent: each one tells it to fix the root cause, because an agent that only learns what is wrong reaches for the quickest way past the check. Our gates said what failed. How to fix it was in skills and documents that the implementer might not load, so a failing gate invited a suppression, a cast or a relaxed threshold.

### Decision
1. **Every gate that exists has a `fix`** in `docs/testing/quality-gates.yaml`: what to change when it fails, aimed at the cause ("move the code to the module that owns it"). G-026 (`tools/check_gates.py`) fails an existing gate without one, and `docs/testing/QUALITY_GATES.md` shows it in its own column.
2. **A fix never recommends getting past its gate.** G-026 fails a fix that advises skipping, disabling, ignoring, relaxing, suppressing or exempting, or names `--no-verify`, `biome-ignore` or `ts-ignore`, unless the words come after "never".
3. **The implementer reads the fix beside the failure.** The verify stage's log puts `fix:` after each failed gate's exit line, and `pnpm run gate` prints it after a failure.
4. **R-PROOF-004** records the rule with `enforcement: gate G-026`. The fitness-functions and mistake-proofing skills teach it for new gates and checks.

### Consequences
- A new gate cannot go live without a fix written for it.
- The fix is one sentence for the whole gate. A check that finds several kinds of problem still needs its own message for each, naming the change it wants.

### Revisit trigger
When run records show an implementer repeating a gate failure after reading its fix. Then that gate's fix, or its check's messages, need rewording.

## FD-011: A trigger eval compares the change with its base in the same session, and descriptions name no paths

Status: Accepted (founder, 2026-12-23)
Stage: 0
Owner: Repository owner
Tasks: none; factory work names this decision (FD-003 item 6).

### Context
FD-008's gate compared a branch's runs with a record made earlier, on a model and CLI the record did not name. On 2026-12-23 the default model was claude-opus-5-6 on CLI 2.1.357. Cases the record had passing 3 of 3 then picked no skill on main's own unchanged skills. So a branch that moved one file path in one description failed G-078 on cases it never touched. One full eval is 318 runs, about $57 at $0.18 a run, and three were spent on that branch without telling the change from the drift.

Two more causes made it worse:
- Seven descriptions named repository paths (`packages/db`, `docs/testing/quality-gates.yaml`, `.claude/skills`), so moving a file changed a description and forced a full eval.
- The runner called a result an outage when its text contained "rate limit", "usage limit" or "overloaded". blp-2 asks about an SMS retry service, so its answers always matched, and the case never recorded.

### Decision
1. **A failing case is compared with the base in the same session.** With `--for-change`, the runner runs each case three times on the branch. It then runs every case that fails ten more times on the branch and ten times on the base, side by side in a temporary worktree, and records the base's runs beside the branch's. G-078 fails a case only when the base passed it in that session and a one-sided Fisher exact test puts the chance that the gap is noise below 0.05. With 13 runs against 10, a coin-flip case does not block, and a skill that stopped firing does. The comparison decides every failing case it covers, including one the old record already showed failing; an old failure is waved through only when there is no base run to compare. A case that fails on both is drift: the gate lists it, and the weekly gardening report (FD-004) asks for its description to be reworded.
2. **The record names the model and CLI that made it.** The runner reads them from each run's `init` event. G-078 refuses a record without them, so a stale baseline shows.
3. **A description names the situation, never a repository path** (R-SKILL-004). `tools/check_rules.py` (G-059) refuses a token whose first segment is a top-level folder of the repository. The seven descriptions now say the situation, and their bodies keep the paths.
4. **A run is judged by how the CLI says it ended, never by the text of its answer.** `terminal_reason` `completed` or `max_turns` is a verdict; anything else, such as `api_error`, is not. A CLI without `terminal_reason` falls back to `is_error`. The tests use result events captured from CLI 2.1.357: an answer, the turn cap, and a 404 API error.
5. **The runner cleans up after itself.** On Windows it stops a run's whole process tree, since the CLI runs under `cmd` and killing the shell alone left `claude` holding the base worktree open. Removing the worktree retries, and on failure it warns instead of crashing before the record is written. `--ids` narrows a `--for-change` run, so a few cases can be rerun cheaply. Every run that ran is saved as it finishes, with the model and CLI that made it, to a progress file for that set of cases, and the same command continues from there. A run stopped for memory loses only the runs in flight, and a narrow rerun never touches a larger eval's progress. `--minutes N` stops after N minutes, so the eval can run in chunks.
   - The record is written only when the session has every run it needs, the paired runs included. A case with no runs is not failing, so an outage never starts the paired phase.
   - Only a session that ran every case in scope stamps the descriptions hash, so an `--ids` rerun never passes for a full eval.
   - Runs of two models or CLIs are never written together. A narrow rerun is refused when the record was made by another model.
   - These rules live in `nextRecord` and `evalProgress` in `tools/skill-evals.mjs`, which the tests check without running `claude`.
6. **The base runs in a folder named like the branch's.** Claude sees the folder it runs in. On the same commit, a base folder named `skill-triggers-base-*` passed ci-2 and blp-2 in 12 of 12 runs, and a neutral one in 2 of 12 (runs made by hand to find the cause, so not in the record). The base worktree is made beside the branch's, under the branch folder's name plus a random suffix. The runner refuses to record from a folder with skill, trigger or eval as a part of its name. A Ctrl-C stops the runs and removes the base worktree.

### Consequences
- A change that breaks nothing costs one full eval plus a few reruns. Each failing case costs twenty more runs, so ten failing cases add about $36.
- A model update no longer blocks unrelated pull requests. It shows as drift until gardening rewords the descriptions.
- Moving a file never changes a description.
- The first paired results were wrong, because the base folder's name primed the model: every base run passed. One fitness-functions rewording was blamed on that evidence. The description now leads with the situation, deciding how to enforce or prove an architectural rule, and ff-2 passed 8 of 8 on the branch in runs made outside the record, then 3 of 3 in the full eval.
- Some cases are coin flips on both sides; blp-2 passed 1 of 13 on the branch and 0 of 10 on main. Gardening rewords those, never the gate.
- A usage-limit result is assumed to end with a `terminal_reason` other than `completed`. That is not yet seen on a real one; if one ends as `completed`, it would count as a verdict.

### Revisit trigger
When drift cases stay on the gardening report for two weeks, or when a usage-limit run is recorded as a verdict.

## FD-012: A push runs all of CI locally, and an agent's pull request text is checked before it is sent
**Status:** Accepted (founder, 2026-12-23).

### Context
Pull request #94 went red on GitHub for its description: its first line was `Task: FD-011 (factory/DECISIONS.md)`, and CI's pull-request job accepts only the id. Two things let it through:
- Docker was not running. The pre-push hook printed one warning, ran only typecheck and tests, and let the push go. The agent reported that local CI had passed when it had not run.
- The agent opened and edited the pull request by hand with `gh pr create` and `gh pr edit`. The factory's publish stage runs CI's title, body and scope checks before it sends a pull request (T0-152); a hand-made one had nothing.

### Decision
1. **A branch push that cannot run all of CI locally is refused** (`.githooks/pre-push`). When `tools/ci-local/run.mjs` exists, the push must be the checked-out commit and Docker must run. There is no fallback to typecheck and tests, because a warning is easy to miss.
   - A person who must push without Docker sets `CI_LOCAL_SKIP=1` for that one push; typecheck and tests still run, and CI on GitHub runs the rest. The agent guard refuses any command that sets it.
   - A push of only a deletion or a tag runs no local CI, as before. A commit that already passed local CI pushes without Docker.
   - The factory's publish stage reads the hook's Docker refusal as a machine problem and pauses the run, as FD-003 does for a missing Python; `pnpm factory doctor` reports Docker not running.
2. **The agent guard runs CI's pull-request checks on every `gh pr create` and `gh pr edit` that sends a title or body** (`tools/agent-guard/hook.mjs`, G-061). It runs `tools/check_commit.py` and `tools/check_pr_scope.py` with the inputs CI gives them: the title, the body, the head branch and the files the branch changes. An edit is checked against the pull request's current title and branch. A failure refuses the command with the checks' errors.
   - It reads the command as the shell runs it, with the same unwrapping the merge rule uses (`tools/agent-guard/merge-rule.mjs` `programCalls`): wrappers such as `env` and `timeout`, `bash -c` payloads, `gh.exe` or a full path, `gh pr new`, `-R` before `pr`, attached short values, a `cd` before it (the checks run in that folder), Git Bash paths, and PowerShell's backtick lines and backslash paths.
   - A body given as `--body "$(cat <<'EOF' ... EOF)"` is checked as the heredoc's text. Text it cannot check is refused: `--fill` without an explicit title and body, a body from stdin, any other shell expansion, a body file named through a variable, and a body file the same command writes.
   - A pull request in another repository (`-R` naming a repository other than `origin`) is left to that repository's CI.

### Consequences
- A description that would fail CI's pull-request job never reaches GitHub from an agent. A person's own `gh` commands are not guarded, as the guard only sees agents' commands.
- Pushing needs Docker Desktop running. A machine without Docker pushes only with `CI_LOCAL_SKIP=1`, set by a person.
- Each guarded `gh pr` command costs about half a second, and an edit also reads the pull request from GitHub. Antigravity's hook timeout is 30 seconds so that fits.
- The guard does not see a `gh` command hidden inside `bash -c` or a script; it is a guardrail, and CI's pull-request job stays the boundary.

### Revisit trigger
When a pull request goes red on its title or body again, or when Docker is the reason a person sets `CI_LOCAL_SKIP` more than once a month.
