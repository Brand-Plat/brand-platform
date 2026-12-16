# ADR-0047: The factory merges in GitHub, and no agent holds the founder's credential

Status: Proposed
Stage: 0
Date: 2026-12-16
Owner: Repository owner
Supersedes: ADR-0046
Superseded by: None
RFC/Issue: T0-095

## Context
ADR-0046 set up the software factory on the Open Factory Spec v0.2.0 (MIT, Warp, commit `b1eb020`), run locally through Claude Code, Codex and Antigravity rather than Warp's hosted product. Its merge stage approved and merged on the founder's account using the founder's `gh` login on the founder's machine. That machine is also where every agent runs, as the same Windows user.

Building the runtime (T0-095) showed what that means. On Windows, `gh` reads its token from the Credential Manager whatever configuration it is given, so any program an agent starts can obtain the token of every account `gh` is logged in as. No setting hides it. The only way an agent cannot read the founder's credential is for the credential not to be on the machine. The founder chose to move the merge into GitHub (founder decision, 2026-12-16).

This ADR restates ADR-0046 with that change: items 5 to 7 and the consequences about the merge differ; everything else is unchanged.

## Decision
1. The factory is the directory `factory/`, laid out as the spec's section 2 requires. `factory/schemas/0.2.0/` holds the spec's schemas unchanged, with its licence and source commit.
2. The repository is its own runtime. Settings the spec does not cover go under `x-local` keys, which the spec allows for extensions, and `factory/schemas/x-local.schema.json` defines them. The supported hook formats are `claude-code` (`.claude/settings.json`), `codex` (`.codex/hooks.json`) and `antigravity` (`.agents/hooks.json`); all three call the existing agent guard.
3. The blueprint is the only pipeline: `plan → implement → verify → publish → audit-tests → review → e2e → merge → handoff`. The validator requires this order, so it cannot drift.
4. `verify`, `publish`, `merge` and `handoff` are deterministic: code runs them and records their outcome, and no agent decides it. Each is one leaf stage of the foreman; `x-local.deterministic` means the runtime's code runs it, which replaces the spec's model of running a foreman stage inside the foreman's session.
   - `verify` runs, on the head commit and before any agent sees the diff, every gate in `docs/testing/quality-gates.yaml` with `when: pr`, `status: exists` and a CI job in `tools-gate`, `docs-gate` or `workspace-gate`.
   - `publish` pushes the branch, opens or updates the pull request from the agent account and waits for every check on the head commit.

   Every failure, at any stage, returns the task to `implement`, and so does a plan revision; after `loopLimit` (3) returns the run stops and asks the founder.
5. The runtime is `pnpm factory run <task>` (`tools/factory/run.mjs`). It launches each agent stage headless in the task's worktree:
   - Claude Code with `-p`: `acceptEdits` and a command allowlist for the implementer, `dontAsk` with read-only tools for the others;
   - Codex with `exec` and its `workspace-write` or `read-only` sandbox.

   Antigravity is used only where it has a command-line mode. An agent's final message is its stage file. A review of a sensitive module (the areas in `tools/check_pr_scope.py`) runs on a provider other than the builder's.
6. No agent holds a GitHub credential. Agents start with every token, password and credential variable removed, `gh` pointed at an empty configuration, and git with no credential helper; they commit as the agent account, and the runtime pushes. The runtime refuses to start while any account that owns code in `.github/CODEOWNERS` is logged in to `gh` on the machine, so the founder's token is never where an agent program could read it.
7. The merge runs in GitHub. The merge stage posts the factory's verdicts for the reviewed commit as a comment from the agent account. Then it dispatches `.github/workflows/factory-merge.yml` for that pull request and SHA. The workflow runs `tools/factory/merge-gate.mjs`, which re-checks GitHub's own records before landing anything:
   - the head is that SHA, and the pull request is open against `main`;
   - every check run on it finished green, `gates` among them;
   - the pull request author's comment records `audit-tests` PASS, `review` APPROVE and `e2e` PASS or NO-APP for that SHA;
   - no changed file needs the founder.

   Only then does it approve and squash-merge with the SHA pinned. The founder's token lives only in the `factory-merge` environment's secret `FOUNDER_MERGE_TOKEN`, and that environment admits workflows from `main` alone, so no branch can change the workflow and reach it.
8. Merge rule (founder decision, 2026-12-15, unchanged): the merge stage lands a change only when no changed file is covered by `.github/CODEOWNERS` on `main`. One exception: when `docs/product/tasks.yaml` changes only the task's own `status`, that file and the two files generated from it (`docs/product/TASKS.md`, `docs/process/current-status.md`, proven current by G-064) do not count. Anything else opens `founder_merge`: the founder approves by merging on GitHub, or asks for changes with a change request on the head commit. `.github/CODEOWNERS` covers money, sign-in, security, ADRs, migrations, module specs, and every file that defines a check. Gate G-069 fails if check code, root configuration, the gate catalogue, the Definition of Done or an instruction file is not covered.
9. No agent merges, approves, starts the merge or answers the founder's gates. The agent guard refuses:
   - every agent `gh pr merge`, `gh pr review --approve`, the merge API calls, and any review API call that is not literally a comment or a change request;
   - `gh workflow run` and the workflow dispatch API, which start the merge;
   - `pnpm factory approve|revise`, which answer `founder_plan`;
   - the known ways to print or change the GitHub login.

   The guard is a guardrail on an agent's own commands; the boundary is items 6 and 7.
10. `tools/factory/validate.mjs` checks every factory file against the schemas, the spec's semantic rules, the `x-local` keys and the pipeline above (gate G-067); G-068 deletes each rule's report in turn and requires a test assertion to fail. `tests/factory/runtime.test.mjs` runs the runtime's acceptance cases with stub harnesses (gate G-070). `ajv` and `yaml` are dev dependencies for them (founder approvals, 2026-12-15 and 2026-12-16).

## Consequences
- The pipeline, its stages, its gates and the merge rule are files that a tool checks, not prose. A worker prompt is the one place a role's instructions live.
- Skills stay in `.claude/skills`, mirrored to `.agents/skills`. `factory.yaml` points at them under `x-local`, so there is one copy.
- The founder logs their own account out of `gh` on the machine where the factory runs (`gh auth logout --hostname github.com --user <login>`) and approves and merges on GitHub instead. The founder creates a fine-grained token limited to this repository, with pull-request and contents write access, and stores it as the `factory-merge` environment's secret. Until then the workflow refuses and the run waits at `merge`.
- GitHub records each factory merge as the founder's approval; the approval names the reviewed commit and says no human read the diff.
- Residual risk: the agent account's own token is reachable by agent programs on Windows, for the same reason as above. With it an agent program could push, or post a verdict comment and dispatch the merge itself, so a change outside the code-owned paths could land with every check green but without the factory's review. Code-owned paths, which include every check, still need the founder. Removing this risk needs agents to run as a separate Windows user with no stored token; that is the revisit trigger below.
- Spec features this runtime does not run (webhooks, benchmarks, factory or worker-scoped skills) are rejected by the validator, as the spec requires of a runtime that cannot enforce them.

## Revisit trigger
A new spec version, a harness that cannot run headless, a merge the founder would not have approved, or a factory merge of unreviewed code. Any of these moves agents to a separate operating-system user.
