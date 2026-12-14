# ADR-0041: Checkout transaction coordinator and caller-owned transaction context

Status: Accepted
Stage: 0
Date: 2026-12-04
Owner: Repository owner
Supersedes: None
Superseded by: None
RFC/Issue: DA-007

## Context
`ARCHITECTURE.md` and `CONSISTENCY_AND_SAGAS.md` require checkout order placement (`CHK-005`) to execute atomically in one PostgreSQL transaction across pricing, promotions, stock reservation (`inventory`), order and line creation (`orders`), encrypted order-contact snapshot (`identity` vault), payment intent creation (`payments`), and outbox event insertion (`core.outbox`). At the same time, ADR-0001 and `AGENTS.md` prohibit cross-module table access, require communication through module facades (`index.ts`) or events, require `domain/` to stay framework-free, and prohibit global or ambient transaction state.

## Decision
1. **Explicit coordinator:** The `checkout` module owns the atomic order-placement coordinator (`CheckoutOrderPlacementCoordinator`) in `apps/server/src/modules/checkout/infra/` (application/infra orchestration layer, never in `domain/`).
2. **Explicit caller-owned transaction context:** The coordinator opens one PostgreSQL transaction (`db.transaction().execute(async (tx) => ...)`) and passes an explicit `TransactionContext` (`tx`) parameter to each participating module's public `index.ts` facade method. Global or ambient transaction state (such as `AsyncLocalStorage` transaction propagation) is forbidden.
3. **Preserved table ownership:** The coordinator orchestrates the sequence but never accesses another module's tables directly. Each participating module's facade delegates to its own `infra/` repository using the caller-owned `tx` handle:
   - `core` idempotency store: claim/check `core.idempotency_keys`
   - `pricing` / `promotions`: read prices and validate promotions (read-only within `tx` or prior to lock acquisition)
   - `inventory`: reserve stock (`inventory.stock_levels`, `inventory.reservations`)
   - `identity`: create encrypted order-contact snapshot (`identity_vault.order_contacts`)
   - `orders`: create sales order and lines (`orders.sales_orders`, `orders.order_lines`, `orders.order_events`)
   - `payments`: create payment intent (`payments.payment_intents`)
   - `core` outbox: write `order.placed` and `checkout.started` (`core.outbox`)
4. **Deterministic lock order and timeouts:** Within the single PostgreSQL transaction, locks are acquired in deterministic order: `idempotency row -> stock rows ordered by offerId -> order`. Statement and lock timeouts (`STOCK_LOCK_TIMEOUT`) apply. Any failure (including `STOCK_INSUFFICIENT` or `CART_PRICE_CHANGED`) rolls back the entire transaction.
5. **External provider calls outside the transaction:** Payment provider initiation (`PaymentProvider`) happens strictly **after** the PostgreSQL transaction commits. A provider initiation failure leaves the intent in `CREATED` and the order in `PENDING_PAYMENT` for idempotent retry or sweeper expiry.
6. **Atomic checkout vs. persisted payment saga:** Synchronous order placement is one atomic PostgreSQL transaction. Asynchronous payment confirmation, webhook verification, `UNKNOWN` reconciliation, late success, and refunds belong to the persisted payment saga (`CONSISTENCY_AND_SAGAS.md` §2, §5).

## Consequences
- Module boundaries and framework-free domain rules (ADR-0001, ADR-0004) remain intact while preserving single-transaction atomicity.
- Participating module facades (`inventory`, `orders`, `identity`, `payments`) expose `tx`-accepting facade methods for checkout coordination.

## Revisit trigger
Extraction of any participating module into a separate database or service (Stage D/E, ADR-0001).
