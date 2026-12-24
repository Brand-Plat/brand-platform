---
name: unit-test-design
description: Use when writing or changing a unit or component test, or when asked to add tests for a function, module, hook or React component in this repository. Covers what is worth testing, how to shape and name a test, and what makes a test worth keeping.
---

# Unit test design

A test is worth keeping only if it fails when behaviour breaks and stays green when the code is refactored without changing behaviour. Everything below serves that. Source: Khorikov, *Unit Testing Principles, Practices, and Patterns*, chapters 1 to 4. The rule IDs are in [docs/process/rule-register.md](../../../docs/process/rule-register.md); the gate that checks the mechanical ones is `node tools/check-test-quality.mjs` (G-058).

## Decide before you type

1. **Is it worth a unit test?** Logic that can be wrong (calculations, state transitions, validation, parsing, rules) is. A function that only forwards to another, a plain getter, or wiring is not. Code that is both complex and busy with many collaborators must be split first: see `testable-design`. (R-TEST-018)
2. **State the behaviour in one sentence in shop words.** "A bag rejects a quantity above the limit." That sentence is the test name. (R-TEST-015)
3. **Pick the cheapest observable result.** Prefer a return value, then resulting state, and an outgoing call only when the call itself is the outcome and crosses a boundary. (R-TEST-017, R-TEST-005)

## Shape of a test

Straight line: arrange, act, assert, in that order, with a blank line between them and no comments needed. One act per test; a second act means a second test. (R-TEST-014, R-TEST-025, R-TEST-010)

```ts
// illustrative
it("rejects a bag quantity above the limit", () => {
  const bag = emptyBag()

  const result = setQuantity(bag, variantId, BAG_LINE_LIMIT + 1)

  expect(result).toEqual({ ok: false, reason: "quantity-above-limit" })
})
```

- Build inputs with small factory functions called inside the test. Do not share mutable state through `beforeEach` or module variables; one test must never depend on another. (R-TEST-019)
- Write expected values as literals in the test. Never import the constant or reuse the expression the production code computes the answer from, because then the test repeats the code instead of checking it. (R-TEST-008)
- Assert the actual value. `toBeDefined()` or `toBeTruthy()` alone prove almost nothing. (R-TEST-011)
- No `if`, `switch` or loops in a test body. Use `it.each` for tables of cases. (R-TEST-010)
- No snapshots. Assert the specific thing that matters. (R-TEST-004)
- No `as any`. If the type is awkward, the fixture is wrong. (R-TEST-006)
- Never export, rename or loosen anything in production code only so a test can reach it. Test through the public API as a real caller would. (R-TEST-016)
- Name the thing under test `sut` when it helps the reader find the act line.

## Components and hooks

The book is about classes and services; React components get the same pillars applied. Render, then find things the way a user does (`getByRole`, `getByLabelText`, visible text), act like a user, and assert what the user sees or what the component reports upward. Do not assert child component props, internal state, hook call order or class names that exist only for styling. A test that breaks when you rename an internal component has no resistance to refactoring. (R-TEST-016, R-TEST-023)

## Finish

1. Run the test, then break the code in the obvious way (flip a comparison, remove a branch) and confirm the test goes red. A test you have never seen fail is unproven. (R-TEST-003, R-TEST-023)
2. Run `node tools/check-test-quality.mjs` and `pnpm test <file>`; both must pass. A skipped or todo test needs a task id on the line, and a suppression needs a written reason. (R-TEST-001, R-TEST-002, R-TEST-012)
3. Keep edge cases in unit tests and leave slow integration tests for the one happy path plus what a unit test cannot reach. (R-TEST-021)

When the change fixes a bug, write the test first and watch it fail without the fix. (R-TEST-024)

## Refuse and report

If the behaviour is not in the spec, add a question to `docs/process/OPEN_QUESTIONS.md`; do not invent expected values. If you cannot test the code without mocking half of the repository, stop and apply `testable-design` rather than adding more mocks.

## By stage

Your stage is the task's `stage`, never later than `CURRENT_STAGE` in docs/STAGES.md. Apply every row up to it. A later row only tells you what to keep compatible; build nothing from it.

| Stage | What applies |
|---|---|
| [0] | Vitest unit tests on domain rules; fast-check property tests for money, stock, refunds, allocation and numbering; known-answer vectors for VAT, rounding and proration. Component tests once T0-017 imports the storefront. |
| [A] | StrykerJS mutation testing on the strict zone (ledger, pricing, refunds, fiscal, stock) becomes the quality signal: a surviving mutant means a missing assertion. Playwright journeys cover flows end to end, so do not repeat them as unit tests. |
| [B] | Gift cards, store credit, promotions depth and commissions add balances and limits: property tests for each. The Android and iOS apps' components follow the same rules. |
| [C] | Ranking, fit and recommendation rules are domain functions tested with fixed vectors. Relevance itself is measured on the judged query set, not in unit tests. |

## Project binding

- Test types, tools and invariants: [docs/testing/TESTING_GUIDE.md](../../../docs/testing/TESTING_GUIDE.md); commands and harness: [docs/testing/TEST_INFRASTRUCTURE.md](../../../docs/testing/TEST_INFRASTRUCTURE.md); the finishing checklist: [docs/testing/DEFINITION_OF_DONE.md](../../../docs/testing/DEFINITION_OF_DONE.md).
- Acceptance tests come from the requirement's Given/When/Then in the owning `docs/modules/<module>/TESTS.md` and `SPEC.md`, written before the implementation.
- Fixtures use integer santim and the single ETB currency, UTC times and UUIDv7 ids, and never contain personal data (names, phones, addresses, raw IPs); see AGENTS.md, "Product facts". Text inputs must also be tested with Ethiopic script. Never write cash-on-delivery into a test or mock.
- Invariants that must hold for all inputs (money, stock, refunds) get property tests with fast-check, not hand-picked examples alone.
- Tests sit beside the file they test as `name.test.ts` or `name.test.tsx`, with the Vitest setup in the package's `test-setup.ts`.
- If `tools/test-quality-baseline.json` exists, it records the existing tests that break these rules, and they may only improve. Without it, no test may break them. Never create or add to the baseline to get a change through.
