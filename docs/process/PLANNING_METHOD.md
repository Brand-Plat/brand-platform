# Planning method: how the plan stays complete

1. **Capability map first.** Every capability from the research volumes (fashion-retail practice, Ethiopia-specific, operations-driven) maps to a module, requirement IDs and a stage. A capability without a module is a hole; a module without requirements is a hole.
2. **Baseline audit (T0-001)** of the existing frontend produces the UI inventory, mock data shapes, screen-to-API matrix and gap register. The UI is evidence of intent, not of the contract: requirements win where they differ.
3. **Traceability chain:** requirement → screen → API operation → tables → events → tests → task. `pnpm check:trace` reports orphans: screens without APIs, endpoints without consumers or requirements, requirements without tests, tasks without requirements. Stage items must have zero unexplained orphans.
4. **Vertical slices:** a task delivers UI, API, database, tests and docs together. No layer-only tasks except foundations.
5. **Risk-first order:** one-way doors (ids, money, ledger, invoice numbering, personal-data vault, events, contracts, identifiers) are settled before widening anything.
6. **Spikes for unknowns** with explicit pass/fail criteria and an ADR update.
7. **External dependencies are tasks** (X-items) with owner and date.
8. **Definition of Ready:** a task has requirement IDs, acceptance criteria, dependencies, verification commands and UI status. **Definition of Done:** testing/DEFINITION_OF_DONE.md.
9. **Stage retrospective** at each gate: record gate results, update later-stage sections, close or move open items.
10. **Open questions** live in docs/process/OPEN_QUESTIONS.md with an owner; agents add, humans resolve.
