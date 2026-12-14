# Stored value (gift cards and store credit) — tests that must pass

Written before implementation. Categories follow ../../testing/TESTING_GUIDE.md.

| Type | What |
|---|---|
| property | Balance equals the sum of entries; concurrent redemptions never overdraw |
| unit | Denomination and limit validation; code hashing |
| failure | Payment succeeds but issue fails; retry issues exactly once |
| integration | Checkout with partial redemption and refund back to stored value |

## Per-requirement tests
Every requirement ID in SPEC.md has at least one test named `SVL-NNN` in its title so the traceability check can find it.

## Invariants (property or database level)
- Balance equals the sum of entries; entries are append-only
- Balance never negative
- A code is stored only as a hash and is shown once

## Stage C to E test plan

Written before implementation. Every test title starts with the requirement id so `pnpm check:trace` finds it.

| Requirement | Type | Test title |
|---|---|---|
| SVL-011 | integration | `SVL-011: void and adjustment follow the maker-checker flow` |
| SVL-011 | contract | `SVL-011: no response contains a full gift-card code` |
| SVL-011 | integration | `SVL-011: every void and adjustment leaves a ledger entry and an audit row` |
| SVL-012 | property | `SVL-012: points balance equals the sum of ledger entries` |
| SVL-012 | unit | `SVL-012: gift-card portion earns no points` |
| SVL-012 | integration | `SVL-012: return reverses the points for returned lines` |
| SVL-012 | integration | `SVL-012: programme change needs approval and does not alter earlier entries` |
| SVL-013 | integration | `SVL-013: cards unusable before payment confirmation` |
| SVL-013 | integration | `SVL-013: issue is idempotent per order` |
| SVL-013 | contract | `SVL-013: order status never exposes codes` |
| SVL-014 | property | `SVL-014: every posting journal balances` |
| SVL-014 | integration | `SVL-014: expiry releases the liability exactly once` |
