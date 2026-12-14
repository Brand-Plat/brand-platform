# Cost and capacity model

Status: first version, 2026-11-30. Quantities are computed by `tools/capacity.py` from the assumptions listed there; prices are deliberately blank because no quote exists yet (task X-008 hosting quotes, X-004 SMS, X-003 payment fees, X-005 delivery rates). Do not fill prices with guesses: fill them from quotes and record the quote date.

## 1. Capacity derived from the stated assumptions
Assumptions (STAGES.md): 2% visit-to-order conversion, 5 pages and 25 API calls per session, busiest hour = 12% of a day, campaign day = 5x an average day. Order counts are mid-points of the STAGES ranges (Launch 60, Year 1 300, Year 2 1,250, headroom 10,000 per day). The model is **uncached**: every API call reaches the origin.

| Stage | Orders/day | Sessions/day | API req/s busiest hour | API req/s campaign day | DB growth MB/day | DB growth GB/year | Media GB/day |
|---|---|---|---|---|---|---|---|
| Launch | 60 | 3,000 | 2.5 | 12.5 | 43.4 | 15.8 | 17.6 |
| Year 1 | 300 | 15,000 | 12.5 | 62.5 | 216.9 | 79.2 | 87.9 |
| Year 2 | 1250 | 62,500 | 52.1 | 260.4 | 903.8 | 329.9 | 366.2 |
| Headroom | 10000 | 500,000 | 416.7 | 2083.3 | 7230.6 | 2639.2 | 2929.7 |

## 2. Reconciliation with the targets in STAGES.md
STAGES.md lists origin targets of 20 / 60 / 130 / 300 requests per second. Against the table above:
- Launch (12.5) and Year 1 (62.5): consistent with the stated assumptions on a campaign day.
- Year 2: the uncached campaign-day figure is about 260 (about 417 at the 2,000 orders/day upper bound) against a target of 130. The target is only reachable if roughly half of dynamic API calls are served from cache.
- Design headroom: about 2,083 uncached against a target of 300 at origin plus 1,000 absorbed at the edge. The target therefore assumes that about 86% of API calls are cacheable or absorbed at the edge.
Consequence: the later-stage origin targets are not a statement about hardware. They are a **requirement on cacheability**: catalogue, search facets and content endpoints must be cacheable (short TTL, event-driven invalidation) and measured. Under hosting mode 1 the edge cache is onshore (Caddy or an onshore cache), so its capacity must be tested in the Stage A load test (3x Year-1 peak) and again at Stage B. Media: the 50 GB/day Year-1 figure in STAGES.md is about 57% of the uncached model (88 GB/day); browser caching and the page-weight budget explain the gap, and the real number comes from the pilot.

## 3. Quantities that drive cost
| Stage | Orders/month | SMS/month (5.5 per order, estimate) | Media egress GB/month (uncached by browser) | Database growth GB/year |
|---|---|---|---|---|
| Launch | 1,800 | 9,900 | 528 | 15.8 |
| Year 1 | 9,000 | 49,500 | 2,637 | 79.2 |
| Year 2 | 37,500 | 206,250 | 10,986 | 329.9 |
| Headroom | 300,000 | 1,650,000 | 87,891 | 2639.2 |

Database growth is small (tens of GB per year at Year 1), so one primary with a replica is adequate for years; the cost drivers are media bandwidth, SMS and payment fees, delivery, and people. Backups are about the database size plus WAL, stored as at least two copies including an immutable one (docs/architecture/RELIABILITY_AND_DR.md).

## 4. Cost lines (fill prices from quotes)
| Line | Quantity driver | Source of price | Status |
|---|---|---|---|
| Application servers (HTTP and workers) | peak requests/s, 2+ instances for rolling deploys | X-008 quotes | blank |
| PostgreSQL primary + replica (or managed) | database size, IOPS, memory for working set | X-008, spike S-002 | blank |
| Redis | queue depth, memory | X-008 | blank |
| Object storage (media, backups) | GB stored, egress GB/month | X-008 (Telecloud OBS terms) | blank |
| Edge, DDoS, certificates | traffic, provider terms | X-008 | blank |
| Observability stack | log and metric volume | self-hosted: compute and storage only | blank |
| SMS | messages/month above | X-004 | blank |
| Payment provider fees | % of GMV and fixed fees; refund fees | X-003 (Chapa and ArifPay terms differ) | blank |
| Delivery | parcels/month, zone rates, failed-delivery and return costs | X-005 | blank |
| Warehouse | rent, labour, scanners, printers, packaging | X-013 | blank |
| Import landed cost | duty, surtax, freight, clearing | IMPORT_LANDED_COST.md; customs broker | blank |
| Fiscal / e-invoicing provider | documents/month | X-006 | blank |
| Accounting, legal, audit | fixed | X-007, X-010 | blank |
| Photography and creator fees | looks/month, commission plus fixed fee | creator contracts | blank |

## 5. Break-even sketch (formula only)
Contribution per order = average order value (ex VAT) minus landed cost of goods, minus payment fees, minus delivery (net of any fee charged), minus packaging, minus SMS, minus expected return cost (return rate x (reverse delivery + inspection + write-off share)), minus creator commission on attributed orders. Fixed monthly costs divided by contribution per order give break-even orders per month. Compute with real quotes; the spreadsheet for this belongs in the Sheets artifact type when the first quotes arrive.
