# Pricing — specification

## Purpose
VAT-inclusive customer prices per colour and market with validity periods and history, VAT classes and rates, margin guard against landed cost.

## Source of knowledge and reference study
Medusa (price lists and money amounts); original VAT-inclusive design.

## Ethiopia notes
VAT-inclusive prices (Art. 28 requires total price including taxes); 15% standard rate as data with validity dates; whole-birr prices; rounding per MONEY_AND_ROUNDING.md.

## Data, events, permissions
Tables: pricing.vat_rates, pricing.prices.
Publishes: price.changed. Consumes: landed_cost.finalised (margin guard).
Permissions: pricing.edit, admin.config. Configuration: PRICE_MUST_BE_WHOLE_BIRR, PRICE_COMPARE_AT_MIN_DAYS, MARGIN_FLOOR_BPS. Errors: VALIDATION_FAILED, APPROVAL_REQUIRED.
Business rules: BR-PRC-001..004, BR-PRC-006 (../../product/BUSINESS_RULES.md).

## Requirements
Requirement IDs are `PRC-NNN`. Stage tag shows when to implement. Acceptance criteria are Given/When/Then and become tests first.

| ID | Stage | Requirement | Acceptance |
|---|---|---|---|
| PRC-001 | [0] | A price is VAT-inclusive, in whole birr when PRICE_MUST_BE_WHOLE_BIRR is true, per colour and market with a validity period; periods never overlap. | Given a live price, when a new overlapping period is saved, then the database rejects it. |
| PRC-002 | [0] | The price at a given instant is available through the pricing facade with the compare-at value when valid. | Given a current price and a price scheduled for tomorrow, when today's price is read, then the current one is returned. |
| PRC-003 | [0] | Price changes create new rows (history is immutable), are audited and emit price.changed. | Given an existing price, when a price edit is saved, then the old row remains and a price.changed event is queued. |
| PRC-004 | [0] | VAT rates are data with validity dates per VAT class; decomposition always uses packages/domain-et. | Given a VAT rate change effective next month, when orders before that date are decomposed, then they use the old rate. |
| PRC-005 | [A] | Margin guard per BR-PRC-004: a price below landed cost plus the margin floor (`MARGIN_FLOOR_BPS`) needs approval. | Given a SKU with known landed cost and a margin floor, when a price under landed cost plus the floor is submitted, then APPROVAL_REQUIRED. |
| PRC-006 | [A] | Compare-at price rule: it must exceed the price and have been live for the minimum period. | Given a compare-at price that was never live for the minimum period, when saved, then it is rejected. |
| PRC-007 | [A] | Scheduled price changes with start and end times for sales. | Given a sale ending at 23:59 local time, when the clock passes 23:59 local time, then the price reverts exactly then. |

## State machines
See ../../architecture/STATE_MACHINES.md for this module's machines. Transitions not listed are illegal.

## Out of scope for the current stage
Everything tagged with a later stage. Keep the interfaces compatible; do not build it.
