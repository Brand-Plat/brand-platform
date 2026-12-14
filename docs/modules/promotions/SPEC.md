# Promotions — specification

## Purpose
Discount rules, codes and creator codes with eligibility, stacking and exclusions, evaluated in the same pricing pass as checkout so totals are exact and explainable.

## Source of knowledge and reference study
Medusa and Saleor promotion/discount engines for the rule model; implemented independently.

## Ethiopia notes
All discounts are in ETB santim and VAT-inclusive prices; discounts are allocated to lines by largest remainder (docs/ethiopia/MONEY_AND_ROUNDING.md). Advertised discount claims must respect consumer-protection rules on misleading price comparisons (docs/ethiopia/CONSUMER_PROTECTION_ET.md; compare-at rules BR-PRC-003).

## Data, events, permissions
Tables: [A] promotions.promotions, promotion_codes, promotion_usage (basic); [B] promotion_rules, customer_segments, promotion_budgets.
Publishes: promotion.applied. Consumes: price.changed, catalogue.changed.
Permissions: promotions.manage, promotions.approve. Configuration: MARGIN_FLOOR_BPS, PROMO_MAX_STACK, PRICE_COMPARE_AT_MIN_DAYS. Errors: PROMO_CODE_INVALID, PROMO_CODE_LIMIT_REACHED, CART_PROMO_EXPIRED, APPROVAL_REQUIRED, CART_EMPTY, CATALOGUE_OFFER_NOT_FOUND, RESOURCE_NOT_FOUND, STATE_INVALID_TRANSITION.
Business rules: BR-PRC-003..007 (../../product/BUSINESS_RULES.md).
Contracts: [promotions.md](../../api/contracts/promotions.md). Routes tagged with module `promotions` in those files.

## Requirements
Requirement IDs are `PRO-NNN`. Stage tag shows when to implement. Acceptance criteria are Given/When/Then and become tests first. First drafts: refine at the start of the stage that implements them.

| ID | Stage | Requirement | Acceptance |
|---|---|---|---|
| PRO-001 | [A] | Promotion types: percentage off, fixed amount off, free delivery; scopes: all, category, brand, colour; start and end in Addis time stored UTC. | Given a 10% off promotion scoped to category X, when evaluated on a mixed cart, then only X lines are discounted. |
| PRO-002 | [A] | Codes: unique case-insensitive; limits per code and per customer; minimum basket; expiry; creator codes are codes owned by a creator. | Given a code with a per-customer limit of 1, when a customer attempts a second use, then PROMO_CODE_LIMIT_REACHED. |
| PRO-003 | [A] | Evaluation is a pure function (cart snapshot, promotions, code) returning line discounts, delivery discount and explanation lines. | Given a cart snapshot, promotions, and code, when evaluated repeatedly with the same inputs, then the same output is returned. |
| PRO-004 | [A] | Stacking and exclusions follow BR-PRC-005; exclusions by category, brand, sale items and gift cards (BR-PRC-007). | Given a basket containing a gift card, when promotions are evaluated, then no discount applies to the gift card. |
| PRO-005 | [A] | Order-level discounts are allocated across lines by largest remainder; per-line paid gross is then decomposed into net and VAT in domain-et. | Given discount D=100 and weights 1000,2000,3000, when largest-remainder allocation runs, then allocations are 17,33,50. |
| PRO-006 | [A] | Margin guard per BR-PRC-004: a promotion that makes any line price fall below landed cost plus the margin floor (`MARGIN_FLOOR_BPS`) needs approval. | Given a 40% promotion that pushes a line below the margin floor, when activation is requested, then approval is required. |
| PRO-007 | [A] | Usage is reserved at checkout and confirmed at payment success, released on payment failure or expiry; counters stay exact under concurrency. | Given a promotion with remaining limit 1, when two concurrent checkouts reserve it, then one succeeds. |
| PRO-008 | [A] | Expired or exhausted promotions found at checkout return CART_PROMO_EXPIRED with a refreshed cart rather than a silent change. | Given a promotion that ends during checkout, when checkout revalidates, then CART_PROMO_EXPIRED. |
| PRO-009 | [B] | Depth: customer segments, budgets, tiered discounts, buy-more-save-more, bundles. | Given a budget exhausted, then the promotion stops applying. |
| PRO-010 | [B] | Compare-at display rules enforce the minimum live period before a 'was' price shows. | Given a price live for 3 days with minimum 14, then no 'was' price is shown. |

## State machines
See ../../architecture/STATE_MACHINES.md for this module's machines. Transitions not listed are illegal.

## Out of scope for the current stage
Everything tagged with a later stage. Keep the interfaces compatible; do not build it.
