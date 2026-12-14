# Warehouse operations — tests that must pass

Written before implementation. Categories follow ../../testing/TESTING_GUIDE.md.

| Type | What |
|---|---|
| property | Scan replay idempotency; pick quantity never exceeds allocated quantity |
| integration | Offline queue syncs in order against a real server; task locking under concurrency |
| failure | Network drops mid-sync; clock skew on the device |
| unit | Barcode validation; blind-count payload shape |

## Per-requirement tests
Every requirement ID in SPEC.md has at least one test named `WHS-NNN` in its title so the traceability check can find it.

| Requirement | Type | Test title |
|---|---|---|
| WHS-001 | integration | `WHS-001: order.approved creates warehouse pick task with allocated lines` |
| WHS-002 | integration | `WHS-002: scanning wrong SKU returns WAREHOUSE_SCAN_UNKNOWN_ITEM without state change` |
| WHS-003 | integration | `WHS-003: scanning all pack items transitions order lines to PACKED` |
| WHS-004 | replay | `WHS-004: duplicate scan client id is idempotent and returns same response` |
| WHS-005 | integration | `WHS-005: offline pick synced after order cancellation flags exception` |
| WHS-006 | contract | `WHS-006: blind count task payload omits expected quantity` |
| WHS-007 | integration | `WHS-007: short pick flags inventory line and creates supervisor exception task` |
| WHS-008 | integration | `WHS-008: parcel handover scan transitions order line to SHIPPED and delivery to HANDED_OVER` |
| WHS-009 | integration | `WHS-009: concurrent pull assignment grants task to exactly one picker` |

## Invariants (property or database level)
- A scan id is unique; replays return the original result
- Picking never takes stock from a bucket other than allocated
- Task assignment never gives one line to two pickers

## Stage C to E test plan

Written before implementation. Every test title starts with the requirement id so `pnpm check:trace` finds it.

| Requirement | Type | Test title |
|---|---|---|
| WHS-012 | integration | `WHS-012: mismatch creates an exception and keeps the difference in transit` |
| WHS-012 | integration | `WHS-012: offline receipt scans replay in order` |
| WHS-012 | unit | `WHS-012: scan for an item not on the transfer is rejected with WAREHOUSE_SCAN_UNKNOWN_ITEM` |
