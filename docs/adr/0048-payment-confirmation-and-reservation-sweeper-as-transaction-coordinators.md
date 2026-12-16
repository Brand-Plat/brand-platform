# ADR-0048: Payment confirmation and the reservation sweeper as named transaction coordinators

Status: Accepted
Stage: 0
Date: 2026-12-16
Owner: Repository owner
Supersedes: None
Superseded by: None
RFC/Issue: None

## Context
ADR-0035 makes checkout order placement the one transaction allowed to span several modules' aggregates, through a caller-owned `TransactionContext`. Its item 6 leaves payment confirmation to the persisted payment saga. `CONSISTENCY_AND_SAGAS.md` §2 step 4 nevertheless requires one transaction that confirms the attempt, marks the intent `SUCCEEDED`, converts the reservations and their stock, approves the order and allocates its lines, posts the ledger entry and writes the outbox. §3 requires the reservation sweeper to release stock, expire reservations and expire unpaid orders together. Both must be atomic: a crash between converting stock and approving the order would leave stock allocated to an unapproved order, and a sweeper that released stock without cancelling the order would let it be approved later with no stock. The rule register (R-DDD-004) and the `aggregate-design` skill allow a multi-aggregate transaction only when an ADR names it, so without this decision reviewers must refuse the documented Stage 0 design.

## Decision
1. **Two more coordinators.** The payment confirmation step (`CONSISTENCY_AND_SAGAS.md` §2 step 4, including the re-reserve path of step 5) and the reservation expiry sweeper (§3) are named transaction coordinators, with the same rules as ADR-0035 items 2, 3 and 5: one PostgreSQL transaction, an explicit caller-owned `TransactionContext` passed to each module facade, no access to another module's tables, and no provider call inside the transaction.
2. **Owners.** The payment confirmation coordinator lives in `payments/infra`; the sweeper lives in `inventory/infra`. Neither lives in `domain/`.
3. **One lock order for all three coordinators**, so they cannot deadlock against each other or against checkout: idempotency or inbox row → payment intent and its attempt → reservations of the order → stock rows ordered by `offerId` → order and lines → ledger. Checkout only inserts its reservations and intent, so it keeps ADR-0035's order (idempotency → stock by `offerId` → order). The sweeper takes reservations with `FOR UPDATE SKIP LOCKED` and reads the payment intent's status without locking it. Statement and lock timeouts apply, and a lock timeout fails the whole transaction for retry.
4. **Races resolve on the reservation row.** When confirmation and the sweeper reach the same reservation, whichever locks it first wins. Confirmation that finds it `EXPIRED` takes the re-reserve or auto-refund path of §2 step 5; the sweeper that finds it `CONVERTED` skips it.
5. **No other exceptions.** Any further transaction across aggregates of different modules needs its own ADR.

## Consequences
- The documented Stage 0 payment confirmation and sweeper designs are now consistent with R-DDD-004, and reviewers check them against this lock order.
- `inventory`, `orders`, `payments` and `ledger` facades expose `tx`-accepting methods for these steps as well as for checkout.
- Integration tests cover confirmation racing the sweeper on one reservation (INV-002, INV-003 and the `CONSISTENCY_AND_SAGAS.md` §10 failure matrix).
- Before this code is written, T0-064 adds what these steps still lack: a column linking a reservation to its order (`DATA_SCHEMA.md` links it only to the checkout session), and legal order and line transitions for the late-success re-reserve path.

## Revisit trigger
Extraction of any participating module into a separate database or service (Stage D/E, ADR-0001), or a measured lock-wait problem in these transactions during a campaign.
