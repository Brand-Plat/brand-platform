# Test smell catalogue

Each smell names the attribute it hurts and the usual fix. Source: Khorikov chapters 4, 5, 9 and 11, applied to Vitest and React.

| Smell | How to spot it | Hurts | Fix |
|---|---|---|---|
| Interaction assertion on a stub or query | `toHaveBeenCalled*` on something that only supplies data | Resistance to refactoring | Assert the result |
| Mock of our own module | `vi.mock("./x")` or `vi.mock("@/...")` | Resistance to refactoring, protection | Run the real module; fake the edge below it |
| Snapshot | `toMatchSnapshot`, `toMatchInlineSnapshot` | Resistance to refactoring, maintainability | Assert the specific facts |
| No assertion | Test body has no `expect` or helper | Protection | Assert the outcome or delete |
| Weak assertion | Only `toBeDefined`, `toBeTruthy`, `not.toBeNull` | Protection | Assert the value |
| Tautology | Expected value computed with the same code or constant as production | Protection | Write the literal in the test |
| Private reach-in | `as any`, bracket access, exporting a helper only for tests | Resistance to refactoring | Test through the public API |
| Code pollution | Production flag, parameter or branch that only tests use | Maintainability of production code | Remove; redesign the seam |
| Mocked concrete class to keep part of it | Partial mock or `spyOn` on the class under test | Resistance to refactoring | Split the class: logic vs I/O |
| Ambient time or random | `Date.now()`, `new Date()`, `Math.random()` in test or code under test | Flakiness | Inject, or fake time |
| Branching in a test | `if`, `switch`, loops in the body | Maintainability | One test per case; `it.each` |
| Multiple acts | Several unrelated actions then several asserts | Maintainability, diagnosis | Split |
| Shared mutable fixture | `beforeEach` building state tests mutate, order dependence | Maintainability | Factory call per test |
| Leaking domain knowledge | Test reproduces the algorithm to compute the expectation | Protection | Hand-computed literals |
| Over-large act or arrange | More than ~10 lines of setup | Maintainability | Factory, builder or object mother |
| Testing trivial code | Test of a getter, a pass-through, a constant | Cost over value | Delete |
| Fake database from another engine | SQLite or in-memory store for Postgres logic | Protection | Real Postgres in integration tests |
| Retry until green | `retry` settings or rerun on failure | Trust | Quarantine with a task id and fix |

Judgment calls: an interaction assertion at an unmanaged boundary (SMS, payment, email, fiscal) is correct. A mock of the framework runtime (`next/headers`) is acceptable when it lives in one shared harness.
