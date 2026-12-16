---
name: design-it-twice
description: Use when planning a task that adds or changes a module facade, a Zod contract, an API operation, a table, an event payload, a state machine or a port/adapter interface, or when choosing between ways to structure a new feature before writing code.
---

# Design it twice

Your first design is rarely your best. Sketching a second, very different one costs minutes and shows the weaknesses of the first. Source: Ousterhout chapter 11.

## When this applies

A plan must show two designs when it adds or changes a facade, a contract, a table or an event shape. (R-DESIGN-010) Skip it for a change that keeps every interface as it is: a bug fix inside a function, a copy change, a test.

## How

1. **Sketch at least two designs that differ in kind, not detail.** Write only the few signatures, fields or states that matter, not full code. Choose designs that differ in kind: per-line or per-order operations, push or pull, one table with a status or one table per state, the caller computes or the module computes. If you think only one design is reasonable, sketch a second one anyway. Its weaknesses tell you why the first is right.
2. **Compare them for the caller first.** The deciding question is: which is easier for the code that will use it? Then ask: which interface is simpler, which is more general without being speculative (R-DESIGN-005), and which allows a simple, correct implementation.
3. **Look for a third.** If every option makes callers write glue, the interface is at the wrong level. Use the problems you found to design one that matches what callers actually do. The best answer often combines parts of two designs.
4. **Record it.** Write the designs, the comparison and the reason for the choice in the plan's prose after the front matter, and keep it short. If two designs stay equally good, say so and pick the simpler one.
5. **Do it again at the implementation level when it matters.** Do this for data structures or algorithms behind money, stock or state, judged on simplicity and correctness.

Ask of every option: would a new engineer guess how to call it correctly? Does a change the next stage is known to need fit without a breaking change?

## What it is not

- Not a design document for every task. A few lines a design is enough.
- Not a licence to build both, or to keep an option open in code. Code holds only the chosen design.
- Not a way to decide what the spec leaves unclear. If the spec does not settle a product or legal question, add a row to `docs/process/OPEN_QUESTIONS.md` and stop.

## By stage

Your stage is the task's `stage`, never later than `CURRENT_STAGE` in docs/STAGES.md. Apply every row up to it. A later row only tells you what to keep compatible; build nothing from it.

| Stage | What applies |
|---|---|
| [0] | Facades, seams, contracts, tables and event shapes of the walking skeleton. |
| [A] | Each new seam and each live adapter. |
| [B] | Second-provider routing, the reconciliation engine and the stored-value model. |
| [C] | The search engine move, the analytics pipeline and recommendations. |
| [D] | Each extraction: compare keeping the module in the monolith with extracting it, against the measured need the stage gate requires. |
| [E] | Each growth decision gets a decision record that shows the designs compared. |

## Project binding

- The plan format is [factory/stages/plan.md](../../../factory/stages/plan.md): the front matter is fixed, and the designs go in the prose after it. The planner's rules are in [factory/workers/planner/worker.md](../../../factory/workers/planner/worker.md).
- Contracts are Zod schemas in `packages/contracts` and follow [API_GUIDELINES.md](../../../docs/api/API_GUIDELINES.md). Compare designs within those guidelines; neither design may break them.
- Table designs follow [DATA_CONVENTIONS.md](../../../docs/architecture/DATA_CONVENTIONS.md) and [MIGRATIONS.md](../../../docs/architecture/MIGRATIONS.md). State shapes follow [STATE_MACHINES.md](../../../docs/architecture/STATE_MACHINES.md). Events follow [EVENTS.md](../../../docs/architecture/EVENTS.md).
- A one-way door ([PLACEHOLDERS.md](../../../docs/PLACEHOLDERS.md)) or a change that breaks a contract needs an ADR and a human. Give the founder the designs you compared; do not choose alone.
- Judge each design against `module-design`.
