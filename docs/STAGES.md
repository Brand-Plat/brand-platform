# Stages

Documents describe all stages. Agents implement one stage at a time. `CURRENT_STAGE: 0`

## Tags
Every requirement, rule, task, table, flag and screen carries one tag: `[0]` skeleton, `[A]` MVP launch, `[B]`, `[C]`, `[D]`, `[E]`, or `[ALL]` for cross-cutting rules. An untagged item is invalid (`pnpm check:stages` fails).

## Stage definitions
| Stage | Product phase | Purpose | Exit gates (all must pass) |
|---|---|---|---|
| **0 Skeleton** | before launch | One product, one order, one sandbox payment, one ledger entry set, one invoice stub, one delivery stub, one refund, end to end, with every seam in place | Verification suite green; deploy and rollback proven; one restore drill passed; staging uses synthetic data only; baseline audit complete |
| **A MVP** | Phase 1 | A launchable store at Year-1 scale: catalogue, search, cart, checkout with wallet payments, orders, warehouse basics, delivery code, basic returns and refunds, invoices, SMS, admin-curated creator looks, in-house support module, maps pin | Load test at 3× Year-1 peak (about 180 dynamic requests/s, 30 orders/min); manual failover drill within 30 min; point-in-time restore verified; payment sandbox passes duplicate, late and unknown cases; penetration-test findings fixed; legal gates cleared (see docs/ethiopia/COMPLIANCE_REGISTER.md); business readiness: X-014 to X-021 done, each with an owner |
| **B** | Phase 2 | Complete operations: gift cards, store credit, promotions depth, returns depth, commissions and payouts, second payment provider, automated refunds, Patroni quorum HA (or chosen HA), second-site DR, Android and iOS apps, remote config, reconciliation engine, Fayda for creators and staff only | Automated failover < 60 s once the high-availability triggers in docs/architecture/HOSTING_AND_DEPLOYMENT.md are met (TB-016); second provider live; second-site restore within target; load test at 3× Year-2 peak (about 390 requests/s, 90 orders/min); 30 days clean daily reconciliation |
| **C** | Phase 3 | Discovery and personalisation: OpenSearch (if triggers hit), columnar analytics with CDC, recommendations on CPU, follow and feed, size and fit, reviews, consent tooling | Search relevance targets on a judged query set; analytics queries within budget |
| **D** | Phase 4 | Creator programme at scale: tiers, campaigns, dashboards, bulk tooling, extraction of services only where measured | Measured need documented per extraction |
| **E** | Phase 5 | Growth: forecasting, showroom stock location, archival, multi-site, optional public tier offshore (mode 3) with counsel sign-off | Decision records for each |

Each stage also has a business trigger to enter, in [COMPANY.md, Stage evolution](product/COMPANY.md#stage-evolution). A stage starts only when the previous stage's exit gates pass and its own business trigger is met.

## Rules for agents
1. Implement only what is tagged with the current stage or earlier.
2. Later-stage text exists so you keep interfaces and data models compatible. Do not build it.
3. A stage advances only when a human records the gate results in an ADR and updates `CURRENT_STAGE` here and in AGENTS.md and `.env` (`APP_STAGE`).
4. Each stage from A on ends with a load test at 3× its design peak, a failure-injection run (duplicate and late webhooks, provider outage, replica loss) and a restore drill, run against what the stage built, before the next stage starts. Stage 0 has no traffic peak, so it ends with the restore drill in its exit gate only.
5. Documentation depth: Stage 0 and A are implementation-ready; B is design-level; C to E are intent, constraints and seams only. Refresh later-stage sections at every stage gate.

## Capacity planning figures (planning assumptions, to recalibrate after the pilot)
See docs/ops/COST_AND_CAPACITY.md section 2: the Year 2 and headroom origin targets assume heavy caching (about 50% and 86% of dynamic calls absorbed); this must be tested.
Assumptions: 2% visit-to-order conversion, 5 pages and 25 API calls per session, campaign day = 5× average day, busiest hour = 12% of a day.
| Metric | Launch (0–6 mo) | Year 1 | Year 2 | Design headroom |
|---|---|---|---|---|
| Orders/day (average) | 20–100 | 100–500 | 500–2,000 | 10,000 |
| Peak orders/min | 2 | 10 | 30 | 100 |
| Concurrent visitors at peak | 200 | 1,000 | 5,000 | 10,000 |
| Dynamic API requests/s at origin (peak) | 20 | 60 | 130 | 300 (edge cache absorbs 1,000) |
| Colour-level products | 150–400 | 1,000–3,000 | 3,000–10,000 | 20,000 |
| Media bandwidth/day | 10 GB | 50 GB | 200 GB | 1 TB (campaign day) |
