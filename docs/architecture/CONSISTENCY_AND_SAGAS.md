# Consistency, transactions and sagas

## Principles [ALL]
One PostgreSQL primary is the source of truth. Anything that must be atomic is one database transaction. Anything that spans time or systems is a persisted saga (state in a table, resumable after crash). Every step is idempotent. Timers live in the database; jobs only trigger work.

## 1. Checkout transaction [0]
Coordinator: `CheckoutOrderPlacementCoordinator` in `apps/server/src/modules/checkout/infra/` (ADR-0035). The coordinator opens one PostgreSQL transaction (`tx`) and passes that explicit caller-owned `TransactionContext` to each participating module's `index.ts` facade (`inventory`, `orders`, `identity`, `payments`, and `core` idempotency/outbox).
Input: cart, address reference, delivery zone, payment method, `Idempotency-Key`.
1. Look up the idempotency key (`core.idempotency_keys`); return the stored response if present.
2. Re-price every line from `pricing`; validate promotions via `promotions`; compute VAT decomposition and totals with `packages/domain-et`.
3. Compare to the client's displayed total; if different return `CART_PRICE_CHANGED` with the new totals and roll back.
4. Reserve stock via `inventory` facade (`tx`): for each size, in `offerId` order, move the quantity from `available` to `reserved` in one statement, `UPDATE inventory.stock_levels SET available = available - q, reserved = reserved + q, version = version + 1, updated_at = now() WHERE` the offer's row at the selling location `AND available >= q`, and insert the `RESERVE` movement (available → reserved) and the reservation row. Zero rows updated → `STOCK_INSUFFICIENT` (whole transaction rolls back). Raising `reserved` alone would let two buyers reserve the last unit (INV-002).
5. Create sales order (`PENDING_PAYMENT`) and lines (`RESERVED`) with price snapshots via `orders` facade (`tx`), and create the encrypted order contact snapshot via `identity` vault facade (`tx`).
6. Create the payment intent (`CREATED`) via `payments` facade (`tx`) and write the outbox events (`order.placed`, `checkout.started`) to `core.outbox` (`tx`).
7. Commit. Then, strictly **outside** the transaction, call `PaymentProvider` to initiate; record the attempt. A provider failure leaves the intent `CREATED` and the order `PENDING_PAYMENT`; the client may retry with the same idempotency key.
Lock order is always: idempotency row → stock rows ordered by `offerId` → order. Statement and lock timeouts apply (`STOCK_LOCK_TIMEOUT`).

## 2. Payment confirmation saga [0]
Trigger: provider webhook or customer return. Steps:
1. Persist the provider event (dedupe by provider + event id; unique provider reference).
2. Verify authenticity (signature, or lookup when the provider does not sign).
3. Call the provider verify endpoint; require status paid, amount equal to the intent, currency ETB.
4. In one transaction (a coordinator exception named by ADR-0048, with its lock order): attempt → CONFIRMED; intent → SUCCEEDED; if the order is PENDING_PAYMENT and reservations are ACTIVE → convert reservations (`reserved` → `allocated` with an `ALLOCATE` movement; reservation → CONVERTED), order → APPROVED, lines → ALLOCATED; post ledger entry `payment.captured`; write outbox events.
5. If reservations expired: try to re-reserve (never after a failure cancelled the order: refund); success → continue as above; failure → create an automatic refund (maker-checker not required for full refunds of an unfulfillable order, configurable), order → CANCELLED, notify the customer.
6. Deadline: `payment_intents.expires_at` = the order's reservation expiry − `PAYMENT_VERIFY_MARGIN_MINUTES`, set at intent creation and never moved by an extension (BR-PAY-007). No answer = verify unavailable or inconclusive, such as customer approved with settlement pending; still awaiting the customer = unpaid.
   - Before it, no answer → retry per §8, status unchanged.
   - At it, a timeout job (every minute, batches per ADR-0049) calls verify outside any transaction. Paid → steps 3 to 5; definitive failure → FAILED. Otherwise one transaction (coordinator of ADR-0049, Proposed; ADR-0048 lock order) locks the intent and attempt, then the order's reservations. Intent no longer REQUIRES_ACTION or PROCESSING → change nothing. Unpaid → EXPIRED. No answer → UNKNOWN, re-verified after 1, 2, 5, 10, 30 minutes, then hourly, each ±20% jitter (end: Q-035); if every reservation is ACTIVE, extend them once to now + `PAYMENT_UNKNOWN_HOLD_MAX_MINUTES`, never shorter (per-customer limit: Q-034), otherwise hold no stock.
   - Re-verification finding it unpaid → EXPIRED; the same coordinator expires its reservations and order at once (as §3). When the hold runs out, §3 expires the order; the intent stays UNKNOWN and is still re-verified. Only step 5 revives an EXPIRED order.
