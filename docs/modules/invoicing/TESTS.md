# Invoicing and fiscal adapter — tests that must pass

Written before implementation. Categories follow ../../testing/TESTING_GUIDE.md.

| Type | What |
|---|---|
| property | Numbering gap-free under concurrency; credit notes ≤ original; hash chain verifies |
| known-answer | VAT vectors |
| failure | Provider outage and queue drain; duplicate submission |
| integration | Refund saga creates a credit note |

## Per-requirement tests
Every requirement ID in SPEC.md has at least one test named `FIS-NNN` in its title so the traceability check can find it.

| Requirement | Type | Test title |
|---|---|---|
| FIS-001 | integration | `FIS-001: 50 concurrent fiscal issues produce gap-free contiguous numbers` |
| FIS-002 | known-answer | `FIS-002: fiscal document blocks issuing when decomposed lines do not equal paid total` |
| FIS-003 | contract | `FIS-003: FiscalAdapter stub reaches REGISTERED with non-production flag` |
| FIS-004 | integration | `FIS-004: credit notes summing above original invoice are rejected` |
| FIS-005 | replay | `FIS-005: fiscal queue retries adapter failures idempotently without duplicating documents` |
| FIS-006 | integration | `FIS-006: provider outage flags manual invoices and reconciles to registered ones` |
| FIS-007 | security | `FIS-007: registered invoice opens via signed expiring link without login` |
| FIS-008 | integration | `FIS-008: daily reconciliation raises exception for missing provider registration` |

## Invariants (property or database level)
- Documents immutable
- Never reuse or skip a number on retry
- Buyer data encrypted and minimal
