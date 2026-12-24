---
name: context-integration
description: Use when one module calls another's facade or reacts to its events, when writing or changing a provider adapter (payment, SMS, fiscal, delivery, maps, identity verification), when a flow spans modules or time (payment confirmation, refund, return, payout), when adding code to a package that modules share, when moving a responsibility, table or event between modules, or when planning analytics datasets or a service extraction.
---

# Context integration

Each module is a bounded context: inside it, words like "order", "stock" or "status" have one exact meaning. Trouble starts where contexts meet. A provider's "PENDING" leaks into our order status, one module reads another's tables, or a flow lives in a chain of handlers nobody can see. Source: Khononov, Learning Domain-Driven Design, chapters 3, 4, 9, 11, 14 and 16.

## How our contexts meet

| Pattern (Khononov) | Here | Rule |
|---|---|---|
| Anticorruption layer | Every provider adapter: payments, SMS, fiscal, delivery, maps, identity verification | Translate the vendor model into ours inside the adapter. No vendor status, field name or error code crosses into domain code, a facade, an event or a table outside the adapter. (R-DDD-007) |
| Open-host service, published language | A module's `index.ts` facade and its catalogue events | Designed for consumers, evolved additively, and the only things other modules depend on. (R-DDD-008) Only catalogue events cross modules, through the outbox. (R-DDD-006) |
| Shared kernel | `packages/domain-et`, `packages/contracts`, `packages/config-ts` | Owned, small and versioned with care. Nothing else is shared between modules. (R-DDD-008) |
| Conformist | Rarely. Only where we take an outside standard as-is (ISO 4217, E.164) | Name it in the module spec. |
| Separate ways | Two modules that need a similar small helper | Duplicate it rather than couple them, unless it is real shared domain knowledge (`domain-primitives`, on DRY). |

## Translation in practice

- The adapter maps each provider status to our payment-intent states (`REQUIRES_ACTION`, `PROCESSING`, `SUCCEEDED`, `FAILED` and so on, STATE_MACHINES.md §4). A status it does not recognise, or no definitive answer, makes the attempt `UNKNOWN` or `TIMEOUT` (attempt states, STATE_MACHINES.md §4), never a guess. The intent then follows its own machine: from `PROCESSING` or `REQUIRES_ACTION` it becomes `UNKNOWN` for reconciliation once the deadline passes.
- Keep the raw provider payload in the adapter's own audit table if the spec needs it, never in domain rows. Keep it scrubbed (`sensitive-data`).
- The capability flags of a seam (`PaymentProvider` supports refunds, partial refunds and so on) are our model of what providers can do. Adding a provider means a new adapter that maps to them, not new branches in domain code.

## Flows across modules and time

A flow that spans modules or waits for an outside party is a persisted saga or process manager. (R-DDD-009)
- Its state lives in a table: current step, `next_attempt_at`, attempts. A recovery job resumes it after a crash.
- Every step is idempotent (`idempotent-effects`), and every step that can fail has a compensation.
- A simple saga reacts to events with commands, like the refund saga. A process manager decides the next step from its state, like returns with eligibility, pickup, inspection and disposition. Use the second when the path branches.
- Never build a flow as a chain of event handlers, each triggering the next, with no record of where the flow stands.

## Boundaries are one-way doors

Adding a module or moving a responsibility, table, event or rule between modules needs an accepted ADR and the founder. It is never a refactor inside a task. (R-DDD-010) If a task seems to need it, stop and write the open question.

## By stage

Your stage is the task's `stage`, never later than `CURRENT_STAGE` in docs/STAGES.md. Apply every row up to it. A later row only tells you what to keep compatible; build nothing from it.

| Stage | What applies |
|---|---|
| [0] | Facades and catalogue events for the Stage 0 modules. Sandbox or stub adapters as anticorruption layers for payments, fiscal and delivery. The payment confirmation and refund sagas and the reservation sweeper (CONSISTENCY_AND_SAGAS.md §2, §3, §5). The shared kernel limited to the owned packages. |
| [A] | Live adapters for payments, SMS, fiscal, delivery, maps and place search, each translating its vendor model. The return flow as a process manager (§6). `SearchIndex` and `AnalyticsSink` behind seams. |
| [B] | The second payment provider is a second adapter behind the same capability flags. Payout and commission flows are sagas under maker-checker. `IdentityVerification` (Fayda) is an adapter for creators and staff only. |
| [C] | Analytical datasets are owned and documented by the module that owns the source data, versioned like events; change capture follows those datasets and never reinterprets another module's tables (ANL-008). (R-DDD-011) |
| [D] | Extract a module into a service only with a measured need (SCALING.md lists the candidates). Its facade becomes the service API, its schema moves whole, and no aggregate, table set or saga is split. (R-DDD-012) |
| [E] | Multi-site stock and the second site reuse the same contexts; transfers are sagas between locations, not shared tables. |

## Project binding

- Facades, seams and the modular monolith: [ARCHITECTURE.md](../../../docs/architecture/ARCHITECTURE.md), ADR-0001 and ADR-0054. "May call" and "Consumes events" per module: each module's AGENTS.md.
- Sagas, compensations and recovery: [CONSISTENCY_AND_SAGAS.md](../../../docs/architecture/CONSISTENCY_AND_SAGAS.md). Event catalogue: [EVENTS.md](../../../docs/architecture/EVENTS.md).
- Provider adapters: [PAYMENTS_AND_LEDGER.md](../../../docs/architecture/PAYMENTS_AND_LEDGER.md), [FISCAL_ADAPTER.md](../../../docs/fiscal/FISCAL_ADAPTER.md) and the module specs. Payment and fiscal changes need a human (AGENTS.md).
- Extraction triggers: [SCALING.md](../../../docs/architecture/SCALING.md). Module boundaries are listed as one-way doors in ARCHITECTURE.md.
- Shape of a facade: `module-design`. Changing a published contract: `schema-evolution`.
