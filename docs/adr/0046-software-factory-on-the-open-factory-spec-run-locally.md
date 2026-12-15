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
3. The blueprint is the only pipeline: `plan → implement → verify → audit-tests → review → e2e → merge → handoff`. `verify` is deterministic: it runs the `hook` and `pr` gates from `docs/testing/quality-gates.yaml` directly and reads exit codes, before any agent reviews the diff. A failure at `verify`, `audit-tests`, `review` or `e2e` returns the task to `implement`; after three returns the foreman stops and asks the founder.
4. A review approves one exact commit. The merger lands only that commit, and only when every required check on it is green.
5. Merge rule (founder decision, 2026-12-15): the merger approves and merges on the founder's account when no changed file is covered by `.github/CODEOWNERS`. A change to any covered path, which includes money, sign-in, security, ADRs, migrations, tooling and the factory itself, waits for the founder's approval.
6. `tools/factory/validate.mjs` checks every factory file against the schemas and the spec's semantic rules, and gate G-067 runs it on every pull request. `ajv` and `yaml` are added as dev dependencies for it (founder approval, 2026-12-15).

## Consequences
- The pipeline, its stages, its gates and the merge rule are files that a tool checks, not prose. A worker prompt is the one place a role's instructions live.
- Skills stay in `.claude/skills`, mirrored to `.agents/skills` (T0-027). `factory.yaml` points at them under `x-local`, so there is one copy.
- The spec has no conformance suite; the validator is checked by its own tests, each of which breaks one rule.
- The merger approves on the founder's account. GitHub records it as the founder's approval, so every such approval names the factory run and the reviewed commit, and says no human read the diff.

## Revisit trigger
A new spec version, a harness that cannot run hooks, or a merge the founder would not have approved.
