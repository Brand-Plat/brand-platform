---
name: aggregate-design
description: Use when deciding what belongs inside an aggregate (order and its lines, cart and its lines, refund, return, journal entry, look), what one transaction may change, how aggregates refer to each other, whether data must be consistent now or can follow by event, or when adding a domain event or a domain service.
---

# Aggregate design

An aggregate is a cluster of objects that must agree with each other at every moment: an order and its lines, a journal entry and its postings. It is the unit of consistency and the unit of a transaction. Draw it too big and every request fights for the same locks. Draw it too small and invariants break between two writes. Source: Khononov, Learning Domain-Driven Design, chapters 6, 7 and 9.

## Find the boundary from the invariant

1. Write the invariant in a sentence. "A journal entry's postings balance." "An order's lines cannot change after placement." "Refunds on a line never exceed what was paid for it."
2. The aggregate is the smallest set of data that sentence needs to be true in one transaction. (R-DDD-005)
3. Anything else that must catch up eventually goes in another aggregate, updated by a domain event, for example search availability after a stock change.

| Aggregate here | Inside | Outside, referenced by id |
|---|---|---|
| Sales order | Lines, price snapshots, status | Customer (pseudonymous id), payment intent, reservations, invoice |
| Cart | Lines (offer id, quantity) | Offers, prices (re-read at checkout) |
| Payment intent | Attempts, status, provider reference | Order |
| Journal entry | Journal lines | Source event reference |
| Reservation | Offer, quantity, expiry, status | Order |

These follow DATA_SCHEMA.md; the module spec decides.

## Rules of the boundary

- **Change through commands.** Outside code calls `order.cancel(reason)`. It never edits lines or status directly (`entity-integrity`). (R-DDD-004)
- **Reference by id.** An order holds `paymentIntentId`, not the intent object. Loading one aggregate never loads another for writing. (R-DDD-004)
- **One aggregate per transaction.** The exceptions are named in an ADR. Three are named: checkout's coordinator (ADR-0035), which spans inventory, orders, identity and payments because overselling and stray payments are worse than the coupling, and payment confirmation and the reservation sweeper (ADR-0048), which share one lock order with it. A fourth, the payment timeout job, is proposed in ADR-0049 and counts once the founder accepts it. A new exception needs its own ADR. (R-DDD-004)
- **Domain services hold logic that belongs to no single aggregate,** for example re-pricing a cart from `pricing`. They live in `domain`, take values in and return values out.

## Domain events

- An aggregate raises an event when something the business cares about happened, named in the past tense: `order.approved`, `reservation.expired`. Do not name events after a technical step (`order.updated`, `row.saved`). (R-DDD-006)
- The event is written to the outbox in the same transaction as the change (`idempotent-effects`).
- A module may use internal events freely. Only events in the catalogue cross modules, and their payloads are additive-only (`schema-evolution`). (R-DDD-006)

## Not event-sourced

Current state lives in tables, and order events, stock movements and ledger journals are append-only records beside it. Do not rebuild an aggregate's state from its events without an ADR. (R-DDD-003)

## By stage

Your stage is the task's `stage`, never later than `CURRENT_STAGE` in docs/STAGES.md. Apply every row up to it. A later row only tells you what to keep compatible; build nothing from it.

| Stage | What applies |
|---|---|
| [0] | Order, cart, reservation, payment intent, refund, journal entry, invoice stub and approval as aggregates, with the checkout, payment confirmation and sweeper coordinators as the ADR-named exceptions (ADR-0035, ADR-0048), and the payment timeout job once ADR-0049 (Proposed) is accepted. The Stage 0 events in EVENTS.md. |
| [A] | Return case, inspection, warehouse task, purchase and receipt, look and support case. Campaign traffic punishes large aggregates: keep hot ones (a stock row per offer and location) small. |
| [B] | Gift card and store credit (balance plus entries, never negative), commission statement and payout batch. Each balance is its own aggregate. Never put them inside the customer aggregate. |
| [C] | Review, vote, follow, board and fit feedback: many small aggregates, with summaries as derived data, not as fields of the product aggregate. |
| [D] | An aggregate never spans two services. If an extraction would split one, the boundary is wrong. |

## Project binding

- Table ownership and shapes: [DATA_SCHEMA.md](../../../docs/architecture/DATA_SCHEMA.md) and each module's AGENTS.md ("Owns tables", "Invariants").
- The checkout coordinator and caller-owned transaction: ADR-0035 and [CONSISTENCY_AND_SAGAS.md](../../../docs/architecture/CONSISTENCY_AND_SAGAS.md) §1.
- Events: [EVENTS.md](../../../docs/architecture/EVENTS.md) and [EVENT_SCHEMAS.md](../../../docs/architecture/EVENT_SCHEMAS.md). Lifecycles: [STATE_MACHINES.md](../../../docs/architecture/STATE_MACHINES.md).
- Locks and races inside a transaction: `transactions-and-concurrency`. Valid state inside an aggregate: `entity-integrity`.
