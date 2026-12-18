# Inventory — tests that must pass

Written before implementation. Categories follow ../../testing/TESTING_GUIDE.md.

| Type | What |
|---|---|
| property | Stock never negative; reservations conserve quantity; expiry returns exactly the reserved quantity; rebuilt levels equal stored |
| integration | Concurrent last-unit test with real PostgreSQL; sweeper with Redis stopped |
| failure | Kill worker mid-conversion; verify no leak or double allocation |
| unit | Bucket transition table |

## Per-requirement tests
Every requirement ID in SPEC.md has at least one test named `INV-NNN` in its title so the traceability check can find it.

| Requirement | Type | Test title |
|---|---|---|
| INV-001 | property | `INV-001: rebuilding stock_levels from stock_movements equals stored levels` |
| INV-002 | integration | `INV-002: concurrent reservations for last unit allow one and reject other with STOCK_INSUFFICIENT` |
| INV-003 | failure | `INV-003: reservation sweeper expires reservations using DB state when Redis is down` |
| INV-004 | integration | `INV-004: shipping converts allocated stock and records SHIP movement` |
| INV-005 | integration | `INV-005: accepting inQc batch moves quantity to available with QC_ACCEPT` |
| INV-006 | integration | `INV-006: adjustment above threshold stays pending until second staff approval` |
| INV-007 | integration | `INV-007: cycle count variance above threshold requires recount before ADJUST` |
| INV-008 | integration | `INV-008: daily job flags overdue creator sample loans` |
| INV-009 | integration | `INV-009: stock.changed sets any_available false only when all sizes of colour are zero` |
| INV-010 | integration | `INV-010: grade D return inspection posts WRITE_OFF movement with approval` |
| INV-011 | integration | `INV-011: nightly reconciliation raises exception on movement/level drift` |

## Failure matrix
These titles cover this module's cases from [FAILURE_MATRIX.md](../../architecture/FAILURE_MATRIX.md).

| Case | Requirement | Type | Test title |
|---|---|---|---|
| Redis down mid-saga | INV-003 | failure | `INV-003: reservation sweeper expires reservations using DB state when Redis is down` |
| Two buyers for the last unit | INV-002 | integration | `INV-002: concurrent reservations for last unit allow one and reject other with STOCK_INSUFFICIENT` |
| Payment confirmation racing the sweeper on one reservation | INV-003 | integration | `INV-003: payment confirmation racing the sweeper on one reservation either allocates the stock and approves the order, or releases the stock and sends the payment to re-reserve or auto-refund; never both, and never an approved order on released stock` |
| Provider verify timeout | INV-003 | integration | `INV-003: UNKNOWN payment found paid during its hold converts the held reservations and approves the order without re-reserving` |
| Provider verify timeout | INV-003 | integration | `INV-003: sweeper expires the order whose intent is still REQUIRES_ACTION or PROCESSING when its reservations expire` |
| Provider verify timeout | INV-003 | integration | `INV-003: re-verification finding an UNKNOWN payment unpaid expires its held reservations and the order at once` |
| Provider verify timeout | INV-003 | integration | `INV-003: UNKNOWN payment hold running out releases the stock and expires the order while the intent stays UNKNOWN` |

## Invariants (property or database level)
- Never UPDATE or DELETE stock_movements
- Lock order: stock rows by offerId
- available + reserved + allocated + quality buckets equals physical on hand

## Stage C to E test plan

Written before implementation. Every test title starts with the requirement id so `pnpm check:trace` finds it.

| Requirement | Type | Test title |
|---|---|---|
| INV-013 | property | `INV-013: sum of available, in transit and target is conserved through a transfer` |
| INV-013 | integration | `INV-013: dispatch above available fails with STOCK_INSUFFICIENT` |
| INV-013 | integration | `INV-013: cancelling an in-transit transfer returns stock to the source` |
