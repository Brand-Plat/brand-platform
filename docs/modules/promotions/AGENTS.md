# Promotions — module guide for agents

Read ../../STAGES.md first. Implement only requirements tagged with the current stage or earlier. This module's first stage is A; do not create code, tables or flags for it while the current stage is earlier.

- Owns tables: [A] promotions.promotions, promotion_codes, promotion_usage (basic); [B] promotion_rules, customer_segments, promotion_budgets
- Publishes events: promotion.applied
- Consumes events: price.changed, catalogue.changed
- May call (facades only): pricing (price snapshot), catalogue (eligibility), attribution (creator codes), permissions
- Business rules: BR-PRC-003..007
- Errors used: PROMO_CODE_INVALID, PROMO_CODE_LIMIT_REACHED, CART_PROMO_EXPIRED, APPROVAL_REQUIRED, CART_EMPTY, CATALOGUE_OFFER_NOT_FOUND, RESOURCE_NOT_FOUND, STATE_INVALID_TRANSITION
- Permissions: promotions.manage, promotions.approve
- Config keys: MARGIN_FLOOR_BPS, PROMO_MAX_STACK, PRICE_COMPARE_AT_MIN_DAYS

## Invariants
- Discounts never exceed the line gross; paid gross never negative
- One automatic price promotion plus at most one code (BR-PRC-005)
- Usage counters change only inside the checkout transaction

## Layout
`apps/server/src/modules/promotions/{domain,infra,http}` with a public `index.ts` facade. Domain code has no framework, database or cross-module imports (see ../../../AGENTS.md).

## Before coding
Read SPEC.md and TESTS.md here, ../../architecture/STATE_MACHINES.md, ../../architecture/DATA_SCHEMA_STAGE_A.md, ../../ethiopia/README.md. Write the acceptance tests first, and keep any migration aligned with the Stage A DDL in DATA_SCHEMA_STAGE_A.md (the SQL tests in tests/sql must still pass).
