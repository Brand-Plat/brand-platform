---
name: characterization-tests
description: Use when pinning what existing code does before changing it, writing the first tests for imported or untested code (the storefront's screens and mock data), deciding where to test a change that touches several functions, finding a surprising behaviour while adding tests, retiring tests once a requirement specifies the behaviour, or comparing an old and a new implementation before a cutover.
---

# Characterization tests

A characterization test records what the code actually does now, not what it should do. It is the safety net for changing code that has no tests: while the code is being changed it stays green, and any difference from the recorded behaviour shows up as a failure. Source: Feathers, Working Effectively with Legacy Code (1st edition), chapters 11 to 13.

## How to write one

(R-LEG-007)
1. **Write a test you expect to fail.** Call the code and assert something, such as that the bag total is `0`.
2. **Run it.** The failure shows what the code really returns.
3. **Put that value in as a literal.** Expected values are written in the test, never computed by the same code (R-TEST-008).
4. **Name the behaviour in shop words**, such as `characterization: bag total adds line prices and ignores the delivery fee`.

Assert field by field. No snapshots: TQ-004 fails them (R-TEST-004), and a snapshot pins everything, including what doesn't matter. Pin only the behaviour your change could touch.

## Where to put them

Draw an effect sketch of the planned change: which values, state, rendered output, requests and rows it can affect. Then find the **pinch point**, the narrowest place where all those effects can be observed together: a module facade, a page's data function, a component's rendered output, an API response. Test there, not in every internal function. (R-LEG-008)

| Code | Usual pinch point |
|---|---|
| A storefront screen on mock data | The component's rendered output for each mock shape in MOCK_DATA_SHAPES.md, through Testing Library |
| A screen's data loading | The function that maps API or mock data to view props |
| A module | Its `index.ts` facade |
| A route | The HTTP response, through the integration test setup |
| A search implementation | The results for the judged query set (SRC-009) |

## Surprises

Characterizing often turns up behaviour that looks wrong: a bag that allows quantity 0, or a price shown without its currency. (R-LEG-009)
- Pin it as it is, and add a comment pointing to where you recorded it: the T0-001 gap register (`docs/baseline/GAP_REGISTER.md`) for the storefront, an open question for module code.
- Don't fix it in the same change. The fix is a behaviour change with its requirement id and a requirement test, in its own pull request (`tidying`).
- When the specs already settle it (CHK-001 says bag quantities are summed), the fix's task cites that requirement.

## Retiring them

Characterization tests are temporary. (R-LEG-010)
- Put them in a describe block whose title starts with `characterization:`, so reviewers and audits can find them.
- When a task specifies the behaviour, its requirement-named tests (`CHK-001: …`) replace them. Delete each characterization test once a requirement test covers it.
- A route or module whose behaviour is fully specified keeps none. For the storefront, TA-009 is done when the UI inventory shows no mock data and the remaining tests are requirement tests.

## Old and new implementations

Before an implementation is replaced behind the same seam, run the old one on a recorded set of inputs and keep its outputs. Run the new one on the same inputs and compare before cutover, then record the result. Search already plans this: the dual-run comparison on the judged query set (SRC-010). (R-LEG-011)

## By stage

Your stage is the task's `stage`, never later than `CURRENT_STAGE` in docs/STAGES.md. Apply every row up to it. A later row only tells you what to keep compatible; build nothing from it.

| Stage | What applies |
|---|---|
| [0] | T0-001 audits the storefront, and T0-049 characterizes each slice screen on its mock data before wiring it to the API. Surprises go into the gap register, and requirement tests replace the characterization tests as screens are wired. Module code is written test-first, so it needs none. |
| [A] | TA-009 characterizes and wires the remaining routes. When the first production bugs land in thinly tested code, the area is characterized around the fix. |
| [B] | Characterize the Stage 0 and A checkout and payment paths where requirement tests leave gaps, before split tender and the second provider change them. |
| [C] | Moving search to OpenSearch: dual-run comparison on the judged query set, recorded before cutover (R-LEG-011). Analytics moving to the columnar store is compared with PostgreSQL counts the same way. |
| [D] | Extracting a service: characterize the module facade, then run the same tests against the service. |
| [E] | The public tier's cached reads are compared with the origin on a recorded route set. |

## Project binding

- Storefront baseline documents: T0-001 (`docs/baseline/UI_INVENTORY.md`, `MOCK_DATA_SHAPES.md`, `SCREEN_API_MATRIX.md`, `GAP_REGISTER.md`). Wiring: T0-049, TA-009.
- Test rules: [test-quality-rules.md](../../../docs/testing/test-quality-rules.md) (TQ-004 no snapshots, TQ-008 literal expectations). Test kinds and tools: [TESTING_GUIDE.md](../../../docs/testing/TESTING_GUIDE.md).
- Getting the code under test first: `legacy-code`. Shaping the requirement tests that replace these: `unit-test-design`, `integration-testing`. Refactoring under them: `refactoring`.
