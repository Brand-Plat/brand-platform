# Ledger — tests that must pass

Written before implementation. Categories follow ../../testing/TESTING_GUIDE.md.

| Type | What |
|---|---|
| property | Balance, idempotency, no postings to locked periods, exports equal ledger |
| known-answer | VAT, discount and refund vectors from MONEY_AND_ROUNDING.md |
| mutation | Mutation testing target on posting rules |
| integration | Event-to-posting mapping fixtures |

## Per-requirement tests
Every requirement ID in SPEC.md has at least one test named `LED-NNN` in its title so the traceability check can find it.

| Requirement | Type | Test title |
|---|---|---|
| LED-001 | unit | `LED-001: posting at period boundary lands in correct East Africa Time period` |
| LED-002 | property | `LED-002: duplicate (eventType, sourceRef) is idempotent and unbalanced entry fails` |
| LED-003 | known-answer | `LED-003: delivered order with discount posts revenue, discount, VAT, and prepayment matching snapshot` |
| LED-004 | security | `LED-004: ledger tables reject UPDATE and DELETE at database role level` |
| LED-005 | integration | `LED-005: ledger invariant job fails loudly on corrupted balance or prepayment` |
| LED-006 | known-answer | `LED-006: received batch posts inventory at landed cost excluding recoverable VAT` |
| LED-007 | integration | `LED-007: locked period rejects direct posting and routes late posting to open period` |
| LED-008 | integration | `LED-008: settlement file balances bank and PSP clearing accounts` |

## Failure matrix
These titles cover this module's cases from [CONSISTENCY_AND_SAGAS.md section 10](../../architecture/CONSISTENCY_AND_SAGAS.md#10-failure-matrix-to-test-s-003-s-006-t0-050).

| Section 10 case | Requirement | Type | Test title |
|---|---|---|---|
| Duplicate webhook | LED-002 | replay | `LED-002: duplicate payment webhook posts payment.captured once` |

## Invariants (property or database level)
- No direct identifiers
- Amounts are bigint santim
- Corrections are new entries, never edits
