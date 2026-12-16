---
name: business-logic-patterns
description: Use when starting a module's business logic, planning how to implement a requirement, deciding whether to build or integrate a capability, choosing between a simple script, active-record-style code and a rich domain model, considering event sourcing, or deciding what kind of tests a module needs most.
---

# Business-logic patterns

Not every module deserves the same design. The creator looks that set this shop apart need careful modelling. Sending an SMS needs a good adapter and nothing more. Over-design a simple module and it becomes slow to change; under-design a core one and it fills with bugs. Source: Khononov, Learning Domain-Driven Design, chapters 1, 5, 6, 7, 10 and 11.

## 1. Name the subdomain type

| Type | Meaning | Here (a starting point; the spec and the founder decide) |
|---|---|---|
| Core | What we do differently from competitors | Creator looks and "Get my style" (curated by admins); the trust that replaces cash on delivery: real photos, accurate sizes and measurements, quality control before dispatch, the delivery code, fast refunds; owning and buying our own stock |
| Supporting | Needed, built in-house, no edge in itself | Warehouse tasks, returns handling, support cases, promotions, notifications' templates |
| Generic | Solved problems everyone does the same way | Payment processing, SMS delivery, fiscal registration, maps and place search, search engines, observability |

Record the type in the plan. (R-DDD-001) A generic capability is integrated behind a seam (`PaymentProvider`, `NotificationProvider`, `FiscalAdapter`, `MapSource`, `SearchIndex`), never built. Ledger and VAT logic are supporting, but they carry legal and money risk, so they get the strictest design anyway.

## 2. Choose the pattern by complexity

| Pattern | Fits | Here |
|---|---|---|
| Transaction script | A few simple steps, little state | Config reads, analytics intake, simple admin lookups |
| Active-record style | Mostly data entry with simple validation | Brands, size charts, content blocks, synonyms |
| Domain model (aggregates, value objects, domain services) | Complex invariants and lifecycles | Cart, order, payment intent, refund, reservation, return, journal entry, invoice, approval, creator look |

Money, stock, order and fiscal logic always use a domain model. (R-DDD-002) Whichever pattern you choose, the layering stays the same: plain TypeScript in `domain`, persistence in `infra`.

## 3. Event sourcing is not the default

Event sourcing rebuilds an aggregate's state by replaying its events. It is powerful and hard to change. This project instead keeps current state in tables, with append-only records beside it: order events, stock movements, ledger journals, audit rows. Do not make an aggregate event-sourced without an ADR. (R-DDD-003)

## 4. Test where the risk is

- Domain model: mostly unit tests of the domain (the pyramid).
- Active-record style: mostly integration tests against PostgreSQL.
- Transaction script: a few integration or end-to-end tests.

This matches `testable-design`: unit-test domain logic, cover controllers briefly.

## 5. Re-check as the business changes

A supporting area can become core, for example when returns become a reason customers trust the shop. At each stage gate, re-check whether each module's type and pattern still fit, and refactor deliberately. Do not let a script grow into an unmodelled core. Changing a pattern inside a module is a task; moving a responsibility to another module, or creating a module, needs an ADR and the founder (R-DDD-010).

## By stage

Your stage is the task's `stage`, never later than `CURRENT_STAGE` in docs/STAGES.md. Apply every row up to it. A later row only tells you what to keep compatible; build nothing from it.

| Stage | What applies |
|---|---|
| [0] | Domain models for cart, order, reservation, payment intent, refund, journal entry and invoice stub. Transaction scripts for config and intake. Every provider is a generic subdomain behind its seam, with sandbox or stub adapters. |
| [A] | Creator looks and the closet (core) get a domain model, curated by admins only. Returns, warehouse and quality control (core trust) get state machines. Search uses the generic `SearchIndex` seam. At the 0→A gate, re-check each module's type. |
| [B] | Gift cards, store credit, commissions and payouts are money: domain models with strict invariants. The reconciliation engine is supporting but money-critical. The second payment provider is generic: a second adapter, not new domain logic. |
| [C] | Fit and size advice may become core (it serves "accurate sizes"). Model it carefully once it does. Recommendations start as derived data behind a seam. Reviews and social are supporting. |
| [D] | Creator tiers and campaigns deepen the core. Re-check whether the look and creator model still fits before adding rules to it. |
| [E] | Forecasting and multi-site stock are supporting. Prefer simple, replaceable designs. |

## Project binding

- Differentiators and what we will not do: [COMPANY.md](../../../docs/product/COMPANY.md). A module's rules: its SPEC.md and AGENTS.md under `docs/modules/`.
- Seams for generic capabilities: [ARCHITECTURE.md](../../../docs/architecture/ARCHITECTURE.md) "Seams". Module layering: ADR-0001 and ADR-0004.
- Append-only records instead of event sourcing: [DATA_CONVENTIONS.md](../../../docs/architecture/DATA_CONVENTIONS.md) "Structure". State machines: [STATE_MACHINES.md](../../../docs/architecture/STATE_MACHINES.md).
- Reference projects inform behaviour through oracle tests, never copied code (ADR-0021). That is how a generic or supporting area learns from existing systems.
- Inside a domain model: `aggregate-design` and `entity-integrity`. Between modules: `context-integration`.
