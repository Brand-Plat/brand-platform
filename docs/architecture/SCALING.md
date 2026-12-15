# Scaling plan

Planning figures live in ../STAGES.md. This file defines triggers, bottlenecks and tests.

## Ladder
| Stage | Shape | Typical trigger to leave |
|---|---|---|
| A | 2 app instances, primary + replica (or managed), one Redis, PostgreSQL search | Sustained p95 above targets; orders above ~300/day; first avoidable outage |
| B | Add third database node with quorum commit (or provider HA), Redis replica, second payment provider, second-site DR, apps | Event volume, read load |
| C | Read replicas for reporting and index builds; OpenSearch if triggered; columnar analytics with CDC | Search p95 above 300 ms; events near 100 million a year |
| D | Extract services only where measured: search indexer, media pipeline, notifications, ledger | A module's load or release cadence conflicts with the rest |
| E | Partition and archive; active-passive second site; optional public tier offshore | Year-2+ growth |

## Bottleneck forecast and mitigation
| Stage | Likely bottlenecks | Mitigation built in |
|---|---|---|
| A | Image weight and bandwidth; hot-SKU contention in campaigns; webhook and SMS bursts; manual failover time | Page and image budgets; conditional stock updates; queue smoothing and per-provider concurrency; rehearsed promotion |
| B | Event writes into PostgreSQL; queue backlog; refunds draining gateway balance | Partitioned event tables; worker scaling; refund reserve alerts |
| C | Analytics volume (about 1.8 billion events a year at Year-2 volume); search relevance | Columnar store; sampling; judged query set |
| D | Operator load; many stateful systems | Extract only measured hot spots; runbook per system |
| E | Cross-site sync; very large tables | Active-passive; archival |

## Hot-path rules
Checkout touches only: idempotency row, stock rows, order rows, intent row. No search, analytics or personalisation calls in the transaction. Stock rows are locked in id order. Campaign mode: feature flags disable heavy features (recommendations, live facets) before checkout degrades ("protect checkout").

## Capacity tests
Each stage from A on ends with a k6 test at 3× its design peak (docs/STAGES.md rule 4): browse and search mix, add-to-cart, checkout with simulated provider, webhook storm (including duplicates), SMS burst; pass criteria: error rate below 0.5%, p95 targets met, no oversell, queue drains within 5 minutes after the burst, no connection exhaustion. Failure injection runs alongside: replica loss, Redis loss, provider timeout.

## Cost drivers to watch
Bandwidth (images), SMS count per order, payment fees per order, backup storage, observability retention.
