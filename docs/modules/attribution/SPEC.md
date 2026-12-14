# Attribution and commissions — specification

## Purpose
Record touches from looks and creator codes, attribute orders by a fixed precedence, and (from Stage B) accrue, hold, reverse and pay commissions with statements and payouts.

## Source of knowledge and reference study
Volume 4 revised and BR-CRE-005..007. No open-source reference; the commission ledger follows the same double-entry rules as ledger (docs/architecture/PAYMENTS_AND_LEDGER.md).

## Ethiopia notes
Creator payouts go through Ethiopian wallets or banks (docs/ethiopia/PAYMENTS_ET.md); wallet limits, fees and withholding on creator income are TO CONFIRM. Touch records use random ids, never personal data or raw IPs.

## Data, events, permissions
Tables: attribution.attribution_touches, order_attributions, creator_codes; [B] commission_entries, creator_statements, creator_payouts, payout_batches, withholding_rules ([D] campaignId on touches and order attribution).
Publishes: touch.recorded, order.attributed; [B] commission.accrued, commission.reversed, statement.issued, payout.paid. Consumes: order.placed, line.delivered, return.received, look.published.
Permissions: attribution.view, finance.payout.approve, creators.manage, finance.rules.edit, finance.view. Configuration: ATTRIBUTION_WINDOW_DAYS, COMMISSION_HOLD_DAYS, COMMISSION_PAYOUT_CYCLE, COMMISSION_MIN_PAYOUT_MINOR, CREATOR_WITHHOLDING_ENABLED. Errors: PROMO_CODE_INVALID, STATE_INVALID_TRANSITION, APPROVAL_REQUIRED, CONFLICT_DUPLICATE, RESOURCE_NOT_FOUND.
Business rules: BR-CRE-005, BR-CRE-006, BR-CRE-007, BR-PRC-005, BR-PRC-007 (../../product/BUSINESS_RULES.md).
Contracts: [attribution-and-creator-payouts.md](../../api/contracts/attribution-and-creator-payouts.md). Routes tagged with module `attribution` in those files.

## Requirements
Requirement IDs are `ATT-NNN`. Stage tag shows when to implement. Acceptance criteria are Given/When/Then and become tests first. First drafts: refine at the start of the stage that implements them.

| ID | Stage | Requirement | Acceptance |
|---|---|---|---|
| ATT-001 | [A] | A touch records source (look click, creator code, creator page), creator id, look id, an anonymous visit token and a timestamp; no personal data. | Given a tracked link click, when attribution records the touch, then a touch row exists with a random token and no IP. |
| ATT-002 | [A] | At order placement the order is attributed by precedence: creator code beats last touch within ATTRIBUTION_WINDOW_DAYS, which beats on-site look adds (BR-CRE-005). | Given a creator code and an earlier touch from another creator, when the order is placed, then the code's creator wins. |
| ATT-003 | [A] | Attribution is written once at order placement and never rewritten; it carries the rule that decided it. | Given the same order event delivered twice, when attribution runs, then one order_attribution row exists. |
| ATT-004 | [A] | Creator codes: unique, case-insensitive, owned by one creator, with optional expiry; at most one code per order and no stacking with other codes (BR-PRC-005). | Given two creator codes in a cart, when evaluated, then only one is accepted. |
| ATT-005 | [A] | Gift-card purchases and the gift-card portion of a basket are excluded from attribution (BR-PRC-007). | Given a basket with a gift card and a shirt, when attribution calculates attributable value, then only the shirt is attributable. |
| ATT-006 | [A] | Reports of touches, attributed orders and attributed gross by creator and look are available to staff; no per-customer data. | Given attribution data, when the staff report is queried, then rows are aggregated with a minimum group size. |
| ATT-007 | [B] | Commission accrues per delivered attributable line using the contract rate and the fixed fee rule; scope is look items only unless the contract says otherwise (BR-CRE-007). | Given a delivered look item at 10% of net, then an entry of the configured amount accrues. |
| ATT-008 | [B] | Entries hold for COMMISSION_HOLD_DAYS, become payable after the hold, and are reversed if the line is returned within the hold or clawed back after (machine 15). | Given a return inside the hold, then the entry is REVERSED. |
| ATT-009 | [B] | Self-purchases (creator's own account or verified same person) earn nothing (BR-CRE-006); detection uses risk signals, not personal data in this schema. | Given a flagged self-purchase, then no entry accrues. |
| ATT-010 | [B] | Statements are issued per payout cycle and are immutable; payouts are created in batches that require maker-checker approval and post to the ledger. | Given a payout batch, then a different staff member must approve. |
| ATT-011 | [B] | Withholding on creator income follows the configured rule once counsel confirms it; the default is off and flagged. | Given CREATOR_WITHHOLDING_ENABLED false, then statements show no withholding line. |
| ATT-012 | [D] | Attribution touches may carry a campaign id; an order attributed through a touch with a campaign id records it, using the same precedence as ATT-002 and never rewriting a stored attribution (ATT-003). | Given a look click inside a live campaign followed by an order, when the order is placed, then the stored attribution has the campaign id and the same rule that decided it. |

## State machines
See ../../architecture/STATE_MACHINES.md for this module's machines. Transitions not listed are illegal.

## Out of scope for the current stage
Everything tagged with a later stage. Keep the interfaces compatible; do not build it.
