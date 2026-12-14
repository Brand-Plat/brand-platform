# Warehouse operations — specification

## Purpose
Warehouse tasks (receive, put away, pick, pack, ship, count, return) and scans through an offline-tolerant web app, with client-generated scan ids so that replays are safe.

## Source of knowledge and reference study
Volume 5 revised (warehouse workflow reconstruction). No open-source WMS is adopted.

## Ethiopia notes
Power cuts and unreliable connectivity are normal: the app queues scans locally and syncs later. Devices are inexpensive Android phones or handheld scanners; barcodes are Code 128 or EAN; labels print on a small thermal printer. Staff may work in English only; screens must be simple and large.

## Data, events, permissions
Tables: warehouse.tasks, scans.
Publishes: scan.recorded; [E] transfer.dispatched, transfer.received. Consumes: order.approved, receipt.created, return.received, stock.count_requested.
Permissions: warehouse.pick, warehouse.pack, warehouse.count, warehouse.admin. Configuration: WAREHOUSE_SCAN_SYNC_MAX_AGE_HOURS, SAMPLE_LOAN_DUE_DAYS. Errors: WAREHOUSE_SCAN_UNKNOWN_ITEM, STOCK_INSUFFICIENT, RESOURCE_NOT_FOUND.
Business rules: BR-STK-001..008 (stock rules) (../../product/BUSINESS_RULES.md).
Contracts: [stage-d-and-e.md](../../api/contracts/stage-d-and-e.md). Routes tagged with module `warehouse` in those files.

## Requirements
Requirement IDs are `WHS-NNN`. Stage tag shows when to implement. Acceptance criteria are Given/When/Then and become tests first. First drafts: refine at the start of the stage that implements them.

| ID | Stage | Requirement | Acceptance |
|---|---|---|---|
| WHS-001 | [A] | Tasks have type, status (OPEN, ASSIGNED, IN_PROGRESS, DONE, EXCEPTION), assignee and expected quantities; tasks are created from events (approved orders, receipts, returns, counts). | Given an approved order, when order.approved is processed, then a pick task exists with the allocated lines. |
| WHS-002 | [A] | Pick: the picker scans bin (if used) and item; the system checks the item belongs to the task and increments picked quantity; wrong items are refused with a clear message. | Given an active pick task, when a different SKU is scanned, then WAREHOUSE_SCAN_UNKNOWN_ITEM and no change. |
| WHS-003 | [A] | Pack: scanning all items closes the pack step; the packing slip and parcel label are printed; line status moves to PACKED via orders. | Given a pack task, when all lines are scanned, then the order lines are PACKED. |
| WHS-004 | [A] | Scans carry a client-generated id, device id and a client timestamp; the server stores both client and server time and rejects clock skew beyond the configured limit only for time-critical actions. | Given a warehouse scan, when the same scan id is submitted twice, then one scan record exists and the same response is returned. |
| WHS-005 | [A] | Offline mode: the app stores the task list and pending scans in IndexedDB, syncs in order, and shows pending count; conflicts are resolved by server rules (first valid scan wins) and reported. | Given a pick scanned offline, when synced after the order was cancelled, then the sync flags an exception, not silent success. |
| WHS-006 | [A] | Receiving and QC flows reuse the same scan service; counts are blind (the expected quantity is hidden). | Given a blind count task, when the task payload is fetched, then the expected quantity is not in the payload. |
| WHS-007 | [A] | Exceptions (short pick, damaged item, wrong item) create an exception task with a reason code and notify the supervisor. | Given an active pick task, when a short pick is recorded, then inventory flags the line and a supervisor task exists. |
| WHS-008 | [A] | Handover to the delivery partner is scanned per parcel; line status moves to SHIPPED only after the handover scan. | Given a packed parcel, when the handover scan is recorded, then the line is SHIPPED and the delivery record moves to HANDED_OVER. |
| WHS-009 | [A] | Task assignment is pull-based (pick next task) with locking so two people cannot take the same task. | Given an open warehouse task, when two pickers request the same task concurrently, then exactly one gets it. |
| WHS-010 | [B] | Batch and wave picking and bin location strategies. | Given wave picking enabled, then picks group by zone. |
| WHS-011 | [E] | Showroom stock location and multi-site transfers. | Given a showroom location and a transfer, when it is dispatched and received by scan (WHS-012), then stock moves by INV-013 and the showroom shows its own availability. |
| WHS-012 | [E] | Transfers are dispatched and received by scan with the same offline rules as other tasks (WHS-004, WHS-005); a received quantity that differs from dispatched creates an exception task and does not change stock until resolved. | Given 5 dispatched and 4 scanned at receipt, then an exception task exists and in transit still holds 1. |

## State machines
See ../../architecture/STATE_MACHINES.md for this module's machines. Transitions not listed are illegal.

## Out of scope for the current stage
Everything tagged with a later stage. Keep the interfaces compatible; do not build it.
