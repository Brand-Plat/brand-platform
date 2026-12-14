# Pricing — tests that must pass

Written before implementation. Categories follow ../../testing/TESTING_GUIDE.md.

| Type | What |
|---|---|
| unit | VAT class resolution with dates |
| property | No overlapping price periods; whole-birr rule |
| known-answer | VAT decomposition vectors |
| integration | price.changed event in the same transaction |

## Per-requirement tests
Every requirement ID in SPEC.md has at least one test named `PRC-NNN` in its title so the traceability check can find it.

| Requirement | Type | Test title |
|---|---|---|
| PRC-001 | integration | `PRC-001: database rejects overlapping price validity periods for same colour` |
| PRC-002 | unit | `PRC-002: pricing facade returns current active price rather than future scheduled price` |
| PRC-003 | integration | `PRC-003: price edit preserves old row and queues price.changed outbox event` |
| PRC-004 | known-answer | `PRC-004: VAT rate effective next month leaves current orders on current rate` |
| PRC-005 | unit | `PRC-005: price below landed cost requires APPROVAL_REQUIRED` |
| PRC-006 | unit | `PRC-006: compare-at price that was never live is rejected` |
| PRC-007 | integration | `PRC-007: scheduled sale price reverts at 23:59 Africa/Addis_Ababa` |

## Invariants (property or database level)
- Money is integer santim
- History is never edited
- No personal data
