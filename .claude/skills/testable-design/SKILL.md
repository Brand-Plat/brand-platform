---
name: testable-design
description: Use when code is hard to test, when a function mixes business rules with I/O, cookies, time, the database or framework calls, when adding a new domain or service function, or before writing tests for a module that needs many mocks.
---

# Testable design

If a test needs many mocks, the design is the problem, and more mocks only hide it. Put decisions in plain code that takes values and returns values; push I/O to a thin shell around it. Source: Khorikov chapters 5, 6 and 7; this is also the repository's module layering.

## Sort the code first

| Type | Looks like | What to do |
|---|---|---|
| Domain and algorithms | Complex or business-significant, few collaborators | Unit test thoroughly. Best return on effort. |
| Trivial | Simple, few collaborators | Do not test. |
| Controller | Simple, many collaborators (wires parts together, calls I/O) | Cover briefly with one integration test. |
| Overcomplicated | Complex and many collaborators | Split it into a domain part and a controller. (R-TEST-018) |

Code can be deep (complex) or wide (many collaborators), not both. Here, "deep" is Khorikov's word for complex logic. Ousterhout's "deep module" (`module-design`) means much behaviour behind a small interface. The two fit together: keep the deep core inside the module, behind a small facade.

## How to split

1. Find the decisions (branches, calculations, state changes) and move them into a function that takes plain values and returns a result or the new state. No `fetch`, `cookies()`, `Date.now()`, database or framework import inside. This is the functional core. (R-TEST-017)
2. Leave a shell that gathers inputs, calls the core, then performs the effects the core decided on. The shell has no `if` worth testing.
3. Make time and randomness plain parameters (`now: Date`), not ambient reads inside the core. (R-TEST-007)
4. Return the decision rather than performing it: return `{ ok: false, reason }` or a list of effects to apply, so the test asserts a value.
5. Keep state private and behaviour public. Do not expose a field or add a method just so a test can look inside; if the outcome cannot be seen through the public API, the API is missing an outcome. Do not add production code that only tests use. (R-TEST-016)
6. Use value objects for domain concepts (money, quantity, phone, ids) so rules live in one place and tests compare whole values.

## Where this lands in the repository

The server layering in AGENTS.md is the same idea: `domain` is plain TypeScript with no framework imports and gets the unit tests; `infra` and `http` are controllers and get integration tests. In the storefront, the commerce rules (money, catalogue queries, bag logic) are the core; server actions, pages and route handlers are the shell.

Do not refactor working code only for taste. Split when a test would otherwise need mocks of our own modules, or when a function is both important and busy with collaborators.

## By stage

Your stage is the task's `stage`, never later than `CURRENT_STAGE` in docs/STAGES.md. Apply every row up to it. A later row only tells you what to keep compatible; build nothing from it.

| Stage | What applies |
|---|---|
| [0] | A functional core in `domain`, a thin shell in `infra` and `http`; time through `Clock`; providers behind the Stage 0 seams. |
| [A] | Live adapters stay thin shells. Returns, warehouse and delivery rules go in the domain, where unit tests reach them. |
| [B] | The second provider's differences are expressed as capability flags the domain reads, not as branches inside adapters. |
| [D] | A well-separated core is what makes a measured extraction cheap: the core moves, and the shell is rewritten. |

## Project binding

- Layering and seams: [docs/architecture/ARCHITECTURE.md](../../../docs/architecture/ARCHITECTURE.md), AGENTS.md "Module layering"; they are enforced by `pnpm test:arch` once Stage 0 builds it.
- Money is integer santim and VAT is computed only in `packages/domain-et`; time is UTC; ids are UUIDv7: [docs/architecture/DATA_CONVENTIONS.md](../../../docs/architecture/DATA_CONVENTIONS.md).
- State machines belong in the domain layer with illegal transitions tested: [docs/architecture/STATE_MACHINES.md](../../../docs/architecture/STATE_MACHINES.md).
- Prefer the smallest correct change; no speculative abstraction. A split needs a failing or impossible test as its reason, recorded in the pull request.
