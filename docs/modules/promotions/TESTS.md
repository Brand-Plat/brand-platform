# Promotions — tests that must pass

Written before implementation. Categories follow ../../testing/TESTING_GUIDE.md.

| Type | What |
|---|---|
| property | Discount allocation sums exactly; discounts never exceed line gross; evaluation is pure |
| unit | Stacking table; scope matching; local-time boundaries |
| integration | Concurrent usage limit with real PostgreSQL |
| oracle | Reference-study behaviour differences labelled universal, reference-quirk or ethiopia-override |

## Per-requirement tests
Every requirement ID in SPEC.md has at least one test named `PRO-NNN` in its title so the traceability check can find it.

| Requirement | Type | Test title |
|---|---|---|
| PRO-001 | unit | `PRO-001: category-scoped percentage promotion discounts only matching category lines` |
| PRO-002 | integration | `PRO-002: per-customer promo code limit rejects second use with PROMO_CODE_LIMIT_REACHED` |
| PRO-003 | property | `PRO-003: pure promotion evaluator is deterministic for identical inputs` |
| PRO-004 | unit | `PRO-004: gift cards in basket are excluded from promotional discounts` |
| PRO-005 | known-answer | `PRO-005: largest-remainder allocation distributes D=100 across weights 1000,2000,3000 as 17,33,50` |
| PRO-006 | unit | `PRO-006: promotion pushing line below margin floor requires approval` |
| PRO-007 | integration | `PRO-007: concurrent checkouts with promo limit 1 allow only one reservation` |
| PRO-008 | integration | `PRO-008: promotion expiring during checkout returns CART_PROMO_EXPIRED` |

## Invariants (property or database level)
- Discounts never exceed the line gross; paid gross never negative
- One automatic price promotion plus at most one code (BR-PRC-005)
- Usage counters change only inside the checkout transaction
