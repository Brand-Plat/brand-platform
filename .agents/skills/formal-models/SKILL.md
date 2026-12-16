---
name: formal-models
description: Use when changing reservation, payment confirmation, the reservation sweeper, refunds, gift-card or store-credit redemption, or any flow where concurrent requests, jobs or webhooks share money or stock rows; when writing a model-based or race test with fast-check; when an invariant must hold for every ordering of steps; or when a model check finds a counterexample.
---

# Formal models

Example tests check the orderings someone thought to write. The overselling bug the audit found in the reservation statement was the kind they miss: two requests, one row, an unlucky interleaving. For the flows where a race costs money or stock, check every ordering in a stated scope instead. Source: adapted from Lauren Tan's pstack (cursor/plugins, MIT), skills create-formal-verification-skill, maintain-formal-verification-skill and statechart, bound to our stack.

## Which flows get one

A flow gets an exhaustive check when concurrent actors share money or stock state (R-MODEL-001):

| Flow | Actors that race | Invariant |
|---|---|---|
| Reservation | two checkouts for the last unit | INV-002: stock never negative |
| Reservation expiry | sweeper and a late payment confirmation | INV-003, INV-004: the reserved quantity is either released or allocated, exactly once |
| Payment confirmation | webhook, return redirect and status poll for one intent | at most one confirmed attempt per intent (TESTING_GUIDE.md "Required invariants") |
| Refund | two staff refunds, a provider callback | refunds never exceed captured amount per tender |
| Gift card and store credit [B] | two redemptions of one balance | balance equals the sum of entries and the ledger liability |

## Two tools, two questions

- **Does the real code hold under every interleaving we generate?** A fast-check model-based test (ADR-0032): commands for each actor (`reserve`, `confirmPayment`, `sweep`), a small model of the expected state, and `fc.scheduledModelRun` with `fc.scheduler()` so the scheduler interleaves the commands' async steps. Run it against real PostgreSQL in Testcontainers, never an in-memory fake, because the guard is in the SQL.
- **Is the design right for every ordering?** A TLA+ model checked by TLC, for a change to the flow's design (new step, new actor, new lock order). TLA+ and its Java runtime are not in the stack yet: task T0-127 proposes adding them with an ADR. Until it lands, use the model-based test alone and say so.

## What makes one trustworthy

- **One sentence per property, tied to a named invariant.** "Two concurrent reservations of the last unit never both succeed" (INV-002), not "stock is consistent". (R-MODEL-002)
- **Each atomic step is one transaction in the code.** The model's `reserve` step is the single conditional `UPDATE` in CONSISTENCY_AND_SAGAS.md §1, named by file and function. Two model steps for one transaction hide races; one model step for two transactions invents safety. (R-MODEL-002)
- **Able to fail.** Keep a broken variant as a fixture: drop the `available >= q` condition, or split the sweeper's release into two transactions, and show the property failing on it. A check never seen failing proves nothing. (R-MODEL-002)
- **Counterexamples stay findings.** Report the failing sequence as numbered steps in the code's words ("1. checkout A reads available = 1; 2. checkout B ..."). Never loosen the property, shrink the bounds or merge model steps until it passes. Product code changes only through a task. (R-MODEL-003)
- **Honest about scope.** State the bounds (actors, units, commands per run) and the assumptions (read committed, the lock order of ADR-0048). A pass covers that scope, not the system. (R-MODEL-003)
- **Kept in step with the code.** Each model's header lists the files and functions it covers and the commit it was last confirmed against. A diff that touches covered code reruns the check and moves that commit forward only after you confirm the model still describes the code. (R-MODEL-004)

## Reading a result

A failing model-based test prints the seed, the command list and the scheduler's order; shrink it, rerun it with the seed, then rewrite the order as numbered steps. A passing run is reported with its bounds and run count. When a TLA+ model exists, report its shortest counterexample the same way and draw the state graph as Mermaid in the pull request.

## By stage

Your stage is the task's `stage`, never later than `CURRENT_STAGE` in docs/STAGES.md. Apply every row up to it. A later row only tells you what to keep compatible; build nothing from it.

| Stage | What applies |
|---|---|
| [0] | Model-based tests for reservation, expiry and payment confirmation (INV-002 to INV-004, PAY-004 to PAY-006) against real PostgreSQL, each with its broken-variant fixture (R-MODEL-001 to R-MODEL-004). T0-098 adds the exhaustive state-machine check, and T0-127 the TLA+ model of the ADR-0048 transaction coordinators. |
| [A] | Returns and refunds join: refund ceilings per tender, return disposition releasing stock exactly once. The models run nightly with larger bounds. |
| [B] | Gift cards, store credit and the second payment provider: one balance redeemed from two channels, two providers confirming one intent. |
| [C] | Derived data: models of the outbox relay and consumers check that every event is applied once to search and analytics. |
| [D] | An extracted service brings its sagas' models with it; the model covers the network step that was a local transaction before. |
| [E] | The offshore public tier: models cover the switchover so no write is accepted by both sides. |

## Project binding

- Invariants: [TESTING_GUIDE.md](../../../docs/testing/TESTING_GUIDE.md) "Required invariants", INV-001 to INV-006 in [inventory SPEC.md](../../../docs/modules/inventory/SPEC.md), PAY-004 to PAY-006 in [payments SPEC.md](../../../docs/modules/payments/SPEC.md).
- The flows: [CONSISTENCY_AND_SAGAS.md](../../../docs/architecture/CONSISTENCY_AND_SAGAS.md) and ADR-0048 (lock order). State machines: [STATE_MACHINES.md](../../../docs/architecture/STATE_MACHINES.md).
- Test tools and infrastructure: ADR-0032 (fast-check), [TEST_INFRASTRUCTURE.md](../../../docs/testing/TEST_INFRASTRUCTURE.md) (Testcontainers).
- Transactions and isolation: `transactions-and-concurrency`. Invariants as properties: `unit-test-design`.
