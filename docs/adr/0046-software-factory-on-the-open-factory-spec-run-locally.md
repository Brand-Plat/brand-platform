# ADR-0046: Software factory on the Open Factory Spec, run locally

Status: Accepted
Stage: 0
Date: 2026-12-15
Owner: Repository owner
Supersedes: None
Superseded by: None
RFC/Issue: T0-094

## Context
Agents build this platform. The order they work in (plan, build, check, review, merge) was written only in prose (`docs/process/AGENT_OPERATING_MANUAL.md`, `docs/process/ENGINEERING_WORKFLOW.md`), so nothing made an agent follow it. The Definition of Done was a checklist that no tool checked, and the reviewer's approval was bound to a commit by hand.

The Open Factory Spec v0.2.0 (MIT, Warp, commit `b1eb020`) defines a repository file format for a software factory: workers, a blueprint of stages with human gates, automations, runners and scorers, with JSON Schemas for each file. It defines the format only. Its one runtime is Warp's hosted product, and the founder decided not to use it: the factory runs locally through Claude Code, Codex and Antigravity, with git hooks and GitHub Actions for the deterministic work.

## Decision
1. The factory is the directory `factory/`, laid out as the spec's section 2 requires. `factory/schemas/0.2.0/` holds the spec's schemas unchanged, with its licence and source commit.
2. The repository is its own runtime. Settings the spec does not cover go under `x-local` keys, which the spec allows for extensions, and `factory/schemas/x-local.schema.json` defines them. The supported hook formats are `claude-code` (`.claude/settings.json`), `codex` (`.codex/hooks.json`) and `antigravity` (`.agents/hooks.json`); all three call the existing agent guard.
3. The blueprint is the only pipeline: `plan → implement → verify → publish → audit-tests → review → e2e → merge → handoff`. The validator requires this order, so it cannot drift.
4. `verify`, `publish`, `merge` and `handoff` are deterministic: the runtime's own code runs them and records their outcome, and no agent decides it. `verify` runs, on the head commit and before any agent sees the diff, every gate in `docs/testing/quality-gates.yaml` with `when: pr`, `status: exists` and a CI job in `tools-gate`, `docs-gate` or `workspace-gate`. `publish` pushes the branch, opens or updates the pull request from the agent account and waits for every required check. Every failure, at any stage, returns the task to `implement`; after three returns the foreman stops and asks the founder.
5. A review approves one exact commit. The merge stage lands only that commit, with `--match-head-commit`, and only when every required check on it passed.
6. Merge rule (founder decision, 2026-12-15): the merge stage approves and squash-merges on the founder's account when no changed file is covered by `.github/CODEOWNERS` and `docs/product/tasks.yaml` changes only the task's own `status`. Anything else waits for the founder's approval. `.github/CODEOWNERS` covers money, sign-in, security, ADRs, migrations, and everything that defines the checks: tooling, the gate catalogue, lint and type configs, the lockfile, the factory, its tests, and the agents' instructions and skills. So the merge stage can never land a change that weakens its own checks.
7. No agent merges. The agent guard keeps refusing `gh pr merge` and the merge API calls to every agent; only the merge stage's code, which is not an agent, holds the founder's GitHub session for this.
8. `tools/factory/validate.mjs` checks every factory file against the schemas, the spec's semantic rules, the `x-local` keys and the pipeline above; gate G-067 runs it on every pull request. Gate G-068 (`tools/factory/mutate.mjs`) removes each of its rules in turn and requires a test to fail. `ajv` and `yaml` are dev dependencies for it (founder approval, 2026-12-15; `yaml` has one maintainer, see `docs/architecture/DEPENDENCY_REGISTER.md`).

## Consequences
- The pipeline, its stages, its gates and the merge rule are files that a tool checks, not prose. A worker prompt is the one place a role's instructions live.
- Skills stay in `.claude/skills`, mirrored to `.agents/skills` (T0-027). `factory.yaml` points at them under `x-local`, so there is one copy.
- The spec has no conformance suite. The validator is checked by its own tests, and G-068 proves each rule has one.
- The merge stage approves on the founder's account. GitHub records it as the founder's approval, so every such approval names the factory run and the reviewed commit, and says no human read the diff.
- Residual risk: the merge stage runs with the founder's `gh` session on this machine. A bug in the runtime, or a process that takes over that session, could approve as the founder. The limits are the ruleset (required checks, one approval, code-owner review on covered paths, no bypass), the narrow merge rule above, and the guard on every agent. The runtime (T0-095) runs the merge stage only from its own code and logs every call it makes.
- Spec features this runtime does not run (webhooks, benchmarks, factory or worker-scoped skills) are rejected by the validator, as the spec requires of a runtime that cannot enforce them.

## Revisit trigger
A new spec version, a harness that cannot run hooks, or a merge the founder would not have approved.
