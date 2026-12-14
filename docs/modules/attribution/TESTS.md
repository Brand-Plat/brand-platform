# Attribution and commissions — tests that must pass

Written before implementation. Categories follow ../../testing/TESTING_GUIDE.md.

| Type | What |
|---|---|
| property | Precedence function total and deterministic; commission within [0, base]; hold arithmetic |
| unit | Attribution table with all source combinations |
| replay | order.placed delivered twice yields one attribution |
| integration | Accrual, reversal and payout batch posting against ledger |

## Per-requirement tests
Every requirement ID in SPEC.md has at least one test named `ATT-NNN` in its title so the traceability check can find it.

| Requirement | Type | Test title |
|---|---|---|
| ATT-001 | integration | `ATT-001: touch records random token without IP or personal data` |
| ATT-002 | unit | `ATT-002: creator code takes precedence over earlier touch at order placement` |
| ATT-003 | replay | `ATT-003: duplicate order placement event writes attribution once` |
| ATT-004 | unit | `ATT-004: at most one creator code is accepted per order` |
| ATT-005 | unit | `ATT-005: gift-card portion is excluded from attributable basket value` |
| ATT-006 | integration | `ATT-006: staff attribution reports aggregate with minimum group size` |

## Invariants (property or database level)
- An order is attributed to at most one creator
- Commission is never negative and never exceeds the attributable base
- Self-purchases earn nothing

## Stage C to E test plan

Written before implementation. Every test title starts with the requirement id so `pnpm check:trace` finds it.

| Requirement | Type | Test title |
|---|---|---|
| ATT-012 | integration | `ATT-012: campaign id is stored with the attribution once` |
| ATT-012 | unit | `ATT-012: precedence is unchanged by a campaign id` |
| ATT-012 | property | `ATT-012: a stored attribution is never rewritten` |
