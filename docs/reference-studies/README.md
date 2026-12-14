# Reference studies

Purpose: learn correct, battle-tested behaviour from open-source projects, then build our own implementation from our own specs and tests.

## Where the references live
Outside this repository (for example `~/reference/medusa`). Never a submodule, never vendored, never imported, never copied. This folder holds only our own specs and tests in our own words.

## Projects and what we study
| Project | Licence (verify at study time) | Study for | Stage |
|---|---|---|---|
| Medusa | MIT, except its enterprise-licensed role and SSO code (do not read those folders) | Cart totals, promotions, orders and returns, payment sessions, inventory reservations | 0, A, B |
| Saleor | BSD-3-Clause | Variants and attributes, checkout, order lifecycle, gift cards, permission groups | 0, A, B |
| Payload | MIT | Content modelling, drafts and versions, scheduled publishing, access control | A |
| Casbin, Cerbos, OpenFGA | Apache-2.0 | Policy evaluation concepts for permissions and maker-checker | A (minimal), B |

## Workflow (per module, before the module is built)
1. **Scout** reads the project's documentation first, then code for edge cases; records findings with file references in `docs/reference-studies/<project>/<module>/FINDINGS.md` (our words, no pasted code).
2. **Spec writer** produces behaviour specs and acceptance tests, labelled `universal`, `reference-quirk` or `ethiopia-override`.
3. **Oracle run:** run the behaviour tests against the reference in a separate sandbox to prove the tests describe real behaviour. Fix tests that do not.
4. **Builder** implements from the spec and tests only, never seeing reference code.
5. **Conformance:** tests live in `tests/conformance`; failures against our module are bugs unless labelled `reference-quirk` or `ethiopia-override`.

## Rules
- Our specification decides; the reference informs.
- Only permissively licensed code is read. Folders under a commercial or copyleft licence are skipped.
- No product or marketing use of the projects' names or logos.
- Ethiopia overrides always win: VAT-inclusive prices, santim rounding, prepaid only, English-only interface with Ethiopic input.
- A provenance log is optional; if you keep one, one line per spec (project, area, date) is enough.

## Study plan (module → reference → stage)

**Current status:** Zero `docs/reference-studies/<project>/<module>/FINDINGS.md` files exist in the repository. All 12 study outputs below are **absent and deferred** until their blocking module task executes against the external reference repositories outside this workspace (see [`docs/product/tasks.yaml`](../product/tasks.yaml)).

| Module | Reference | Stage | Status | Blocking task | Owner |
|---|---|---|---|---|---|
| Money, totals, discount allocation | Medusa, Saleor | 0 | Deferred (absent) | `T0-020` (and `T0-042`) | Repository owner (assigns module scout) |
| Cart and checkout | Medusa, Saleor | 0 | Deferred (absent) | `T0-042` | Repository owner (assigns module scout) |
| Inventory reservations | Medusa | 0 | Deferred (absent) | `T0-041` | Repository owner (assigns module scout) |
| Payment sessions and provider lifecycle | Medusa, Saleor | 0 | Deferred (absent) | `T0-043` | Repository owner (assigns module scout) |
| Order lifecycle | Medusa, Saleor | 0 | Deferred (absent) | `T0-044` | Repository owner (assigns module scout) |
| Catalogue variants and attributes | Saleor | A | Deferred (absent) | `TA-001` | Repository owner (assigns module scout) |
| Promotions | Medusa | A | Deferred (absent) | `TA-011` | Repository owner (assigns module scout) |
| Returns | Medusa, Saleor | A | Deferred (absent) | `TA-016` | Repository owner (assigns module scout) |
| Content drafts | Payload | A | Deferred (absent) | `TA-019` | Repository owner (assigns module scout) |
| Permissions and approvals | Saleor, policy engines | A | Deferred (absent) | `TA-026` (and `T0-035`) | Repository owner (assigns module scout) |
| Gift cards, store credit | Medusa, Saleor | B | Deferred (absent) | `TB-001` (and `TB-020`) | Repository owner (assigns module scout) |
| Order edits, exchanges | Medusa | B | Deferred (absent) | `TB-007` (and `TB-008`) | Repository owner (assigns module scout) |
