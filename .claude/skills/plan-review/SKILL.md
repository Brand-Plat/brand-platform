---
name: plan-review
description: Use when a plan, design note, spec change or ADR draft is finished and before it goes to the founder_plan gate or the founder, when asked to review a plan with fresh eyes, or when answering findings on a plan; checks the document itself, not code.
---

# Plan review

The planner and the founder both read a plan with the whole conversation in their heads, so they see what it means rather than what it says. A reader with no history finds the term never defined, the decision left to the implementer, and the proof command that does not build the part being changed. Catching that before code is written saves a full implement-review loop. Source: adapted from Google's elephant-goldfish-model (Apache-2.0): design with context, review with readers who have none.

## Two fresh readers

Neither reader saw the planning conversation (R-PLAN-001):

| Reader | Reads | Looks for |
|---|---|---|
| **Plan only** | `plan.md` and nothing else | terms, ids and acronyms used before they are defined; assumptions the plan never states; criteria that are not observable; steps that only make sense if you already know the answer |
| **Plan with the code** | `plan.md`, the task row, every document it cites, the files it lists | a `proof` that would not catch the change (the command does not build or run the changed part, the test name does not exist); files the change must touch that `files` omits; decisions left to the implementer; something already built that the plan rebuilds; scope beyond the task |

For a design with a facade, contract, table or event, the second reader also checks that `design-it-twice` recorded two options and why one won.

## Findings and answers

A finding names the plan line, what a reader cannot tell or what would go wrong, and the document or file that settles it (R-PLAN-002). The planner answers each one in the plan itself: a sharper criterion, an added file, a stated assumption, or an entry in `openQuestions`, which stops the plan at founder_plan. An answer given only in conversation is lost to the next reader, so it does not count. A reader who finds nothing says so; that is a valid result.

## By stage

Your stage is the task's `stage`, never later than `CURRENT_STAGE` in docs/STAGES.md. Apply every row up to it. A later row only tells you what to keep compatible; build nothing from it.

| Stage | What applies |
|---|---|
| [0] | The factory's `plan-review` stage reviews every plan before founder_plan: one fresh session on another provider's model reads the plan alone first and then with the code (FD-024, R-PLAN-001, R-PLAN-002). Interactive plans can use two subagents the same way. |
| [A] | Plans that touch production data or operations get a third question from the second reader: what happens during the deploy and on rollback (`production-readiness`). |
| [B] | Plans for mobile name the oldest app version they must keep working with. |
| [C] | Plans for derived data name the rebuild and reconciliation. |
| [D] | Plans for service extraction name the network failure of every step that was local. |
| [E] | Plans touching the offshore tier name what data crosses B9. |

## Project binding

- What the stage checks, and what sends a plan back: [plan-review.md](../../../factory/stages/plan-review.md). Plan format and gate: [plan.md](../../../factory/stages/plan.md), the founder_plan gate in [factory.yaml](../../../factory/factory.yaml). Planner instructions: [planner worker](../../../factory/workers/planner/worker.md).
- Choosing between designs: `design-it-twice`. Reviewing the code later: `design-review`, `blast-radius`.
