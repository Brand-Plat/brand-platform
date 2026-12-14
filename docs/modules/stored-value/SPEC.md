# Stored value (gift cards and store credit) — specification

## Purpose
Digital gift cards and optional store credit: issue, deliver, redeem, expire and refund into closed-loop single-merchant balances, with ledger postings and fraud controls.

## Source of knowledge and reference study
Volume 4 revised and Volume 6 revised (gift-card mechanics); Saleor and Medusa gift-card modules as design comparison only.

## Ethiopia notes
Stored-value regulation in Ethiopia is unresolved (counsel and the National Bank of Ethiopia position are open items); the design is closed-loop, single-merchant, no cash-out (BR-SV-001) to stay outside wallet licensing, which must be confirmed. VAT timing on gift cards (at sale or at redemption) is TO CONFIRM (STORED_VALUE_VAT_TIMING).

## Data, events, permissions
Tables: [B] stored_value.stored_value_accounts, stored_value_entries, gift_cards; [E] loyalty_programs, loyalty_entries, corporate_card_orders.
Schema DDL: [DATA_SCHEMA_STAGE_B_TO_E.md](../../architecture/DATA_SCHEMA_STAGE_B_TO_E.md) (Stage B and Stage E).
Publishes: storedvalue.issued, storedvalue.redeemed, storedvalue.expired; [E] loyalty.accrued, loyalty.expired. Consumes: payment.succeeded, refund.succeeded, return.inspected.
Permissions: storedvalue.view, storedvalue.adjust, storedvalue.void. Configuration: GIFT_CARD_DENOMINATIONS_MINOR, GIFT_CARD_MIN_MINOR, GIFT_CARD_VALIDITY_MONTHS, GIFT_CARD_DAILY_PURCHASE_LIMIT_MINOR, GIFT_CARD_ALLOW_CASH_OUT, STORED_VALUE_VAT_TIMING, GIFT_CARD_CODE_MAX_FAILURES. Errors: STORED_VALUE_INSUFFICIENT, STORED_VALUE_CODE_INVALID, STORED_VALUE_LOCKED, APPROVAL_REQUIRED, RESOURCE_NOT_FOUND, STATE_INVALID_TRANSITION, VALIDATION_INVALID_PHONE_ET.
Business rules: BR-SV-001..005, BR-PRC-007 ([BUSINESS_RULES.md](../../product/BUSINESS_RULES.md)).
Contracts: [stage-d-and-e.md](../../api/contracts/stage-d-and-e.md), [stored-value.md](../../api/contracts/stored-value.md). Routes tagged with module `stored-value` in those files.

## Requirements
Requirement IDs are `SVL-NNN`. Stage tag shows when to implement. Acceptance criteria are Given/When/Then and become tests first. First drafts: refine at the start of the stage that implements them.

| ID | Stage | Requirement | Acceptance |
|---|---|---|---|
| SVL-001 | [B] | Gift cards are digital only, in fixed denominations plus a custom amount above GIFT_CARD_MIN_MINOR, with long validity (GIFT_CARD_VALIDITY_MONTHS). | Given a custom amount below the minimum, then VALIDATION_FAILED. |
| SVL-002 | [B] | Purchase flows through normal checkout and payment; the card is issued only after payment.succeeded; state per machine 16. | Given payment failure, then no card is issued. |
| SVL-003 | [B] | Delivery to the recipient by SMS or email at a chosen date; message and sender name are moderated and free of personal data in logs. | Given a scheduled date, then delivery occurs in Addis time. |
| SVL-004 | [B] | Codes are generated with high entropy, stored hashed, shown once; wrong attempts increment a counter and lock after GIFT_CARD_CODE_MAX_FAILURES (BR-SV-003). | Given repeated wrong codes, then STORED_VALUE_LOCKED. |
| SVL-005 | [B] | Redeeming a card at checkout creates a REDEEM entry in the checkout transaction; partial use leaves the remainder; gift cards cannot buy gift cards (BR-SV-002). | Given a basket of gift cards, then redemption is refused. |
| SVL-006 | [B] | Refunds to a purchase made with stored value go back to stored value; refunds of a gift-card purchase are limited by policy and require approval. | Given a refund to stored value, then a CREDIT entry posts. |
| SVL-007 | [B] | Purchase limits per customer per day and month with review above a threshold (BR-SV-004); limits come from configuration. | Given the daily limit, then further purchases are refused. |
| SVL-008 | [B] | Expiry and unredeemed-balance treatment is configuration-driven and TO CONFIRM (BR-SV-005); expiry reminders are sent before expiry. | Given a card near expiry, then a reminder is sent. |
| SVL-009 | [B] | Store credit (optional, never forced) issues from refunds the customer chooses to take as credit, with the same entry model. | Given a customer choosing credit, then a credit account exists with an entry. |
| SVL-010 | [B] | Ledger postings for issue, redeem, expire and refund follow PAYMENTS_AND_LEDGER.md liability accounts. | Given an issue, then the liability account is credited. |
| SVL-011 | [B] | Staff can look up a gift card by masked code or id, read its ledger, and void or adjust it with a reason; void and adjustment need a second approver; the full code is never shown after issue. | Given a void request by one staff member, then APPROVAL_REQUIRED; given the same person approving, then APPROVAL_SELF_NOT_ALLOWED; given another approver, then the card is VOIDED and a ledger entry exists. |
| SVL-012 | [E] | Loyalty: points accrue on delivered net spend excluding gift-card portions, expire by a programme rule, and redeem as stored-value tender; programme versions are immutable and need approval; the points ledger is append-only. | Given a delivered order of ETB 2,000 net with a programme of 1 point per ETB 100 and a gift-card portion of ETB 500, then 15 points accrue; given a later return of one line, then the points for that line are reversed. |
| SVL-013 | [E] | Corporate gift cards are issued in bulk only after the invoice payment is confirmed by finance; codes are delivered once through the agreed secure channel; cards stay unusable until payment is confirmed. | Given an order whose payment is not confirmed, then no card can be redeemed; given confirmation, then the stated quantity of cards is issued once. |
| SVL-014 | [E] | Ledger postings for loyalty points liability, points expiry and corporate card sales follow PAYMENTS_AND_LEDGER.md liability accounts; treatment is TO CONFIRM with the accountant before activation. | Given points earned and later expired, then the liability account returns to its prior balance and the journal balances. |

## State machines
See ../../architecture/STATE_MACHINES.md for this module's machines. Transitions not listed are illegal.

## Out of scope for the current stage
Everything tagged with a later stage. Keep the interfaces compatible; do not build it.
