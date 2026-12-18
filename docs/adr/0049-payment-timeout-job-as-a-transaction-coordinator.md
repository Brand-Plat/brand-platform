# ADR-0049: Payment timeout job as a transaction coordinator

Status: Proposed
Stage: 0
Date: 2026-12-17
Owner: Repository owner
Supersedes: None
Superseded by: None
RFC/Issue: T0-133

## Context
When a payment's deadline passes and the provider gives no answer, two things must change: the intent becomes `UNKNOWN` (owned by `payments`) and the order's reservations are extended once (owned by `inventory`). If they commit separately, the reservation sweeper can run between them and release stock for a payment that has just been given a hold. ADR-0048 item 5 allows no further transaction across aggregates of different modules without its own ADR. The same holds when re-verification finds an `UNKNOWN` intent unpaid: releasing its stock and expiring the order in a separate step would leave held stock for a payment known to be unpaid, so that step runs in the same coordinator.

The alternative is that `payments` commits `UNKNOWN` alone and `inventory` extends the reservations when it handles `payment.unknown`. It needs no exception, but it keeps that race: the sweeper can release the stock before the event is handled.

## Decision
1. **One more coordinator.** This amends ADR-0048 item 5. The payment timeout job (`CONSISTENCY_AND_SAGAS.md` §2 step 6) is a named transaction coordinator: the third in the payment and reservation flow, and the fourth counting checkout (ADR-0035).
2. **Owner.** It lives in `payments/infra`, never in `domain/`.
3. **Same rules as ADR-0048 item 1.** One PostgreSQL transaction, an explicit caller-owned `TransactionContext` passed to each module facade, no access to another module's tables, and no provider call inside the transaction. The job calls the provider's verify endpoint before it opens the transaction.
4. **Same lock order as ADR-0048 item 3.** It locks the payment intent and its attempt, then the order's reservations. When it extends a hold it touches no stock, order or ledger row. When re-verification of an `UNKNOWN` intent finds it unpaid, the same coordinator also expires the order's reservations, releasing their stock in `offerId` order, and expires the order, as the sweeper does; it touches no ledger row. Statement and lock timeouts apply, and a lock timeout fails the whole transaction for retry.
5. **It rechecks under the lock.** If the intent's status changed after the job read it (`REQUIRES_ACTION` or `PROCESSING` at the deadline, `UNKNOWN` on re-verification), for example because a webhook confirmed the payment while the job waited for verify, the job changes nothing.
6. **Bounded batches.** Each run picks at most 200 due intents, oldest deadline first, and holds no lock while it calls verify. Each intent's transaction locks the intent row with `FOR UPDATE SKIP LOCKED`, so a run skips an intent another run is handling, and then waits for the attempt and reservation locks under item 4's lock timeout, never skipping one. If two runs pick the same intent, the later one rechecks the intent's `version` as well as its status, so it changes nothing once the earlier run has committed.
7. **Races with the sweeper resolve on the reservation row.** The job extends the reservations only if every reservation of the order is still `ACTIVE`. Otherwise the sweeper won: the intent still becomes `UNKNOWN` and is re-verified, and the job holds no stock.

ADR-0048 is otherwise unchanged, and any further transaction across aggregates of different modules still needs its own ADR.

## Consequences
- The status change and the hold commit together, so the sweeper never releases stock between them. The cost is one more transaction that spans modules: payments and inventory for the hold, and payments, inventory and orders when re-verification finds an `UNKNOWN` intent unpaid.
- `inventory` exposes facade methods that accept the caller's transaction and extend an order's reservations, or expire them and release their stock; `orders` exposes one that expires the order.
- The job needs the link from a reservation to its order, which T0-064 adds.
- The sweeper expires an unpaid order whatever the intent status, so it no longer needs the read of the intent's status in ADR-0048 item 3.
- The race models of T0-127 gain this job.

## Revisit trigger
Extraction of any participating module into a separate database or service (Stage D/E, ADR-0001), or a measured lock-wait problem in these transactions during a campaign.
