# Returns and exchanges — tests that must pass

Written before implementation. Categories follow ../../testing/TESTING_GUIDE.md.

| Type | What |
|---|---|
| unit | Eligibility table |
| property | Refund amounts equal prorated paid amounts |
| integration | Return saga with inventory and payments |
| e2e | Return request to refund |

## Per-requirement tests
Every requirement ID in SPEC.md has at least one test named `RET-NNN` in its title so the traceability check can find it.

| Requirement | Type | Test title |
|---|---|---|
| RET-001 | unit | `RET-001: return eligibility rejects day-8 request for 7-day excluded category` |
| RET-002 | unit | `RET-002: defective return without photo fails with VALIDATION_FAILED` |
| RET-003 | integration | `RET-003: grade D return inspection creates write-off approval and proceeds with refund` |
| RET-004 | integration | `RET-004: trusted customer return triggers refund on receipt` |
| RET-005 | integration | `RET-005: TOO_SMALL return offers exchange first when next size is in stock` |
| RET-006 | integration | `RET-006: three returns in 30 days flags case for abuse review` |

## Invariants (property or database level)
- Refund ≤ paid
- Inspection photos are personal-data-free (no people)

## Stage C to E test plan

Written before implementation. Every test title starts with the requirement id so `pnpm check:trace` finds it.

| Requirement | Type | Test title |
|---|---|---|
| RET-008 | unit | `RET-008: 20 TOO_SMALL returns for a colour raise the runs-small flag` |
| RET-008 | unit | `RET-008: 19 returns do not raise it` |
| RET-008 | integration | `RET-008: reason codes reach the fit summary` |
