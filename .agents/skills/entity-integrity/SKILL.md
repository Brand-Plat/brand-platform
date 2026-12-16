---
name: entity-integrity
description: Use when adding or changing a method or command that moves an entity to a new status (ship, cancel, approve, refund, expire or return an order, payment, reservation or return), or when writing or changing an entity or aggregate (order, cart, payment intent, refund, reservation, return, approval, product), its constructor or lifecycle, an update handler that applies request data, a staff edit form's save path, or a business limit on quantities, amounts or attempts.
---

# Entity integrity

An entity holds the state that matters: what was ordered, what was paid, what may still be refunded. It is secure when it can never be invalid. That means it is valid when created, changed only through methods that check the rules, and nothing outside it can reach in. Source: Deogun, Johnsson and Sawano, Secure by Design, chapters 2, 6 and 7.

## Valid from the first moment

- **Construct whole.** A constructor or factory takes everything the entity needs to be valid, as domain primitives, and checks the invariants. Do not create an empty object and set fields one by one. Rehydrating from the database goes through the same checks. (R-SEC-005)
- **Change through intent, not setters.** `line.allocate(reservation)`, not `line.status = 'ALLOCATED'`. An order's status is derived from its lines (STATE_MACHINES.md §1), so it is recomputed, never set. A private field with a public getter and setter is no safer than a public field. (R-SEC-005)
- **Keep collections inside.** Do not return the live array of lines. Return what callers need (`lineCount`, `totalMinor`, a read-only copy), and add or remove lines only through methods. (R-SEC-005)
- **Prefer immutable parts.** Ids, price snapshots, the placed-at time and the customer reference never change after creation, so make them read-only. Only the state that really moves can move.

## Lifecycles in one place

Status is the most attacked part of an entity: approve twice, refund after a full refund, ship a cancelled order. (R-SEC-007)

- Put the transitions in one state object or function per entity, matching STATE_MACHINES.md. Every method that acts asks it first.
- Test every legal transition and every illegal one as refused in the domain. The database only checks allowed values, so also test that the conditional status write (`WHERE status = $from`) refuses a second concurrent transition (`transactions-and-concurrency`).
- A transition that depends on another entity (approve only if payment is confirmed) takes that entity's state as an argument; it does not reach for it.

## Requests never write fields directly

Parse each request into a command with exactly the fields that caller may set. (R-SEC-006)
- A customer updating their cart may send `offerId` and `quantity`. They may not send `unitPriceMinor`, `status` or `customerId`; those come from the server.
- A staff edit form maps to a command per action ("change title", "change category"), not a generic patch of the row.
- Never write `{...body}` into an insert, an update or an entity constructor. Every field that reaches the database came from code that decided it.

## Limits are domain rules

The "anti-Hamlet" bug in the book is a negative quantity that refunds money. (R-SEC-008)
- Quantities, amounts, counts per period and step-up thresholds are checked in the domain. The request schema and the UI check them too, for user experience only.
- Test zero, negative, one past the limit and huge values against the facade directly, not only through the form.
- A limit that can be configured still has a hard ceiling in the database (ADR-0037 is the model).

## By stage

Your stage is the task's `stage`, never later than `CURRENT_STAGE` in docs/STAGES.md. Apply every row up to it. A later row only tells you what to keep compatible; build nothing from it.

| Stage | What applies |
|---|---|
| [0] | Cart, order, order line, reservation, payment intent, refund, approval and journal entry as entities with the state machines in STATE_MACHINES.md. Cart line quantity is limited in the domain, by configuration, and by the DDL ceiling. Maker-checker approvals check that the maker is not the checker, in the domain and the database (PRM-003). |
| [A] | Returns, inspections, warehouse tasks and scans, purchases and receipts, creator looks (admin-curated: no creator can set any field) and support cases. Staff bulk edits are commands per row, each checked. |
| [B] | Gift cards and store credit (balance never negative, redemption limits, lockouts), promotions depth (stacking rules in the domain), payout batches and commission adjustments under maker-checker. |
| [C] | Reviews, votes and moderation decisions: one vote per customer, and moderation as a lifecycle. |
| [D] | An entity never spans two services. If extraction splits one, the boundary is wrong; redesign it first (`module-design`). |

## Project binding

- Lifecycles and illegal transitions: [STATE_MACHINES.md](../../../docs/architecture/STATE_MACHINES.md). `version` columns and audit rows for staff changes: [DATA_CONVENTIONS.md](../../../docs/architecture/DATA_CONVENTIONS.md).
- Permissions, maker-checker and audit: [IDENTITY_AND_SESSIONS.md](../../../docs/architecture/IDENTITY_AND_SESSIONS.md) and the `permissions` module spec (PRM-002 re-checks sensitive commands in the domain), a founder-owned path.
- Quantity limit and hard ceiling: ADR-0037. Business rules per module: each module's SPEC.md. If a limit is not specified, add an open question.
- Concurrent changes to the same entity: `transactions-and-concurrency`. Values inside entities: `domain-primitives`.
