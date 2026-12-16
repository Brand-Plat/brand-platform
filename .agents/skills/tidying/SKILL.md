---
name: tidying
description: Use when code you are about to change is hard to read or change, when deciding whether to clean up before, after or instead of a behaviour change, when a pull request mixes cleanup with a feature or fix, when splitting work into pull requests, or when untangling a change that grew too large.
---

# Tidying

A tidying is a tiny structural change that makes the next behaviour change easier: a guard clause, deleting dead code, reordering for reading. The question is not whether to tidy, but when, how much, and kept apart from what. Source: Beck, Tidy First?, chapters 1 to 32.

## Structure and behaviour never share a change

We squash-merge, so one pull request becomes one commit. A cleanup mixed into a feature disappears into it: the reviewer can't tell which lines change behaviour. (R-REF-001)
- **Structure-only change:** its own pull request, type `refactor`, with no test expectation changed. If a test has to change, it isn't structure-only.
- **Feature or fix pull request:** may tidy only code it then changes. Name those tidyings in the PR body ("Tidied first: guard clauses in `reserveStock`, removed dead `legacyPrice` branch").
- The storefront import (T0-017) is the worked example: copy, then format, then rename, each a separate pull request, with the format and rename commits listed in `.git-blame-ignore-revs`.

## First, after, later or never

(R-REF-002)

| When | Do it if | Here |
|---|---|---|
| First | It makes this task's change easier, and it's small next to the change | Normalise two handlers before adding a third; extract the reservation check you're about to extend |
| After | The change showed a better structure, and the area will change again soon | Right after a feature lands, while the context is fresh, if the next task touches the same code |
| Later | It's bigger than the change it serves | A task in `docs/product/tasks.yaml`, never a quiet extra in someone else's PR |
| Never | The code won't change again | Leave it, even if it's ugly |

Never tidy code the task does not touch.

## The tidyings

Guard clauses. Delete dead code. Make similar code identical and different code clearly different. A new interface with the old implementation behind it. Reading order. Cohesion order (put things that change together next to each other). Move a declaration next to its initialisation. Explaining variables and constants. Explicit parameters. Chunk statements with a blank line. Extract a helper, when it names a concept (`refactoring`, Ousterhout wins). Put scattered pieces into one pile before re-splitting them. Explaining comments, and delete redundant ones (`interface-comments`).

## Small, reversible, and stop in time

- One kind of tidying per step, with tests green after each. From the outside it looks like running; it's many tiny steps. (R-REF-003)
- Tidyings lead to more tidyings. Stop when the next one no longer serves the behaviour change. (R-REF-003)
- Most structure changes are cheap to reverse; behaviour changes in production, and decisions on published interfaces, are not. Spend care accordingly.

## Coupling decides what's worth it

Two pieces of code are coupled with respect to a particular change if that change forces both to change. When the next known change would force edits in many places, restructure so they change together. Coupling for a change nobody plans costs nothing; don't decouple for it. This matches the project's rule against building for a later stage (`module-design`). (R-REF-004)

## By stage

Your stage is the task's `stage`, never later than `CURRENT_STAGE` in docs/STAGES.md. Apply every row up to it. A later row only tells you what to keep compatible; build nothing from it.

| Stage | What applies |
|---|---|
| [0] | Most code is new, so tidy after more than first. The storefront import (T0-017) as separate copy, format and rename pull requests. Tidyings in the imported code wait for the audit (T0-001) and for a task that changes that code. |
| [A] | The first features land on real modules. Tidy first where a Stage A change touches Stage 0 code. Structure-only pull requests stay small, because branches live at most three working days. |
| [B] | Mobile and money depth arrive. Tidy before extending checkout, refunds or ledger code, never in the same pull request as the money change. |
| [C] | Tidy toward cohesion as new modules (reviews, social, fit) settle. Bigger restructures are tasks of their own. |
| [D] | Before extracting a service, tidy so the module's facade is its only door (`context-integration`). |

## Project binding

- Squash merge, branch naming, branch age and commit types: [ENGINEERING_WORKFLOW.md](../../../docs/process/ENGINEERING_WORKFLOW.md) §2 and §3. Every change names a task.
- Storefront import order and `.git-blame-ignore-revs`: ENGINEERING_WORKFLOW.md §2 and task T0-017.
- Bigger structural moves: `refactoring`. Whether the result is a good design: `module-design` and `design-review`.
