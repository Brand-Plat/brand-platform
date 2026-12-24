---
name: design-review
description: Use when reviewing a diff, pull request or plan for design quality rather than correctness, when asked whether code is too complex, or when judging if a change added complexity, special cases or workarounds; also at the review stage of the factory.
---

# Design review

Complexity is anything that makes the system hard to understand or change. It rarely arrives in one big mistake. It builds up one reasonable-looking special case at a time, so review each diff for it. Source: Ousterhout chapters 2, 3 and 16, and the book's summary of red flags.

## Name the symptom

Every design finding names one of these symptoms. (R-DESIGN-016)

| Symptom | Ask of the diff |
|---|---|
| Change amplification | Would one likely change (a new payment state, a new size, a renamed field) need edits in many places? |
| Cognitive load | How much must a reader hold in their head to change this safely? |
| Unknown unknowns | Is there something a later change must also touch, that nothing in the code points to? This is the worst one. |

The usual causes are dependencies (code that cannot be understood alone) and obscurity (important information that is not visible).

## Walk the red flags

Check each and record which you checked. Each red flag points to the skill that fixes it.

| Red flag | What it looks like | Rule |
|---|---|---|
| Shallow module | Facade about as complex as the code behind it; many tiny wrappers | R-DESIGN-001 (`module-design`) |
| Information leakage | One decision (format, rule, provider field) appears in two modules | R-DESIGN-002 |
| Temporal decomposition | Modules split by step order, sharing knowledge | R-DESIGN-002 |
| Overexposure | Callers must pass options only rare callers need | R-DESIGN-003 |
| Pass-through method | Function forwards to one with nearly the same signature | R-DESIGN-004 |
| Special-general mixture | A general mechanism knows about one caller | R-DESIGN-006 |
| Conjoined methods | Two functions only make sense read together | R-DESIGN-006 |
| Repetition | The same non-trivial code in several places | R-DESIGN-002 |
| Hidden failure | A catch, default or fallback that hides money, stock or fiscal state | R-DESIGN-008 (`error-design`) |
| Comment repeats code, or implementation in interface comment | | R-DESIGN-012, R-DESIGN-011 (`interface-comments`) |
| Vague or hard-to-pick name | | R-DESIGN-013 (`naming-and-obviousness`) |
| Nonobvious code | First reading gets it wrong | R-DESIGN-014 |
| Tactical patch | A flag, `if (special)` or workaround where the design should have changed | R-DESIGN-015 |

## Tactical patches and scope

The question for every change is whether the code now looks as if it had been designed with this change in mind. (R-DESIGN-015) A diff that bolts a special case onto a design that no longer fits is a should-fix. Two outcomes are correct:

- the builder reshaped the code inside the plan's files, or
- the reshaping was outside the plan's scope, the builder kept the change minimal, and proposed a task for the reshape.

Do not ask the builder to widen the change beyond the plan; ask for the task instead. Do not ask for abstractions a later stage might need; that is speculative (AGENTS.md).

## Severity

- **Should-fix:** the diff breaks an R-DESIGN rule, or makes a change already named in the backlog or spec harder. (R-DESIGN-016)
- **Nit:** taste, or a minor improvement with no rule behind it. A nit never blocks.
- **Blocker:** only when a design problem also breaks a correctness, security or AGENTS.md rule, for example a hidden payment failure.

Write each finding with its file and line, its symptom, its red flag, and the change you suggest. Example: "Change amplification, information leakage: the provider's status strings are parsed in both `payments/infra` and `orders/domain`; map them once in the adapter."

## By stage

Your stage is the task's `stage`, never later than `CURRENT_STAGE` in docs/STAGES.md. Apply every row up to it. A later row only tells you what to keep compatible; build nothing from it.

| Stage | What applies |
|---|---|
| [0] | Walk the red flags and answer the checklist of every rule in the register whose area the diff touches and whose stage is the task's stage or earlier (the same rule as the reviewer worker). For data access, the data skills (`transactions-and-concurrency`, `idempotent-effects`, `schema-evolution`, `derived-data`) list the failures to look for. |
| [A] | Add the replica and failover checks (`replication-and-failover`). Before the stage gate, review the load-test and failure-injection results for design causes, not only pass or fail. |
| [B] | Add the mobile app compatibility check from `schema-evolution`. |
| [C] | Add the check for moving derived data to a new store, from `derived-data`. |

## Project binding

- Output format, severities and the verdict line are fixed by [factory/stages/review.md](../../../factory/stages/review.md) and the reviewer's rules in [factory/workers/reviewer/worker.md](../../../factory/workers/reviewer/worker.md). Any should-fix means CHANGES REQUESTED, which is why the severity rules above are strict.
- Correctness, tests and the Definition of Done come first ([DEFINITION_OF_DONE.md](../../../docs/testing/DEFINITION_OF_DONE.md)). Design review adds to them; it never replaces them.
- Boundary rules a tool enforces are gate findings, not design opinions: [ARCHITECTURE.md](../../../docs/architecture/ARCHITECTURE.md). G-015 (`pnpm test:arch`) checks module facades and declarations named for VAT. It cannot see VAT computed under another name, or money types, so check those by hand. Report any breach as a blocker, and one the gate should have caught as a broken gate too.
- Every review-enforced rule in [rule-register.md](../../../docs/process/rule-register.md) carries a checklist question; in a factory run, the runtime passes the questions for the task's stage and earlier as the review checklist. Answer the questions of every rule whose area the diff touches and whose stage is the task's stage or earlier, and record each answer in the review.
- For tests in the diff, use `test-audit-refactor`.
