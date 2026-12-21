---
name: mistake-proofing
description: Use when the founder or a reviewer corrects the same kind of mistake again, when a rule is about to be written into AGENTS.md, a skill, a worker or stage file, when a review finding repeats across pull requests, or when trimming agent-facing instructions; decides whether the lesson becomes structure, a type, a lint, a test or prose.
---

# Mistake-proofing

Every contributor here is an agent that sees only the files it opened, copies the nearest example and takes the shortest path that passes. A rule it never reads changes nothing, and a rule it reads can still lose to the nearest example. So a repeated mistake is fixed by making it impossible or loud, and prose is the last resort. Source: adapted from Lauren Tan's pstack (cursor/plugins, MIT), skills correct, no-prose and principle-encode-lessons-in-structure, and Matt Pocock's writing-for-agents (MIT).

## Count it first

A mistake class counts once it has happened twice: two review findings, a founder correction plus a finding, a revert. Collect the evidence (commits, findings in run records, VERIFICATION_LOG.md entries) before choosing a fix. `fitness-functions` (R-EVO-003) says when a review rule becomes a gate task; this skill says how to build the fix.

## Fix it at the highest level that works

Try each level in order and stop at the first one that works. (R-PROOF-001)

| Level | What it looks like here |
|---|---|
| 1. Structure | One owner and one supported way: only the module's `index.ts` facade is importable, all money arithmetic in `packages/domain-et` (MONEY_AND_ROUNDING.md), one generated client from `packages/contracts`. Delete the old way and dead code an agent would copy. |
| 2. Types | Make the bad state unrepresentable: a branded `OfferId` that a `ProductId` can't be passed for, a `Money` type instead of `number`, a discriminated union per state. See `domain-primitives`. |
| 3. Lint or check | When bad code still compiles: a Biome or typescript-eslint rule, a dependency-cruiser rule, a `tools/check_*.py` check, a test-quality rule (TQ). Its error names the fix ("round with the helper in packages/domain-et, not Math.round"). If the pattern is already common, fail only on additions. |
| 4. Test | A behaviour test that fails when the mistake comes back. |
| 5. Prose | Only for a judgement call no tool can make: a rule in the rule register with a review checklist question, taught by a skill. |

Report which level you picked and why each higher level did not work.

## Prove the check on the real mistake

The check's failing fixture is the actual past instance: the commit, the finding's code, the corrected line. It fails there, then passes on the fixed code. A fixture invented to match the check proves only that the check matches its own fixture. (R-PROOF-002) The check's message, and its gate's `fix` (R-PROOF-004), name the change that removes the cause, so the agent that trips it fixes the code instead of working around the check. Suppressions already need a written reason (G-005, `tools/check-hygiene.mjs`); a check that needs many suppressions on day one is aimed at the wrong level.

## Prune the prose the check replaced

When a check lands, the prose that taught the same rule shrinks to a pointer: the rule register row moves from `review` to `gate`, and the skill says "enforced by G-NNN" instead of restating it. Always-loaded files (root and module AGENTS.md, skill descriptions) keep only what no check can catch, because every line there costs attention on every task. (R-PROOF-003)

When writing what remains:
- State the target behaviour positively; a prohibition puts the wrong pattern in front of the reader.
- One home per fact: link to the doc that owns it rather than copying it.
- A description names the situations that should trigger it, one per distinct case, with the leading word first.

## By stage

Your stage is the task's `stage`, never later than `CURRENT_STAGE` in docs/STAGES.md. Apply every row up to it. A later row only tells you what to keep compatible; build nothing from it.

| Stage | What applies |
|---|---|
| [0] | The factory's repeated findings (T0-116 tracks them by rule) feed this skill. Review-only rules with a mechanical core become lint tasks (T0-121). Every new check carries a fixture from a real past mistake (R-PROOF-001 to R-PROOF-003). |
| [A] | Production incidents join the evidence: a postmortem action item that is a rule is fixed at the highest level that works, never only added to a runbook. |
| [B] | Mobile and the second payment provider: mistakes that repeat across clients become shared types in `packages/contracts` or shared adapters, not per-client notes. |
| [C] | Data pipelines: repeated schema or event mistakes become contract and event checks (G-019 and the event schema checks). |
| [D] | Service extraction: boundary mistakes become cross-service contract tests. |
| [E] | The offshore tier: data-residency mistakes become configuration checks (CFG-006 to CFG-008). |

## Project binding

- Rules and enforcement: [rule-register.yaml](../../../docs/process/rule-register.yaml); checks: [quality-gates.yaml](../../../docs/testing/quality-gates.yaml); test-quality rules: [test-quality-rules.md](../../../docs/testing/test-quality-rules.md).
- Lint setup: ADR-0031 (Biome, typescript-eslint on money and state). Hygiene and suppressions: G-005.
- Gate catalogue and promoting review to gates: `fitness-functions`. Skill format: `tools/check_rules.py` and `tools/sync-agent-skills.mjs`.
