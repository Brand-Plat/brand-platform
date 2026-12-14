# Cart and checkout — module guide for agents

Read ../../STAGES.md first. Implement only requirements tagged with the current stage or earlier.

- Owns tables: checkout.carts, cart_lines, checkout_sessions
- Publishes events: checkout.started
- Consumes events: price.changed, stock.changed (cart revalidation)
- May call (facades only): catalogue, pricing, inventory, orders, payments, identity (address), delivery (zone fee), risk
- Business rules: BR-CHK-001..009, BR-PRC-005, BR-PRC-006
- Errors used: CART_PRICE_CHANGED, CART_EMPTY, STOCK_INSUFFICIENT, CHECKOUT_REVIEW_REQUIRED, CHECKOUT_DELIVERY_UNAVAILABLE, PAYMENT_WALLET_LIMIT_EXCEEDED, RISK_REVIEW_REQUIRED
- Permissions: (customer endpoints)
- Config keys: CART_MAX_QTY_PER_LINE, CHECKOUT_NEW_ACCOUNT_MAX_MINOR, CHECKOUT_RESERVATION_TTL_MINUTES

## Invariants
- No search, analytics or personalisation calls inside the checkout transaction
- Lock order: idempotency row → stock rows by id → order

## Layout
`apps/server/src/modules/checkout/{domain,infra,http}` with a public `index.ts` facade. Domain code has no framework, database or cross-module imports (see ../../../AGENTS.md).

## Before coding
Read SPEC.md and TESTS.md here, ../../architecture/STATE_MACHINES.md, ../../architecture/DATA_SCHEMA.md (checkout section), ../../ethiopia/README.md. Write the acceptance tests first.
