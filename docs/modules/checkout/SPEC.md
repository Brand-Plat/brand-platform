# Cart and checkout — specification

## Purpose
Carts, checkout sessions, price re-validation, order review, the checkout transaction and idempotent order placement.

## Source of knowledge and reference study
Medusa and Saleor (cart and checkout flows).

## Ethiopia notes
Prices VAT-inclusive; order review step; seller details and policies shown (Art. 28); wallet-limit messaging; no cash option; landmark and phone required.

## Data, events, permissions
Tables: checkout.carts, cart_lines, checkout_sessions.
Publishes: checkout.started. Consumes: price.changed, stock.changed (cart revalidation).
Permissions: (customer endpoints). Configuration: CART_MAX_QTY_PER_LINE, CHECKOUT_NEW_ACCOUNT_MAX_MINOR, CHECKOUT_RESERVATION_TTL_MINUTES. Errors: CART_PRICE_CHANGED, CART_EMPTY, STOCK_INSUFFICIENT, CHECKOUT_REVIEW_REQUIRED, CHECKOUT_DELIVERY_UNAVAILABLE, PAYMENT_WALLET_LIMIT_EXCEEDED, RISK_REVIEW_REQUIRED.
Business rules: BR-CHK-001..009, BR-PRC-005, BR-PRC-006 (../../product/BUSINESS_RULES.md).

## Requirements
Requirement IDs are `CHK-NNN`. Stage tag shows when to implement. Acceptance criteria are Given/When/Then and become tests first.

| ID | Stage | Requirement | Acceptance |
|---|---|---|---|
| CHK-001 | [0] | Anonymous carts by random cookie id merge into the customer's cart on login. | Given an anonymous cart with a size and a logged-in cart with the same size, when merging, then quantity is summed up to the maximum. |
| CHK-002 | [0] | Cart lines validate size existence and quantity limits (`CART_MAX_QTY_PER_LINE`, default 10, allowed range 1..20, hard DDL safety ceiling 20 per ADR-0037). | Given a maximum line quantity of 10, when quantity 11 is requested, then VALIDATION_FAILED. |
| CHK-003 | [0] | Every cart change and checkout re-prices and revalidates; a changed total returns CART_PRICE_CHANGED with new totals. | Given a price change between cart view and checkout, when checkout runs, then the response includes the new totals and no order is created. |
| CHK-004 | [0] | Checkout session snapshots lines, prices, VAT decomposition, delivery fee and totals; an order-review step precedes payment. | Given a session, when the customer edits the cart, then the session is superseded and a new review is required. |
| CHK-005 | [0] | Placing an order is one transaction per CONSISTENCY_AND_SAGAS §1 with required idempotency key. | Given an idempotency key, when the same checkout request is submitted twice, then one order exists and the second call returns the first response. |
| CHK-006 | [A] | Promotions and one creator code apply per BR-PRC-005 with discount allocation by largest remainder. | Given a cart with one applied code, when a second code is submitted, then the second is rejected with PROMO_CODE_INVALID. |
| CHK-007 | [A] | When the total exceeds the customer's wallet limit the response explains the limit and lists another wallet as the alternative, and split payment from Stage B (CHK-011). | Given a checkout total above the wallet limit, when payment methods are evaluated, then PAYMENT_WALLET_LIMIT_EXCEEDED is returned with alternatives. |
| CHK-008 | [A] | New accounts are capped until the first delivered order; risk decisions can step up or hold the order. | Given a new account without a delivered order, when checkout exceeds the cap, then RISK_STEP_UP_REQUIRED. |
| CHK-009 | [A] | Checkout shows seller identity, total including taxes and fees, delivery time and return policy. | Given an active checkout session, when the checkout view is requested, then all four elements are present in the response. |
| CHK-010 | [A] | Carts expire after 30 days of inactivity; no marketing contact without consent. | Given a stale cart, when the job runs, then status ABANDONED and no message sent. |
| CHK-011 | [B] | Split tender across two methods or stored value with partial-payment states. | Given a gift card covering part of the total, then the remainder is collected before approval. |

## State machines
See ../../architecture/STATE_MACHINES.md for this module's machines. Transitions not listed are illegal.

## Out of scope for the current stage
Everything tagged with a later stage. Keep the interfaces compatible; do not build it.
