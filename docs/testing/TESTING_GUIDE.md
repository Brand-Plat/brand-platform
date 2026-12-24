# Testing guide

Stage tags apply to each test category. Goal: production-grade behaviour, verified, not plausible-looking code.

## Order of work
Spec → acceptance tests → implementation → verification. Tests derive from requirement acceptance criteria (Given/When/Then). A requirement without a test is incomplete.

## Test types
| Type | Purpose | Tools | Stage |
|---|---|---|---|
| Unit (domain) | Pure business rules | Vitest | 0 |
| Property-based | Invariants: money, stock, refunds, allocation, numbering | fast-check | 0 |
| Known-answer | VAT decomposition, rounding, proration with vectors approved by the accountant | Vitest | 0 |
| Integration | Repositories and modules against real PostgreSQL and Redis | Testcontainers | 0 |
| Contract | API conforms to OpenAPI; clients compile against it; provider adapters match recorded sandbox responses | Vitest, generated clients | 0 |
| Replay | Duplicate, late and out-of-order webhooks; retried commands | Vitest | 0 |
| Oracle (conformance) | Behaviour tests validated against a reference engine, then run on our modules | tests/conformance | 0 onward per module |
| End to end | Core journeys on real browsers and devices | Playwright (web), Maestro (mobile, Stage B), device lab | A |
| Load | 3× stage peak: checkout, search, webhooks | k6 | A |
| Failure injection | Provider outage, replica loss, Redis loss, power cut, slow carrier | scripted | A |
| Restore drill | Point-in-time restore and application start | runbook | 0, monthly from A |
| Security | Static analysis, dependency scan, secret scan, API scan, penetration test (docs/security/SECURITY_TESTING.md, ADR-0043) | Semgrep CE, OSV-Scanner, gitleaks, ZAP, external tester | A |
| Accessibility | Automated checks plus manual review | Playwright axe | A |
| Mutation testing | Prove tests catch bugs in ledger, pricing, refunds, fiscal, stock | StrykerJS with the Vitest runner (ADR-0032; T0-027 confirms) | A |

## Test infrastructure
Command contracts (`pnpm test:arch`, `test:contract`, `db:migrate`, `db:lint`, `db:codegen`, `generate:openapi`, `generate:errors`, `check:stages`, `check:trace`), the shared harness, fixtures, the CI job graph and the infrastructure needed by Stage C to E tests are specified in [TEST_INFRASTRUCTURE.md](TEST_INFRASTRUCTURE.md).

## Required invariants (property tests)
- Journal entries balance per currency; no entry posted twice for the same source.
- Stock never negative; reservations conserve quantity; expiry returns exactly the reserved quantity.
- Refunds never exceed captured amounts per tender; order discounts allocate to lines with sums equal to the total.
- Credit notes never exceed originals; fiscal numbers gap-free under concurrency.
- A payment intent has at most one confirmed attempt; one provider reference maps to at most one intent.
- Gift-card and store-credit balances equal the sum of entries and equal the ledger liability.
- Commission entries reverse exactly on returns.

## Oracle test classification
Every conformance test is labelled `universal` (we must match), `reference-quirk` (we deliberately differ, with a note) or `ethiopia-override` (VAT-inclusive prices, santim rounding, no cash on delivery). The reference is run in a separate sandbox outside this repository.

## Data and environments
Synthetic data generators only. Staging and CI never hold real customer data. Sandbox accounts for payment providers, SMS and fiscal provider. Real low-end Android devices and throttled networks for end-to-end and performance checks.

## CI gates (merge blocked unless all pass)
Typecheck · lint · unit and property tests · integration tests · contract tests · architecture tests · stage-tag check · traceability check (no orphans) · Squawk and migration checks · secret scan · dependency and licence scan · bundle and page-weight budgets (storefront) · OpenAPI lint (Spectral) · generated files up to date.

## Review rules
A different agent than the author reviews each change that ENGINEERING_WORKFLOW.md section 4 says needs it, against the spec in a fresh context. A human reviews payment, ledger, permissions, authentication, privacy and migration changes.

## Storefront performance [0]
Many customers shop on mid-range phones. The storefront meets these requirements on the home page, the product page and the bag, and `pnpm check:budgets` (gate G-040) checks them on every pull request:
1. **Interaction.** A tap made right after the page loads, on a real control (for example "add to bag"), is handled within 200 ms under 4× CPU throttling. A planted slow handler on that control fails the check.
2. **Hydration.** Each of the three pages has a hydration-time budget. Budgets are recorded when the check is first built and only ever tighten. Hydration adds no layout shift, and every navigation link is in the server HTML.
3. **Images.** The budget run loads real optimised images. A deliberately oversized image fails the transfer or LCP budget, and a missing image source fails the run.

The budget values sit with the check. This section owns the requirements, and tasks T0-056, T0-058 and T0-059 build them.

## Regression tests
Every bug fix adds a test that fails without the fix (R-TEST-024). The reviewer removes the fix, or reads the test closely enough to show that it would fail.

## Layout assertions (temporary exception)
Component tests may assert CSS class names only for layout that has no other check: size, spacing, position, colour and responsive visibility copied from the reference design. State (current, selected, expanded, pressed, invalid, disabled) is asserted through ARIA attributes, roles and accessible names, never through a class. The exception ends with T0-037 (visual regression tests), which replaces these assertions and deletes them.

## Flaky tests
A flaky test is a bug. Quarantine with a task ID within one day; never retry-until-green in CI.
