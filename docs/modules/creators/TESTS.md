# Creators and looks — tests that must pass

Written before implementation. Categories follow ../../testing/TESTING_GUIDE.md.

| Type | What |
|---|---|
| property | Look visibility is a pure function of item availability, licence, approval and status |
| unit | Licence validity windows; disclosure label list |
| integration | stock.changed hides and restores a look; creators cannot call upload endpoints |
| contract | Public look payload contains no personal data |

## Per-requirement tests
Every requirement ID in SPEC.md has at least one test named `CRT-NNN` in its title so the traceability check can find it.

| Requirement | Type | Test title |
|---|---|---|
| CRT-001 | integration | `CRT-001: creator phone and legal name are stored only in identity_vault` |
| CRT-002 | unit | `CRT-002: creator contract stores commission basis points and terms as data` |
| CRT-003 | unit | `CRT-003: submitting look with no purchasable items fails with LOOK_NO_PURCHASABLE_ITEM` |
| CRT-004 | unit | `CRT-004: publishing look with expired licence fails with LOOK_LICENCE_INVALID` |
| CRT-005 | unit | `CRT-005: publishing look in AWAITING_CREATOR fails with STATE_INVALID_TRANSITION` |
| CRT-006 | unit | `CRT-006: look without disclosure label is rejected on publish` |
| CRT-007 | integration | `CRT-007: look auto-hides when last item sells out on stock.changed` |
| CRT-008 | integration | `CRT-008: public creator closet omits inactive colours` |
| CRT-009 | integration | `CRT-009: look click records attribution touch with look id and creator id` |
| CRT-010 | security | `CRT-010: creator session calling upload endpoint receives AUTH_FORBIDDEN` |

## Invariants (property or database level)
- A published look has at least one purchasable exact item
- A published look has a valid licence, creator approval and a disclosure label
- No customer-facing creator data includes personal contact details

## Stage C to E test plan

Written before implementation. Every test title starts with the requirement id so `pnpm check:trace` finds it.

| Requirement | Type | Test title |
|---|---|---|
| CRT-013 | unit | `CRT-013: tier selection at, below and above each threshold` |
| CRT-013 | integration | `CRT-013: daily job moves a creator and leaves accrued entries unchanged` |
| CRT-013 | integration | `CRT-013: tier rate change without approval returns APPROVAL_REQUIRED` |
| CRT-014 | contract | `CRT-014: dashboard payload has no customer identifiers` |
| CRT-014 | integration | `CRT-014: totals equal the attribution report for the same period` |
| CRT-014 | integration | `CRT-014: a creator never reads another creator's numbers` |
| CRT-015 | integration | `CRT-015: dry run reports row errors and writes nothing` |
| CRT-015 | integration | `CRT-015: re-applying the same file is a no-op` |
| CRT-015 | unit | `CRT-015: an imported look without a valid licence cannot be published` |
| CRT-016 | unit | `CRT-016: factor outside 0 to 1 is rejected` |
| CRT-016 | property | `CRT-016: penalised looks are still returned by the feed` |
| CRT-016 | integration | `CRT-016: rule change needs approval and is versioned` |
