# Cart and checkout — tests that must pass

Written before implementation. Categories follow ../../testing/TESTING_GUIDE.md.

| Type | What |
|---|---|
| integration | Checkout transaction rollback leaves no reservation or order |
| replay | Double submit; same key different payload → IDEMPOTENCY_KEY_REUSED |
| property | Totals: sum of lines plus delivery equals total; discount allocation sums exactly |
| e2e | Price change banner; stock change banner; order review |

## Per-requirement tests
Every requirement ID in SPEC.md has at least one test named `CHK-NNN` in its title so the traceability check can find it.

| Requirement | Type | Test title |
|---|---|---|
| CHK-001 | integration | `CHK-001: anonymous cart merges into customer cart up to max line quantity` |
| CHK-002 | unit | `CHK-002: cart line quantity above CART_MAX_QTY_PER_LINE is rejected` |
| CHK-003 | integration | `CHK-003: price change before checkout returns CART_PRICE_CHANGED without creating order` |
| CHK-004 | integration | `CHK-004: editing cart supersedes checkout session and requires new review` |
| CHK-005 | replay | `CHK-005: duplicate checkout submit with same idempotency key returns first response` |
| CHK-006 | unit | `CHK-006: second promo or creator code is rejected with PROMO_CODE_INVALID` |
| CHK-007 | contract | `CHK-007: total exceeding wallet limit returns PAYMENT_WALLET_LIMIT_EXCEEDED with alternatives` |
| CHK-008 | integration | `CHK-008: new account over cap triggers RISK_STEP_UP_REQUIRED` |
| CHK-009 | contract | `CHK-009: checkout response includes seller identity, total, delivery time, and return policy` |
| CHK-010 | integration | `CHK-010: inactive cart expires to ABANDONED without sending marketing messages` |

## Failure matrix
These titles cover this module's cases from [CONSISTENCY_AND_SAGAS.md section 10](../../architecture/CONSISTENCY_AND_SAGAS.md#10-failure-matrix-to-test-s-003-s-006-t0-050).

| Section 10 case | Requirement | Type | Test title |
|---|---|---|---|
| Double submit of checkout | CHK-005 | replay | `CHK-005: duplicate checkout submit with same idempotency key returns first response` |

## Invariants (property or database level)
- No search, analytics or personalisation calls inside the checkout transaction
- Lock order: idempotency row → stock rows by id → order
