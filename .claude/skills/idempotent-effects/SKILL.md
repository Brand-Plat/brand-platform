---
name: idempotent-effects
description: Use when writing or reviewing a webhook handler, an event consumer, a job, the outbox or inbox, an idempotency key, a retry, or any call to a payment, SMS, fiscal, delivery or other outside provider; when a call can time out; or when ordering or deduplicating messages, scans or events.
---

# Idempotent effects

Networks lose replies, workers crash after commit, and providers send the same webhook twice and out of order. Exactly-once delivery is not on offer. What we can build is an effect that happens once, however many times its message arrives. Source: Kleppmann chapters 8, 11 and 12.

## Four facts to design around

1. **No reply means you do not know.** A timeout or reset on `initiate`, `refund` or an SMS send may have worked. Record the attempt as unknown and resolve it with `verify` or lookup, then reconciliation. Never assume failure and try again with a new reference; never assume success. (R-DATA-006)
2. **Everything arrives at least once.** Requests are re-submitted, webhooks are re-sent, the relay re-delivers after a crash and jobs re-run after a timeout. (R-DATA-007)
3. **Order is not guaranteed.** A `paid` webhook can arrive before the intent's commit is visible, or after `expired`. Order by `entity.version` or a database sequence, never by timestamps from different machines. A device or client timestamp is data to store and check, not an ordering. (R-DATA-010)
4. **Two writes are never atomic.** "Update the row, then publish" or "publish, then update" fails in both orders. Only the database transaction is atomic. (R-DATA-008)

## The pattern

1. **One operation id, from the origin, end to end.** The client's `Idempotency-Key`, the provider reference, the event's `eventId`, a warehouse scan's client scan id. Generate it once, where the intent starts. Pass it through, and use it as the provider's idempotency key where the provider has one. (R-DATA-007)
2. **Write the change and its consequences together.** In one transaction: the state change, the `core.outbox` rows for its events and jobs, and the idempotency record. Call providers after commit, from a job that can repeat. (R-DATA-008)
3. **Deduplicate at the consumer.** An inbox keyed by `eventId` and consumer name, the unique `(provider, event id)` on provider events, the unique `(scope, key)` on idempotency keys. Insert the dedupe row in the same transaction as the effect, so "seen" and "done" cannot disagree.
4. **Make the effect itself idempotent.** Use a conditional transition (`WHERE status = 'CREATED'`), idempotent ledger posting by `(eventType, sourceRef)`, or an upsert keyed by the operation id. A repeated message then finds nothing to do and succeeds.
5. **Retry with limits.** Immediate retries only for idempotent calls, then backoff with jitter, a cap, a dead-letter queue and an alert. The schedules are in CONSISTENCY_AND_SAGAS.md §8; do not invent new ones.
6. **Reconcile.** Every outside party and every copy can still drift. A reconciliation job compares with the source and repairs or raises an exception. This is the last line of defence, not an option. (R-DATA-009)

Leases and locks in Redis only reduce duplicate work. A paused worker can wake up still holding a lease that has expired. The dedupe row or conditional write is what keeps the effect single. (R-DATA-005)

## Test it

For each handler, write a test that delivers the message twice, and one that crashes after commit and before enqueue (a worker killed mid-step). Also test out of order, late (after expiry), and on timeout from the provider. These are the cases in CONSISTENCY_AND_SAGAS.md §10. Fake the provider at the adapter (`test-doubles-boundaries`) and use the real database (`integration-testing`).

## By stage

Your stage is the task's `stage`, never later than `CURRENT_STAGE` in docs/STAGES.md. Apply every row up to it. A later row only tells you what to keep compatible; build nothing from it.

| Stage | What applies |
|---|---|
| [0] | Outbox, relay, inbox, idempotency store, provider-event dedupe, the payment confirmation and refund sagas, the sweeper, all against the Chapa sandbox and delivery and fiscal stubs. The failure matrix in CONSISTENCY_AND_SAGAS.md §10 is the test list. |
| [A] | Live providers: Chapa, bank transfer with manual matching, SMS, fiscal registration, the courier. Webhook storms and SMS bursts need per-provider concurrency and queue smoothing. Warehouse scans sync offline with client scan ids and device clocks that are wrong. Basic daily reconciliation runs. The exit gate replays duplicate, late and unknown payment cases. |
| [B] | A second payment provider behind the same `PaymentProvider` interface: operation ids and dedupe are per provider, and failover to it must never double-charge. Automated refunds, payouts in paced batches, and the reconciliation engine with 30 days clean. Mobile apps retry on bad networks with the same keys. |
| [C] | Change data capture feeds the columnar store. Its consumers dedupe and tolerate replays exactly like event consumers. Count reconciliation runs between PostgreSQL and the columnar store. |
| [D] | An extracted service talks over the network, not a shared transaction. Every call between services carries an operation id and is idempotent, and the outbox stays the way state changes leave a module. |
| [E] | Transfers between stock locations and site switching are effects across sites. Each is a saga with an operation id; site failover must not replay effects already done. |

## Project binding

- Sagas, retry policy and idempotency store: [CONSISTENCY_AND_SAGAS.md](../../../docs/architecture/CONSISTENCY_AND_SAGAS.md); the failure matrix: [FAILURE_MATRIX.md](../../../docs/architecture/FAILURE_MATRIX.md). Outbox and queue: ADR-0038.
- Event envelope, at-least-once delivery, inbox, per-entity ordering by `entity.version`, and webhooks that never mutate orders directly: [EVENTS.md](../../../docs/architecture/EVENTS.md).
- Provider capabilities (signed webhooks, lookup, refund mode) and the unknown state: [PAYMENTS_AND_LEDGER.md](../../../docs/architecture/PAYMENTS_AND_LEDGER.md). The `Idempotency-Key` rules for the API: [API_GUIDELINES.md](../../../docs/api/API_GUIDELINES.md).
- Pending and unknown outcomes are states, not errors (`PAYMENT_UNKNOWN_STATE`): `error-design`.
- Events, provider events and dead-letter records never hold personal data; use pseudonymous ids (AGENTS.md).