Mismatches (amount, currency, reference reuse) → intent flagged for review, no approval.

## 3. Reservation expiry sweeper [0]
Every minute, in one transaction per batch (a coordinator exception named by ADR-0048): select ACTIVE reservations past `expires_at` (`FOR UPDATE SKIP LOCKED`, batch of 200), release stock (`reserved` → `available` with a `RELEASE` movement, in `offerId` order), mark EXPIRED, move their orders still PENDING_PAYMENT to EXPIRED, whatever the intent status, emit events. Correctness does not depend on Redis.

## 4. Fulfilment [0]/[A]
Order approved → allocation is already done → warehouse tasks created (Stage A) → pick, pack, handover scans (each an idempotent command with a client scan id) → line transitions → delivery adapter creates shipment → delivery code issued (hash stored; plaintext sent by SMS only) → delivery confirmation.

## 5. Refund saga [0]
Request (customer cancel, return, staff) → compute refundable gross per line and tender from price snapshots (domain-et proration) → approval if required → create credit note via the fiscal adapter (draft before submission) → provider refund (automatic) or MANUAL_REQUIRED → on success post ledger entries, update line and order, notify. Failure paths: provider declines → retry with backoff, then MANUAL_REQUIRED; refund reserve shortage → queued, alert.

## 6. Return saga [A]
Request → eligibility check by policy → approval → pickup booking through the delivery adapter → receipt scan → inspection grade → stock disposition movement → refund saga trigger (risk-based timing).

## 7. Compensations
| Failure | Compensation |
|---|---|
| Provider initiation fails after commit | Intent stays CREATED; client retries; order expires if unpaid |
| Payment verified but allocation fails | Auto-refund; cancel order; alert |
| Fiscal registration fails | Queue and retry; policy decides whether dispatch waits |
| Refund fails | Retry, then MANUAL_REQUIRED with deadline alerts for the statutory window |
| Delivery partner unavailable | Manual-scan fallback; order stays PACKED |
| Worker crash mid-saga | Saga row is the truth; a recovery job resumes steps whose `next_attempt_at` has passed |

## 8. Retry and timeout policy
External calls: timeout 10 s (payments 15 s), up to 3 immediate retries only for idempotent calls, then queued retries with exponential backoff and jitter capped at 1 hour, dead-letter after 24 hours with an alert. UNKNOWN re-verification follows §2 step 6 instead. Circuit breaker per provider; open state routes to the second provider (Stage B) or shows retry or other method.

## 9. Idempotency store
`core.idempotency_keys(scope, key, request_hash, response, status, created_at, expires_at)` unique on (scope, key). Same key and hash → stored response; same key and different hash → 409 `IDEMPOTENCY_KEY_REUSED`. Expiry 24 hours (payments and refunds 7 days).

## 10. Failure matrix to test (S-003, S-006, T0-050)
The cases and where each one's test title lives are in [FAILURE_MATRIX.md](FAILURE_MATRIX.md).
