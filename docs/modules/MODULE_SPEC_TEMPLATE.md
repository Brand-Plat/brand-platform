# Canonical module specification template

- **Authority:** Canonical template for `docs/modules/<module>/SPEC.md` (and corresponding `AGENTS.md` / `TESTS.md` structure).

## 1. `SPEC.md` section structure and order

Every `docs/modules/<module>/SPEC.md` MUST use the following `##` sections in exact order:

1. `# <Module display name> — specification` (H1 title)
2. `## Purpose` — Concise statement of module responsibility and boundaries.
3. `## Identifier model` *(optional)* — Allowed when a module defines cross-tier canonical identifiers (currently `catalogue/SPEC.md`).
4. `## Source of knowledge and reference study` — External reference systems, research volumes, or first-principles design basis.
5. `## Ethiopia notes` — Local tax, invoicing, currency, addressing, calendar, regulatory, and onshore data-residency constraints.
6. `## Data, events, permissions` — Structured key-value summary lines:
   - `Tables:` (required; use `(none)` when the module owns no tables; tag later-stage tables with `[B]`..`[E]`).
   - `Publishes:` and `Consumes:` (required; use `(none)` when empty).
   - `Permissions:`, `Configuration:`, and `Errors:` (required; intentional empty sets such as `(none)`, `(none: customer routes only)`, or `(customer endpoints)` are valid).
   - `Business rules:`, `Contracts:`, and `Message text:` *(optional)*.
7. `## Requirements` — Contains the canonical requirement table:
   - Header: `| ID | Stage | Requirement | Acceptance |`
   - Every requirement ID uses the module's canonical prefix (`<PREFIX>-<NNN>`) and is unique across all 32 modules.
   - Every row carries an explicit stage tag (`[0]`, `[A]`, `[B]`, `[C]`, `[D]`, or `[E]`).
   - Stage `[0]` and `[A]` requirements are implementation-ready; `[B]` is design-level; `[C]`–`[E]` are intent, constraints, and seams only.
   - Acceptance criteria state verifiable Given/When/Then outcomes; Stage `[0]` and `[A]` acceptance clauses MUST use explicit `Given <precondition>, when <action/trigger>, then <outcome>` form.
8. `## State machines` — Links to `../../architecture/STATE_MACHINES.md` or explicitly states `None ...` when the module has no stateful lifecycle beyond simple existence.
9. `## Out of scope for the current stage` — States later-stage boundaries and interface-compatibility expectations.

## 2. Corresponding `AGENTS.md` and `TESTS.md` expectations

- `AGENTS.md` (`## Invariants`, `## Layout`, `## Before coding`) is canonical for module boundaries, owned tables (`- Owns tables:`), events (`- Publishes events:`, `- Consumes events:`), permissions, config keys, errors used, and implementation guardrails.
- `TESTS.md` (`## Per-requirement tests`, `## Invariants (property or database level)`, and optional `## Stage C to E test plan`) lists the tests that must pass without duplicating requirement definitions from `SPEC.md`. Every module with Stage `[0]` or `[A]` requirements MUST include a `| Requirement | Type | Test title |` table under `## Per-requirement tests` mapping each `[0]`/`[A]` requirement ID to at least one planned test whose backtick-wrapped title starts with `<REQ-ID>: ` and whose `Type` is a canonical test category (`unit`, `property`, `known-answer`, `integration`, `contract`, `replay`, `oracle`, `e2e`, `load`, `failure`, `security`, `a11y`, `mutation`).
