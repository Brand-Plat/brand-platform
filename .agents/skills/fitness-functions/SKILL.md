---
name: fitness-functions
description: Use when deciding how to enforce or prove an architectural rule automatically (module boundaries, compatibility, performance, recovery, security); when adding or changing a gate in the quality-gate catalogue, an architecture test, a CI check, a threshold, exclusion or blocking setting; when writing an ADR; when a review finding keeps recurring; or when a gate fails and you are tempted to relax it.
---

# Fitness functions

A fitness function is an automated check that an architectural characteristic still holds, the way a unit test checks behaviour. Our catalogue of them is `docs/testing/quality-gates.yaml`: about 70 gates, from commit format to the 3× load test. Every agent-written change is judged by them, so they must be complete, able to fail, and honest. Source: Ford, Parsons, Kua and Sadalage, Building Evolutionary Architectures (2nd edition), chapters 2 and 4.

## Every characteristic we rely on has one

When a change introduces or relies on an architectural characteristic, make sure a gate checks it. (R-EVO-001)

| Characteristic | Gate (examples) | Kind |
|---|---|---|
| Module and layer boundaries | G-015 dependency-cruiser (`pnpm test:arch`) | atomic, triggered (pr), static |
| Contract compatibility | G-019 OpenAPI diff and breaking changes | atomic, triggered, static |
| Schema safety | G-027 migrations on an empty database plus Squawk | atomic, triggered |
| Money, stock and webhook correctness under failure | G-033 replay and failure injection | holistic, triggered |
| Capacity | G-038 load at 3× stage peak | holistic, dynamic, stageGate |
| Recoverability | G-039 restore drill | holistic, monthly and stageGate |
| Storefront speed | G-040 performance budgets | dynamic, pr |

A gate entry has a tool, a command, `when`, `blocking`, an owner task, a status, and a **proof**: the fixture or acceptance check that shows the gate can fail. A gate that has never failed against its fixture proves nothing. (R-EVO-001)

Once it exists, the entry also has a **fix**: what to change when the gate fails, aimed at the cause ("move the code to the module that owns it"), never at the gate. The agent that broke it reads this line next to the failure. (R-PROOF-004)

## Decisions say how they are checked

An ADR names the gate or review checklist that enforces it, or says why it can't be automated. ADRs already end with a "Revisit trigger"; the check is how we know the decision still holds until then. (R-EVO-002)

## Promote review to automation

Review is for judgement. When the same rule is broken in review again and again, or a finding names something a tool could detect (an import across modules, a missing `Idempotency-Key`, a metric label with an id), add a task to build the gate. Then retire the review question for it, or keep it only as a backstop. (R-EVO-003) The rule register shows which rules are review-enforced today.

## Never weaken a gate to merge

A failing gate is fixed in the code. Lowering a threshold, widening an exclusion, or making a gate non-blocking is its own pull request, code-owned, with a written reason, never part of the change it would let through. The agent guard (G-061) blocks the bypass commands, and this rule covers the rest. (R-EVO-004)

## Holistic checks leave evidence

Load, restore, failure injection, performance budgets and the penetration test run on their declared triggers. Each run records its result in `docs/testing/VERIFICATION_LOG.md` or a drill report. A stage gate cites those records. A gate whose last run nobody can show is not evidence. (R-EVO-005)

## By stage

Your stage is the task's `stage`, never later than `CURRENT_STAGE` in docs/STAGES.md. Apply every row up to it. A later row only tells you what to keep compatible; build nothing from it.

| Stage | What applies |
|---|---|
| [0] | Most gates are `planned`, and their owner tasks build them with proof fixtures (T0-010, T0-011, T0-003, T0-004 and others). The rule register gate (G-059) and the agent guard (G-061) exist. New ADRs name their checks. |
| [A] | Holistic gates become real at the A exit gate: load at 3×, restore drill, failure injection, penetration test and performance budgets, each with a recorded run (R-EVO-005). Review findings from the first production months are promoted to gates. |
| [B] | Mobile end-to-end and minimum-version checks, HA failover drills and second-provider contract tests join the catalogue as gates. |
| [C] | Data pipelines get fitness functions: change data capture matching PostgreSQL counts (ANL-008), and freshness of derived data. |
| [D] | Each extracted service gets its own boundary, contract and SLO gates. Cross-service contract tests replace in-process boundary checks. |
| [E] | Switchover drill and public-tier checks (CFG-006 to CFG-008) as stageGate fitness functions. |

## Project binding

- The catalogue and its fields: [quality-gates.yaml](../../../docs/testing/quality-gates.yaml) (generates QUALITY_GATES.md through `python3 -I tools/check_gates.py --write`). Gate code under `tools/` and `.github/` is founder-owned (CODEOWNERS).
- Code-quality gates for agent-written code: ADR-0033. Rules and their checklists: [rule-register.yaml](../../../docs/process/rule-register.yaml). Evidence: [VERIFICATION_LOG.md](../../../docs/testing/VERIFICATION_LOG.md).
- How the system should change over time: `evolutionary-change`. Operational drills: `production-readiness`.
