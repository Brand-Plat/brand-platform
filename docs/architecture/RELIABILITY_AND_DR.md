# Reliability and disaster recovery

## Service levels (proposals to calibrate) [A]
| System | Indicator | Objective |
|---|---|---|
| Storefront pages | Availability | 99.9% monthly |
| Search | p95 at API in-country | < 300 ms |
| Checkout | Success rate excluding customer abandonment | per payments: ≥ 85% |
| Order approval after payment confirmation | p95 | < 10 s |
| Webhook processing delay | p95 | < 10 s |
| Oversell | Orders affected | < 0.5% |
| Search index lag | p95 | < 5 min |
| Refund success within SLA | | ≥ 98% |
| Fiscal registration within 1 hour (once live) | | ≥ 99% |

## Recovery targets (proposals)
| Stage | Orders, payments, ledger RPO | RTO |
|---|---|---|
| A | ≤ 5 minutes | ≤ 4 hours |
| B | ≤ 1 minute | ≤ 1 hour |
Other data looser. Targets are confirmed by the owner (availability versus zero data loss) before Stage A.

## Failure modes and responses
| Cause | Likelihood (Year 1) | Mitigation |
|---|---|---|
| Operator error (bad migration, wrong update, bad setting) | High | Expand/contract, lock timeouts, staging rehearsal, approvals, PITR |
| Disk full (logs, replication slot, backups) | High if unmonitored | Alerts at 70% and 85%, slot limits, separate volumes |
| Connection exhaustion, runaway query, lock pile-up in campaigns | Medium to high | Pooler, statement and idle timeouts, slow-query alerts, 3× load test |
| Out-of-memory | Medium | Sizing, limits, monitoring |
| Host or VM failure | Medium, low per host | Replica, drilled promotion; automation at Stage B |
| Facility power, cooling or carrier event | Low to medium | Second operator (Stage B); status communication |
| Silent backup failure | High unless drilled | Freshness alert, monthly restore drill |
| Ransomware or credential leak | Medium | Immutable copies, MFA, least privilege, segmentation |
| Planned maintenance | Certain | Windows; promote replica to reduce downtime |
| Operator unavailable | High at some point | Escalating alerts, trusted second person with access, runbooks |
| Certificate or DNS mistake | Medium | Renewal monitoring, change review |
| International link outage | Medium | Onshore registry and mirror, local-first operation, pull deploys |
Expect one to three database-affecting incidents in Year 1 (mostly short) and two to four planned maintenance windows.

## Degradation modes [A]
| Failure | Behaviour |
|---|---|
| Redis down | Rate limiting falls back to a safe local default; caches miss; jobs are unaffected; the sweeper still releases reservations; correctness unaffected |
| Search down | Category browsing from PostgreSQL; search page shows a degraded notice |
| Payment provider down | Router fails over (Stage B) or shows retry or another method; no cash option |
| Fiscal system down | Queue and retry; policy decides whether dispatch waits |
| Delivery partner down | Manual-scan fallback; orders stay PACKED |
| Observability down | Services continue; the outside probe still alerts |
| Primary database down | Promotion runbook; the application shows maintenance mode |

## Disaster recovery
Stage A: restore from backups into another host at the same provider; RTO per target. Stage B: warm standby at a second operator in Addis Ababa (same-city residual risk accepted until counsel permits encrypted offshore copies); quarterly full failover drill.

## Drills
Monthly: point-in-time restore. Quarterly: replica promotion, OpenBao unseal and recovery, payment-provider-outage exercise, breach notification exercise. After each: written report and fixes.
