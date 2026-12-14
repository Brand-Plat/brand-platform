# Roadmap

Stages and gates are defined in ../STAGES.md. This file defines scope per stage. Timelines are deliberately absent until the baseline audit (T0-001) and the first spikes finish.

## Launch MVP boundary (Stage A) — agreed
In: catalogue (women and men; clothing, shoes, bags, accessories; Kids built but hidden), search on PostgreSQL, cart and checkout, wallet payments through one provider plus bank transfer with manual matching, orders and cancellations, stock ledger and reservations, purchase log, receiving and QC, warehouse app (offline-tolerant), delivery through one partner with delivery code and zone fees, basic returns with exchange-first and manual or semi-automatic refunds, invoices via the fiscal adapter, SMS notifications, admin-curated creator looks with tracked links, in-house support module, maps pin and landmark fields, content module (page blocks, policies), back-office core pages, first-party analytics, installable web app, privacy vault, audit and approvals, remote config and app-version gate.
Out: gift cards, store credit, commission payouts, second payment provider, native apps, personalised feed, follow, OpenSearch, courier app, showroom stock location, multi-warehouse, forecasting.

## Stages and scope
| Stage | Scope summary | Key dependencies |
|---|---|---|
| 0 Skeleton | Baseline audit; repo, CI and architecture tests; shared packages; server skeleton; one end-to-end slice; spikes S-001 to S-009 | Brand placeholders can remain |
| A MVP | Everything in the MVP boundary | Payment provider contract and sandbox; delivery partner; SMS gateway and sender id; hosting contract; fiscal path; legal gates |
| B Complete operations | Gift cards, store credit, promotions depth, returns depth, creator commissions and payouts, second provider, automated refunds, reconciliation engine, HA upgrade, second-site DR, Android and iOS apps, remote config depth, Fayda for creators and staff, accounting exports and period locks | Stored-value legal view; creator tax rules; second provider contract |
| C Discovery | OpenSearch (on triggers), columnar analytics and CDC, recommendations on CPU, follow and feed, saved items and boards, reviews, size and fit, consent tooling, CDN mode 2 test | Event volume; relevance evaluation set |
| D Creator scale | Tiers and campaigns, creator dashboard, bulk tagging and import, look ranking with return-rate penalty, extraction of services only on measured need | Creator programme traction |
| E Growth | Forecasting suggestions, showroom stock location, archival and partitions, second site active-passive, optional public tier offshore, loyalty on the stored-value engine, corporate gift cards, more categories | Business growth |

## Dependency order (high level)
Identifiers, money, time, errors, contracts → database foundations (outbox, audit, idempotency) → catalogue and inventory → cart and checkout → payments → orders → ledger → invoices → delivery → returns and refunds → warehouse and receiving → creators and attribution → support → content → analytics. The walking skeleton walks this chain once, thinly, before any module is widened.

## Gates that are not code (tracked in TASKS.md as X-items)
Legal entity and bank; trade licence and operator registration; payment provider onboarding; SMS sender registration; delivery partner; hosting contract; e-invoicing path; counsel opinions (local content, stored value, data transfer, creator advertising and tax); accountant (VAT, rounding, chart of accounts, fiscal year); data-protection registration plan; brand, domain, app identifiers.
