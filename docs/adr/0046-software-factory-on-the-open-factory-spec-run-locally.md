# ADR-0046: Software factory on the Open Factory Spec, run locally

Status: Superseded
Stage: 0
Date: 2026-12-15
Owner: Repository owner
Supersedes: None
Superseded by: ADR-0047
RFC/Issue: T0-094

## Context
Agents build this platform. The order they work in (plan, build, check, review, merge) was written only in prose (`docs/process/AGENT_OPERATING_MANUAL.md`, `docs/process/ENGINEERING_WORKFLOW.md`), so nothing made an agent follow it. The Definition of Done was a checklist that no tool checked, and the reviewer's approval was bound to a commit by hand.

The Open Factory Spec v0.2.0 (MIT, Warp, commit `b1eb020`) defines a repository file format for a software factory: workers, a blueprint of stages with human gates, automations, runners and scorers, with JSON Schemas for each file. It defines the format only. Warp's hosted product is the only runtime published for it, and the founder decided not to use it: the factory runs locally through Claude Code, Codex and Antigravity, with git hooks and GitHub Actions for the deterministic work.

## Decision
1. The factory is the directory `factory/`, laid out as the spec's section 2 requires. `factory/schemas/0.2.0/` holds the spec's schemas unchanged, with its licence and source commit.
2. The repository is its own runtime. Settings the spec does not cover go under `x-local` keys, which the spec allows for extensions, and `factory/schemas/x-local.schema.json` defines them. The supported hook formats are `claude-code` (`.claude/settings.json`), `codex` (`.codex/hooks.json`) and `antigravity` (`.agents/hooks.json`); all three call the existing agent guard.
3. The blueprint is the only pipeline: `plan → implement → verify → publish → audit-tests → review → e2e → merge → handoff`. The validator requires this order, so it cannot drift.
4. `verify`, `publish`, `merge` and `handoff` are deterministic: the runtime's own code runs them and records their outcome, and no agent decides it. Each is one leaf stage of the foreman; `x-local.deterministic` means the runtime's code runs it, which replaces the spec's model of running a foreman stage inside the foreman's session. `verify` runs, on the head commit and before any agent sees the diff, every gate in `docs/testing/quality-gates.yaml` with `when: pr`, `status: exists` and a CI job in `tools-gate`, `docs-gate` or `workspace-gate`. `publish` pushes the branch, opens or updates the pull request from the agent account and waits for every required check. Every failure, at any stage, returns the task to `implement`; after three returns the foreman stops and asks the founder.
5. A review approves one exact commit. The merge stage lands only that commit, with `--match-head-commit`, and only when every required check on it passed.
6. Merge rule (founder decision, 2026-12-15): the merge stage approves and squash-merges on the founder's account when no changed file is covered by `.github/CODEOWNERS`. One exception: when `docs/product/tasks.yaml` changes only the task's own `status`, that file and the two files generated from it (`docs/product/TASKS.md`, `docs/process/current-status.md`, proven current by G-064) do not count. Anything else waits for the founder's approval. `.github/CODEOWNERS` covers money, sign-in, security, ADRs, migrations, module specs, and every file that defines a check: tooling, all tests under `tests/`, the gate catalogue, lint, type and secret-scan configs, the lockfile, the factory, and the agents' instructions and skills. Gate G-069 (`tools/check_codeowners_gates.py`) fails if any check code (under `tools/`, `tests/`, `.github/`, `.githooks/`, `packages/config-ts/` or `factory/`), any root configuration file, the gate catalogue, the Definition of Done or an instruction file is not covered. So the merge stage cannot land a change that weakens a check without the founder.
7. No agent merges or approves. The agent guard refuses every agent `gh pr merge`, `gh pr review --approve`, the merge API calls, any review API call that is not literally a comment or a change request, and the known ways to print or change the GitHub login: `gh auth token`, `switch`, `login`, `refresh`, `git-credential`, `gh auth status --show-token`, `gh config get` of a token, `gh alias set`, and `git credential` or the credential manager asked for a secret. The guard is a guardrail on an agent's own commands, not the boundary; the boundary is the credential isolation T0-095 must build. Only the merge stage's code, which is not an agent, uses the founder's GitHub session for this.
8. `tools/factory/validate.mjs` checks every factory file against the schemas, the spec's semantic rules, the `x-local` keys and the pipeline above; gate G-067 runs it on every pull request. Gate G-068 (`tools/factory/mutate.mjs`) deletes each rule's report in turn and requires a test assertion to fail; it does not try weakened conditions. `ajv` and `yaml` are dev dependencies for it (founder approval, 2026-12-15; `yaml` has one maintainer, see `docs/architecture/DEPENDENCY_REGISTER.md`).

## Consequences
- The pipeline, its stages, its gates and the merge rule are files that a tool checks, not prose. A worker prompt is the one place a role's instructions live.
- Skills stay in `.claude/skills`, mirrored to `.agents/skills` (T0-027). `factory.yaml` points at them under `x-local`, so there is one copy.
- The spec has no conformance suite. The validator is checked by its own tests, and G-068 proves each rule has one.
- The merge stage approves on the founder's account. GitHub records it as the founder's approval, so every such approval names the factory run and the reviewed commit, and says no human read the diff.
- Residual risk: the merge stage uses the founder's `gh` login on this machine, and that login is the code owner, so code-owner review does not limit it. A bug in the runtime, or any process running as the same Windows user, could approve as the founder, covered paths included. The guard stops an agent's own commands, not a program an agent starts. The limits today are the ruleset (required checks green, an approval, no bypass), the narrow merge rule, and the guard. T0-095 must keep the founder credential where agents cannot read it, for example a fine-grained token readable only by the runtime or a separate Windows user for agents, and must log every call the merge stage makes.
- Spec features this runtime does not run (webhooks, benchmarks, factory or worker-scoped skills) are rejected by the validator, as the spec requires of a runtime that cannot enforce them.

## Revisit trigger
A new spec version, a harness that cannot run hooks, or a merge the founder would not have approved.
