---
name: legacy-code
description: Use when changing code that no test covers, such as the imported storefront (T0-017, T0-001, T0-049, TA-009), older module code with thin tests, or code that is mostly library, fetch or SDK calls; when you cannot get a function or component into a test; when there is no time to add tests before a change; or when you need to understand tangled code before changing it.
---

# Legacy code

Here, legacy code means code whose behaviour no test pins. It matters first for the storefront, built outside this repository and imported by T0-017 with its mock data. Later it covers any module code whose tests are thin. The aim is to change it safely: first add the tests that pin the behaviour, then make the change. Source: Feathers, Working Effectively with Legacy Code (1st edition), chapters 2, 4, 6, 11 to 16, 22, 23 and 25. His examples are C++ and Java; the techniques below are the TypeScript ones that fit this repo.

## The change order

(R-LEG-001)
1. **Change points.** Find where the code must change.
2. **Test points.** Find where a test can observe the effect: a return value, the rendered output, a response or a database row. `characterization-tests` says where the narrowest such point is.
3. **Break dependencies.** Break only those the tests need (below).
4. **Characterize.** Write tests that pin what the code does now.
5. **Change, then refactor.** Make the change with its requirement test. Tidy afterwards under the same tests (`tidying`, `refactoring`).

## No time to add tests

When the code can't be brought under test within the task, don't add more logic to it. (R-LEG-002)
- **Sprout.** Write the new logic as a new function or module, tested on its own. The old code gains one call to it.
- **Wrap.** Put a new function around the old one, running new behaviour before or after it, and test the wrapper with the old function as an input. Callers move to the wrapper.

Untested code keeps its size, and everything new arrives tested.

## Seams in this codebase

A seam is a place where behaviour can change without editing the code there. Feathers lists object, link and preprocessing seams. Here they are:

| Seam | In this repo | Use for |
|---|---|---|
| Parameter (object seam) | Pass the dependency or value in: `now`, a repository, a `fetch` function, a port | Almost everything. It is the design `testable-design` wants anyway. |
| Port and adapter | `PaymentProvider`, `SearchIndex`, a storefront API client | Outside systems |
| Module mock (link seam) | `vi.mock` of an outside module or `next/headers` | Only for what `test-doubles-boundaries` allows to be faked |
| Config (preprocessing seam) | Typed config, env, feature flags | Behaviour that already varies by setting |

## Breaking dependencies

Use only techniques that move code toward the target design, which production callers then use too. (R-LEG-003)

| Technique | When |
|---|---|
| Parameterize function | A function reads the clock, config, cookies or a global. Pass the value in. |
| Extract pure function | A component or handler mixes a decision with rendering or I/O. Move the decision into a function from values to values. |
| Extract port | Code calls an SDK or `fetch` directly. Put one interface in front of it, with an adapter. |
| Adapt parameter | A function takes a framework object (`Request`, `NextRequest`, a form event) but needs only a few fields. Take our own type. |
| Break out a function object | A long function shares many local variables. Make it a small module with explicit inputs, then split it. |

**Not used:** test-only subclass-and-override, static setters, exports or hooks that only tests read, and mocks of our own modules. These break R-TEST-016 and R-TEST-009 (TQ-009).

**Before any test exists**, these edits are mechanical and keep signatures unchanged. Do one at a time, run `pnpm typecheck` after each, and change no behaviour in between: the type checker is the only safety net until the tests exist. (R-LEG-004)

## Understanding tangled code

- **Scratch refactoring.** Restructure freely on a throwaway branch to learn how the code works, then delete it. Record what you learned in the task notes or the T0-001 baseline documents; the real change starts again from clean code. (R-LEG-005)
- **Effect sketch.** Note what a change can affect: return values, state, rendered output, requests sent, rows written. It shows where the tests must go.
- **Monster functions and components.** Find the decisions inside, extract one at a time as pure functions, and test each. Don't try to rewrite the whole thing at once.

## Code that is all API calls

When most of a module is calls to a library or the API, split it: a thin wrapper over the calls, and the code that decides what to call and what the response means. Test the deciding code without the library. Test the wrapper only through integration or end-to-end tests. For the storefront this means one API client layer generated from `packages/contracts`, with screen logic tested apart from it. (R-LEG-006)

## By stage

Your stage is the task's `stage`, never later than `CURRENT_STAGE` in docs/STAGES.md. Apply every row up to it. A later row only tells you what to keep compatible; build nothing from it.

| Stage | What applies |
|---|---|
| [0] | T0-017 imports the storefront in structure-only pull requests, and the build is the test. T0-001 documents it: UI inventory, mock data shapes, screen-to-API matrix, gap register. T0-049 wires the slice's screens to the API, each screen characterized first, its mock data replaced through an API client layer, and its new states sprouted with their own tests. |
| [A] | TA-009 wires the remaining routes until the UI inventory shows no mock data. Fixes for the first production bugs start with a failing test. Provider SDK code is wrapped behind its port before it is changed. |
| [B] | Stage 0 and A code is now old code. Split tender and the second provider change checkout and payments: sprout or wrap around them, and add characterization tests where requirement tests leave gaps. The mobile apps reuse contracts, not storefront code. |
| [C] | Moving search to OpenSearch replaces an implementation behind its seam. Characterize the old one first (`characterization-tests`). |
| [D] | Extracting a service starts from its module facade as the pinch point. Characterize the facade, then move code behind it (`context-integration`). |
| [E] | Second site and public tier: changes to replication and routing code follow the same order. |

## Project binding

- Storefront import and audit: T0-017, T0-001 (`docs/baseline/`), T0-049 and TA-009 in [tasks.yaml](../../../docs/product/tasks.yaml). Squash-merge and PR-splitting rules: [ENGINEERING_WORKFLOW.md](../../../docs/process/ENGINEERING_WORKFLOW.md).
- Test rules the techniques must respect: [test-quality-rules.md](../../../docs/testing/test-quality-rules.md) (TQ-004, TQ-009) and [rule-register.yaml](../../../docs/process/rule-register.yaml) (R-TEST-009, R-TEST-016).
- Pinning the behaviour: `characterization-tests`. Target design: `testable-design`, `module-design`. What may be faked: `test-doubles-boundaries`. Steps after the tests exist: `tidying`, `refactoring`.
