---
name: refactoring
description: Use when restructuring existing code without changing what it does, such as renaming, extracting or inlining a function, moving code between files or layers, replacing a primitive or a status switch, changing a function signature or a facade other modules call; when code smells (long parameter lists, flag arguments, duplication, feature envy); or when tempted to optimise code for speed.
---

# Refactoring

Refactoring changes the structure of code without changing what it does, in small steps that each keep it working. A big rewrite that "should behave the same" is not a refactoring. Source: Fowler, Refactoring (2nd edition), chapters 1 to 11.

## Tests first, then small steps

- **Pin the behaviour.** Before changing structure, make sure tests cover what the code does. Where they don't, write characterization tests that record current behaviour (`unit-test-design`, `integration-testing`). (R-REF-005)
- **A refactoring never changes a test's expectation.** If one must change, you're changing behaviour: stop, and make it a separate, reviewed change. (R-REF-005)
- **Small named steps, green after each.** (R-REF-006)
- **Separate pull request.** A refactoring ships on its own, type `refactor` (`tidying`).

## The moves we use most

| Move | Typical use here |
|---|---|
| Rename (variable, function, field) | When the name doesn't match the glossary (`naming-and-obviousness`) |
| Change function declaration | Adding or removing a parameter. For a published one, use the migration form below |
| Extract or inline function | Extract to name a concept; inline a shallow pass-through |
| Replace primitive with object | `string` phone or `number` amount becomes `PhoneNumber` or `Money` (`domain-primitives`) |
| Introduce parameter object | Five loose arguments become one named command |
| Split phase | Parse and validate, then compute, then persist: pure core, I/O at the edges (`testable-design`) |
| Move function | Logic that envies another module's data moves behind that module's facade |
| Replace conditional with polymorphism, or a table | Repeated `switch (status)` becomes the state object (`entity-integrity`) |
| Separate query from modifier | A function that returns a value and also changes state is split in two |
| Remove flag argument | `cancel(order, true)` becomes `cancelByCustomer` and `cancelByStaff` |
| Replace loop with pipeline | When it reads better; not on hot paths without measuring |

## Extract for meaning, not length

Fowler favours many small functions. Ousterhout wins here: a function earns its place when it names a concept or hides a decision behind an interface simpler than its body. Don't split a function only to make it short. Inline a function whose name says no more than its one line of code. (R-REF-007)

## Smells and our fixes

(R-REF-008)
- **Primitive obsession or data clumps** (`amountMinor` + `currency` passed separately): a domain primitive.
- **The same `switch` on a status in several places:** one state object.
- **Long parameter list or flag arguments:** a named command, or separate functions.
- **Duplicated code:** merge it only when it is the same knowledge. Code that merely looks alike may change for different reasons.
- **Feature envy, insider trading** (one module reaching into another's data): move the function behind the owner's facade.
- **Speculative generality** (hooks, parameters or layers for a stage not yet planned): delete it.
- **Comments covering confusing code:** rename and restructure until the comment isn't needed, or explain the why (`interface-comments`).

## Published interfaces change by expand and contract

A facade another module calls, a Zod contract, an event, a job payload or a table is published. Never rename or reshape it in place. Add the new form, move every caller, and remove the old one in a later release. Use the migration form of "change function declaration": the old function calls the new one until no caller is left. (R-REF-009) Fields and payloads: `schema-evolution`. Tables: MIGRATIONS.md.

## Performance

Refactor for clarity first. Optimise only after a measurement (a profile, a query plan, a load test) shows where the time goes. Record the measurement before and after in the PR, with commit type `perf`. (R-REF-010)

## By stage

Your stage is the task's `stage`, never later than `CURRENT_STAGE` in docs/STAGES.md. Apply every row up to it. A later row only tells you what to keep compatible; build nothing from it.

| Stage | What applies |
|---|---|
| [0] | Imported storefront code is refactored only under characterization tests and after the audit (T0-001). Facades are young, but anything another module calls still changes by expand and contract. |
| [A] | Production code: every refactoring is covered by tests and deploys beside the previous version (`production-readiness`). Facade and contract changes use the migration form across releases. |
| [B] | Mobile apps make contracts permanent for months, so refactor behind the contract, never through it. Money code (ledger, stored value, payouts) is refactored only in its own pull request with founder review. |
| [C] | Growing modules may need split phase and move function to keep facades deep. Re-check the smells at each stage gate. |
| [D] | Extraction is a refactoring at module scale: the facade becomes the service API, and callers move by expand and contract. |

## Project binding

- Commit types `refactor` and `perf`, squash merge and review rules: [ENGINEERING_WORKFLOW.md](../../../docs/process/ENGINEERING_WORKFLOW.md) §3 and §4. Founder review on money, auth, privacy, migrations and fiscal paths applies to refactorings too.
- Migrations and expand and contract: [MIGRATIONS.md](../../../docs/architecture/MIGRATIONS.md). Contract evolution: [API_GUIDELINES.md](../../../docs/api/API_GUIDELINES.md).
- Test safety nets: `unit-test-design` and `integration-testing`; for code without tests, `characterization-tests` and `legacy-code`. When and how much to change: `tidying`. Design judgement: `module-design` and `design-review`.
