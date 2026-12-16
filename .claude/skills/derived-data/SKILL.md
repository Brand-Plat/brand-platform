---
name: derived-data
description: Use when adding a cache (Redis or in memory) in front of an endpoint, query or page, or when adding or changing a search document or index, a read model, a summary or counter table, a projection, an analytics feed, a report table, change data capture, or a rebuild or reconciliation job; when moving data to OpenSearch or a columnar store; or when deciding which store is the source of truth.
---

# Derived data

Most stores in this shop are copies: the search index, caches, rating summaries, availability flags, analytics and reports. A copy is safe when it is fed from one source in order, can be rebuilt, and is checked. It is dangerous when request code writes it as a second truth. Source: Kleppmann chapters 3, 10, 11 and 12.

## System of record or derived?

Before adding a store, write down which it is. (R-DATA-016)

- **System of record:** module tables in PostgreSQL, written in transactions by the owning module (catalogue, pricing, inventory, orders, payments, ledger).
- **Derived:** everything computed from those. It can be deleted and rebuilt. It is never the input to a money, stock or order decision.

A derived store is written only by its builder: an outbox consumer, a rebuild, or (from Stage C) a change-data-capture consumer. A request handler that updates the order and also the search document is a dual write. One of the two writes will eventually fail without the other. (R-DATA-008)

## Build it to be rebuilt

1. **Fed in order, per entity.** Consume the module's events, apply them in `entity.version` order, and ignore versions you have already applied. On a gap, re-read the entity from its source instead of guessing.
2. **Idempotent apply.** An upsert keyed by the entity id, so replays and re-deliveries are harmless (`idempotent-effects`).
3. **A full rebuild exists from day one.** Rebuild from the source tables, online, into a shadow table or index, then swap. Without one, a bug in the builder means data you cannot fix.
4. **Reconciled.** A scheduled job compares counts and checksums with the source and repairs drift. Drift will happen. (R-DATA-009)
5. **Public data only** in search documents, caches and analytics: pseudonymous ids, no personal data.

## Caches

A cache is derived data with a short memory. (R-DATA-017)

- It has an owner module, a key that includes everything the value depends on (for example the variant, the market and any feature flag that changes it), and either an invalidation event (`catalogue.changed`, `price.changed`, `config.changed`) or a short expiry.
- It has defined behaviour when the cache is down: fall through to the source and degrade, never fail the page. Correctness never depends on Redis.
- It never sits in front of checkout, stock decisions, prices charged or money. Checkout re-prices from `pricing` and reserves from `inventory`.

## Changing the store

Moving derived data to another engine changes the copy, not the truth. (R-DATA-018)
1. Feed the new store from the same ordered change stream.
2. Compare old and new on a judged set or by counts.
3. Switch reads by configuration, and keep the old store until the new one has proved itself.

Dual-writing is acceptable only in this form: fed from the stream, compared, and reconciled.

## By stage

Your stage is the task's `stage`, never later than `CURRENT_STAGE` in docs/STAGES.md. Apply every row up to it. A later row only tells you what to keep compatible; build nothing from it.

| Stage | What applies |
|---|---|
| [0] | Outbox-fed consumers and the config cache (`config.changed`). Reconciliation jobs repair stock levels from movements and ledger balances from journal lines. Keep compatible: `catalogue.changed`, `price.changed` and `stock.changed` already exist so search can be fed later. No search index is built yet. |
| [A] | `PostgresSearchIndex` behind `SearchIndex`, fed by events, with a nightly reconciliation and an online `rebuild()` into a shadow table. Index lag p95 under 5 minutes. Content and storefront caches with invalidation events. First-party analytics events in partitioned PostgreSQL, with Metabase on a read-only replica or user. Campaign mode switches heavy derived features off before checkout degrades. |
| [B] | Reconciliation becomes an engine: provider settlements against bank lines, daily and clean for 30 days. Stored-value balances must equal their ledger accounts, a derived check on the money source of truth. |
| [C] | OpenSearch only if the triggers in SEARCH.md hit: fed from the same events, shadow-compared on the judged query set, flipped by config (R-DATA-018). Columnar analytics through change data capture with daily count reconciliation. Rating summaries, fit summaries, feeds and recommendations are derived read models, rebuildable and consent-gated. |
| [D] | An extracted search indexer, media pipeline or notifications service is a builder of derived data with its own store. It consumes events; it never reads another module's tables. |
| [E] | Forecasting and archival read from derived and archived copies. An archive is derived too: it is written from the system of record and verified against it before anything is removed. |

## Project binding

- Index updates from events, nightly reconciliation, online rebuild and the OpenSearch triggers: [SEARCH.md](../../../docs/architecture/SEARCH.md). The seam is `SearchIndex`, ADR-0007.
- Events as the feed, at-least-once delivery and reconciliation jobs: [EVENTS.md](../../../docs/architecture/EVENTS.md). Columnar store and change data capture: ANL-008 in the `analytics-events` module spec; analytics stack: ADR-0018.
- The hot-path rule (no search, analytics or personalisation in checkout) and campaign mode: [SCALING.md](../../../docs/architecture/SCALING.md). Degradation when Redis or search is down: [RELIABILITY_AND_DR.md](../../../docs/architecture/RELIABILITY_AND_DR.md).
- Personal data never enters derived stores: [DATA_CONVENTIONS.md](../../../docs/architecture/DATA_CONVENTIONS.md) ("Personal-data tags") and AGENTS.md.
