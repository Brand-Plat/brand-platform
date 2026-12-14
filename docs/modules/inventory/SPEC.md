# Inventory — specification

## Purpose
Stock buckets per size and location, append-only movements, reservations with TTL, allocation, quality statuses, adjustments, counts, creator loans.

## Source of knowledge and reference study
Medusa (inventory reservations and stock locations).

## Ethiopia notes
Single warehouse at launch; showroom location is data only [E]; power-cut tolerance for warehouse scans via client scan ids.

## Data, events, permissions
Tables: inventory.stock_locations, stock_levels, stock_movements, reservations; [E] stock_transfers, stock_transfer_lines.
Publishes: stock.count_requested, stock.changed, reservation.created, reservation.expired, reservation.converted. Consumes: payment.succeeded via orders (allocate), order.cancelled (release), batch.accepted, return.inspected, scan.recorded.
Permissions: inventory.adjust, inventory.writeoff.approve. Configuration: CHECKOUT_RESERVATION_TTL_MINUTES, STOCK_ADJUST_APPROVAL_QTY, SAMPLE_LOAN_DUE_DAYS. Errors: STOCK_INSUFFICIENT, STOCK_LOCK_TIMEOUT.
Business rules: BR-STK-001, BR-STK-002, BR-STK-004..007, BR-CHK-003 (../../product/BUSINESS_RULES.md).
Contracts: [stage-d-and-e.md](../../api/contracts/stage-d-and-e.md). Routes tagged with module `inventory` in those files.

## Requirements
Requirement IDs are `INV-NNN`. Stage tag shows when to implement. Acceptance criteria are Given/When/Then and become tests first.

| ID | Stage | Requirement | Acceptance |
|---|---|---|---|
| INV-001 | [0] | stock_levels buckets are derived from append-only stock_movements and can be rebuilt. | Given a sequence of movements, when levels are rebuilt, then they equal the stored levels. |
| INV-002 | [0] | Reservation uses a conditional update (available >= qty); stock never goes negative. | Given 1 available unit, when two concurrent reservations of 1 execute, then exactly one succeeds and the other gets STOCK_INSUFFICIENT. |
| INV-003 | [0] | Reservations have a TTL; a sweeper releases expired reservations using database state; correctness does not depend on Redis. | Given an ACTIVE reservation past expiry and Redis down, when the sweeper runs, then it is EXPIRED and stock released. |
| INV-004 | [0] | On verified payment reservations convert to allocations; shipping decrements allocated stock. | Given an approved order, when the line ships, then allocated decreases by qty and a SHIP movement exists. |
| INV-005 | [A] | Quality buckets (inQc, bGrade, quarantined, returnedPending) change only through receiving and return decisions. | Given a batch inQc, when accepted, then quantity moves to available with QC_ACCEPT. |
| INV-006 | [A] | Adjustments need a reason code; above the threshold they require approval; write-offs always require approval. | Given an adjustment threshold of 10, when an adjustment of 20 is submitted, then it stays pending until a different staff member approves. |
| INV-007 | [A] | Cycle counts are blind; variance above the threshold needs recount and approval. | Given a counted quantity differing by 3, when submitted, then a recount is required before an ADJUST posts. |
| INV-008 | [A] | Creator samples move to loaned and back; overdue loans are flagged. | Given a loan past due, when the daily job runs, then the loan is flagged overdue. |
| INV-009 | [A] | Low-stock and out-of-stock alerts per size; sizes with zero availability are flagged to search. | Given a colour with multiple sizes, when available drops to 0 on one size, then stock.changed carries any_available false for the colour only if all sizes are 0. |
| INV-010 | [A] | Returned items restock by grade: A→available, B→bGrade, C→cleaning then A or B, D→write-off. | Given grade D, when inspected, then a WRITE_OFF movement posts with approval. |
| INV-011 | [A] | A nightly job compares levels with movements and raises exceptions. | Given a manual row edit, when the job runs, then an exception is raised. |
| INV-012 | [E] | Second stock location (showroom) supported by data. | Given a showroom location flagged not sellable, when stock is added there, then public availability ignores it; given it is flagged sellable, then it counts only for pickup offers and allocation still prefers the warehouse unless configured. |
| INV-013 | [E] | Stock moving between locations uses an in-transit bucket: dispatch moves quantity from source available to in transit, receipt moves it to the target; nothing is available in both places and stock never goes negative. | Given a transfer of 5 units dispatched but not received, then the source is down 5, in transit is 5 and the target is unchanged; after receipt the target is up 5 and in transit is 0. |

## State machines
See ../../architecture/STATE_MACHINES.md for this module's machines. Transitions not listed are illegal.

## Out of scope for the current stage
Everything tagged with a later stage. Keep the interfaces compatible; do not build it.
