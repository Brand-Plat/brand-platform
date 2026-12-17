# Architecture

Authoritative overview. Detail files in this folder: DATA_SCHEMA.md, STATE_MACHINES.md, EVENTS.md, CONSISTENCY_AND_SAGAS.md, IDENTITY_AND_SESSIONS.md, SEARCH.md, MEDIA.md, PAYMENTS_AND_LEDGER.md, HOSTING_AND_DEPLOYMENT.md, SCALING.md, RELIABILITY_AND_DR.md, OBSERVABILITY.md, MOBILE.md. API inventory: ../api/API_SURFACE.md. Stage tags apply to every section.

## Contents

- [Principles \[ALL\]](#principles-all)
- [Topology \[A\]](#topology-a)
- [Modules (names are final; tags show first stage)](#modules-names-are-final-tags-show-first-stage)
- [Seams (interfaces that must exist from the stage shown)](#seams-interfaces-that-must-exist-from-the-stage-shown)
- [Consistency and events \[ALL\]](#consistency-and-events-all)
- [Data residency map \[ALL\]](#data-residency-map-all)
- [One-way doors (decide with extra care, document in an ADR before building) \[0\]](#one-way-doors-decide-with-extra-care-document-in-an-adr-before-building-0)
- [Failure and degradation \[A\]](#failure-and-degradation-a)
- [Related documents](#related-documents)

## Principles [ALL]
1. Correctness before scale. Orders, stock, payments, ledger and invoices live in one strongly consistent PostgreSQL primary. Search, caches, analytics and any public tier are eventually consistent copies.
2. Modular monolith with hard boundaries, extractable later. One deployable at launch, separate schemas per module, no cross-module table access, communication through facades and events.
3. Every external effect is idempotent and reconcilable: payments, invoices, SMS, refunds, deliveries.
4. Contract-first: Zod schemas in `packages/contracts` generate OpenAPI and typed clients for storefront, mobile, back-office and warehouse.
5. Design for the failures we will actually have: late and duplicate webhooks, power cuts, slow links, a courier that does not report, a provider outage.
6. Single market now, market-ready schema (`market_id`, `currency` constants).
7. Seams before scale: every component that will be swapped later sits behind an interface from day one.

## Topology [A]
```mermaid
flowchart TB
  subgraph Clients
    W[Storefront - Next.js]
    M[Mobile - Expo, Stage B]
    A[Back-office]
    H[Warehouse app]
  end
  subgraph Onshore["Ethiopia (authoritative)"]
    EDGE[Caddy: TLS, routing, limits]
    API[apps/server HTTP entrypoint]
    WRK[apps/server worker entrypoint]
    PG[(PostgreSQL primary + replica)]
    RD[(Redis-compatible store: cache, rate limits, locks)]
    OBJ[(Telecloud OBS)]
    OBS[Observability: Prometheus, Grafana, Loki, GlitchTip]
    BAO[OpenBao]
  end
  W --> EDGE
  M --> EDGE
  A --> EDGE
  H --> EDGE
  EDGE --> API
  API --> PG
  API --> RD
  API --> OBJ
  API -->|outbox| PG
  PG -->|relay| WRK
  WRK --> RD
  WRK --> PG
  API --> BAO
  API --> OBS
  WRK --> OBS
```

## Modules (names are final; tags show first stage) 
| Module | Owns | Publishes events | Stage |
|---|---|---|---|
| identity | customers, staff, sessions, devices, identity vault | user.registered, login.flagged | 0 |
| permissions | roles, permissions, approvals, audit log | approval.requested | 0 |
| catalogue | product models, colours, sizes, attributes, size charts, origin | catalogue.changed | 0 |
| media | media assets, provenance, derived sizes | media.ready | A |
| pricing | prices, price history | price.changed | 0 |
| promotions | promotions, codes, creator codes | promotion.applied | A (depth B) |
| inventory | stock ledger, reservations, locations, quality statuses | stock.changed | 0 |
| purchasing | purchase log, inbound parcels, claims, landed cost | purchase.received | A |
| receiving-qc | receipts, inspections, batches, nonconformance | batch.accepted | A |
| checkout | carts, checkout sessions | checkout.started | 0 |
| orders | sales orders, fulfilment orders, lines | order.approved, line.shipped | 0 |
| payments | intents, attempts, refunds | payment.succeeded, refund.submitted | 0 |
| stored-value | gift cards, store credit, entries | storedvalue.redeemed | B |
| returns | return cases, inspections | return.received | A (depth B) |
| ledger | accounts, journals, periods, exports | journal.posted | 0 |
| invoicing | invoices, credit notes, fiscal queue | invoice.registered | 0 (stub), A |
| creators | creators, looks, closet (follows moved to social, ADR-0029); [D] tiers, look-ranking rules, bulk imports | look.published | A (admin-curated) |
| attribution | touches, order attribution, commissions, statements, payouts | commission.accrued | A (touches), B (money) |
| content | page blocks, policies, campaigns | content.published | A |
| notifications | templates, delivery log, preferences | — | A |
| search | `SearchIndex` implementation, index jobs | index.updated | A |
| support | cases, notes, audited view-as | case.opened | A |
| risk | rules, decisions, labels | risk.decision | A |
| reviews | reviews, votes, reports, moderation decisions | review.published, review.rejected | C |
| saved-items | saved items, boards, [E] board shares | — | C |
| social | follows, feed read | — | C |
| fit | fit feedback, fit summaries | fit.summary_changed | C |
| recommendations | related lists, recommendation models, consent-gated profiles | — | C |
| config | feature flags, remote config, app version gate | config.changed | 0 |
| delivery | delivery adapter, zones, delivery code, events | delivery.status_changed | 0 (stub), A |
| analytics-events | first-party event intake | — | A |
| warehouse | tasks, scans (offline sync API) | scan.recorded | A |

## Seams (interfaces that must exist from the stage shown) 
`SearchIndex` [A] · `EventBus`/`JobQueue` [0] · `ObjectStore` [0] · `PaymentProvider` (capability flags) [0] · `FiscalAdapter` [0] · `NotificationProvider` [A] · `DeliveryAdapter` [0] · `MapSource` and `PlaceSearch` [A] · `Clock` and `Calendar` [0] · `KeyManager` [0] · `FeatureFlags`/`RemoteConfig` [0] · `AnalyticsSink` [A] · `IdentityVerification` [B, creators and staff only] · stable database hostname [0].

## Consistency and events [ALL]
- Checkout is one database transaction orchestrated by the `checkout` module's `CheckoutOrderPlacementCoordinator` (`checkout/infra`) using an explicit caller-owned `TransactionContext` (`tx`) passed to participating module facades (`inventory`, `orders`, `identity`, `payments`, and `core` idempotency/outbox) without exposing tables or using ambient transaction state (ADR-0035): re-price, validate promotions, reserve stock conditionally (`WHERE available >= qty`), create the order in `pending_payment`, create the encrypted order-contact snapshot, create the payment intent, and write outbox events. Idempotency key required; external provider initiation runs strictly after commit.
- Payment confirmation: verified twice (signed webhook or lookup, then provider verify call). Amount and currency must match. Late success after reservation expiry re-reserves or refunds automatically. An `unknown` payment state holds stock only up to `PAYMENT_UNKNOWN_HOLD_MAX_MINUTES` and per-customer limits.
- Business change and event intent commit in the same transaction (`outbox`). A relay enqueues to the PostgreSQL job queue (ADR-0038). Consumers are idempotent (`inbox` dedupe). Reservation expiry is stored in the database; a sweeper reconciles, so Redis loss cannot leak stock.
- Long flows (payment confirmation, refund, return) are persisted state machines, resumable after crashes.

## Data residency map [ALL]
| Data | Location |
|---|---|
| Accounts, contact data, addresses, carts, saved items, follows, reviews, orders, payments, ledger, invoices, inventory, prices, creator photos, logs, error reports, analytics events | Onshore |
| Public catalogue and editorial copies | Onshore (copies may move to a public tier at mode 2 or 3 later) |
| Backups | Onshore, client-side encrypted, keys in onshore OpenBao |
| Source code, CI artefacts, previews | May be offshore; synthetic data only |

Hosting modes: mode 1 (launch) everything onshore; mode 2 CDN for static assets only after reachability tests; mode 3 public pages offshore only with counsel sign-off. Personal data never passes through an offshore tier.

## One-way doors (decide with extra care, document in an ADR before building) [0]
App identifiers and domain; ID strategy; money representation and rounding; ledger structure and posting rules; invoice numbering; personal-data model and key hierarchy; shipped API fields and error codes (mobile apps linger); event names and schemas; identity model (phone + devices); time model; data-residency boundaries; module boundaries and schema ownership; key custody onshore.

## Failure and degradation [A]
Redis down → rate limiting falls back to a safe default, caches miss, correctness unaffected. Search down → category browsing from PostgreSQL. Payment provider down → router fails over (Stage B) and checkout shows retry or another wallet; with a single provider (Stage A) every wallet goes through it, so payment is unavailable until it recovers. Fiscal system down → orders proceed per policy and invoices queue. Observability down → services continue, alerts fall back to uptime probe.

## Related documents
STAGES.md · TECH_STACK.md · DATA_CONVENTIONS.md · DATA_SCHEMA.md · STATE_MACHINES.md · MIGRATIONS.md · ../ethiopia/README.md · ../security/SECURITY_COMPLIANCE.md · ../security/PRIVACY_AND_RETENTION.md · ../fiscal/FISCAL_ADAPTER.md · ../api/API_GUIDELINES.md · ../adr/
