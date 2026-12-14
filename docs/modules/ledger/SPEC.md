# Ledger — specification

## Purpose
Double-entry operational subledger: accounts, periods, journal entries and lines, posting rules, invariants, exports.

## Source of knowledge and reference study
Original design (PAYMENTS_AND_LEDGER.md); accountant confirmation.

## Ethiopia notes
Santim integers; VAT lines; fiscal periods on Ethiopian months with explicit instants; ten-year retention proposal; no personal identifiers.

## Data, events, permissions
Tables: ledger.accounts, periods, journal_entries, journal_lines.
Publishes: journal.posted. Consumes: payment.succeeded, line.delivered, refund.succeeded, purchase.received, landed_cost.finalised, return.inspected.
Permissions: finance.view, finance.period.lock, finance.export. Configuration: LEDGER_REVENUE_TRIGGER, LEDGER_COST_METHOD. Errors: SYSTEM_INTERNAL_ERROR (posting failures alert).
Business rules: BR-RFD-002, BR-PRV-001 (../../product/BUSINESS_RULES.md).

## Requirements
Requirement IDs are `LED-NNN`. Stage tag shows when to implement. Acceptance criteria are Given/When/Then and become tests first.

| ID | Stage | Requirement | Acceptance |
|---|---|---|---|
| LED-001 | [0] | Chart of accounts seeded from PAYMENTS_AND_LEDGER.md; periods defined with explicit UTC instants and Ethiopian-month labels. | Given Ethiopian-month periods in UTC, when a posting occurs at a period boundary, then it lands in the correct period by East Africa Time. |
| LED-002 | [0] | Postings are idempotent by (eventType, sourceRef) and balanced per entry per currency, enforced at commit. | Given the same (eventType, sourceRef) event, when posted twice, then one entry exists; given an unbalanced entry, when committed, then it is rejected. |
| LED-003 | [0] | Posting rules exist for payment captured, line delivered, refund approved and succeeded. | Given a delivered order with a discount, when ledger posting rules run, then revenue, discount, VAT and prepayment lines match the snapshot. |
| LED-004 | [0] | Ledger tables are append-only (no UPDATE or DELETE grants). | Given a posted ledger row, when an UPDATE or DELETE is attempted, then permission is denied. |
| LED-005 | [0] | Invariant jobs verify balance, prepayments (captured − recognised − refunded) and idempotency. | Given a corrupted row in a test database, when the invariant job runs, then the job fails loudly. |
| LED-006 | [A] | COGS, inventory, purchases clearing and landed-cost postings with weighted average cost. | Given a received batch with landed cost, when COGS/inventory postings run, then inventory equals the batch landed cost excluding recoverable VAT. |
| LED-007 | [A] | Period close and lock; posting into a locked period is rejected; CSV and JSON exports with account mapping. | Given a locked accounting period, when a late posting arrives, then it is rejected from the locked period and routed to the open period with a reference. |
| LED-008 | [A] | Provider fee and settlement postings from reconciliation. | Given a provider settlement file, when settlement postings run, then bank and PSP clearing balance. |
| LED-009 | [B] | Stored-value, creator commission and withholding postings. | Given a gift card sale, then liability 2200 increases. |
| LED-010 | [B] | Scheduled accounting export and trial balance report. | Given a month end, then totals equal the exported journals. |

## State machines
See ../../architecture/STATE_MACHINES.md for this module's machines. Transitions not listed are illegal.

## Out of scope for the current stage
Everything tagged with a later stage. Keep the interfaces compatible; do not build it.
