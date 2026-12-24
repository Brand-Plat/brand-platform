# Service ownership, on-call, and escalation

- **Status:** Current
- **Stage:** `[0]` (covers `[0]`–`[B]` topology services as documented in [`ARCHITECTURE.md`](../architecture/ARCHITECTURE.md))
- **Owner:** Operations owner
- **Authority class:** `canonical`
- **Effective date:** 2026-12-04
- **Last reviewed:** 2026-12-04
- **Next review:** 2027-03-04
- **Supersession:** None (initial canonical governance; supersedes planned placeholder in [`docs/ops/README.md`](README.md))

This document defines service ownership, primary/secondary on-call coverage, alert routing, and escalation paths for every named operational service in [`ARCHITECTURE.md`](../architecture/ARCHITECTURE.md) and [`OBSERVABILITY.md`](../architecture/OBSERVABILITY.md). All personal data handling during incidents and support remains onshore in Ethiopia under [`SECURITY_COMPLIANCE.md`](../security/SECURITY_COMPLIANCE.md).

## Contents

- [Named operational services and ownership](#named-operational-services-and-ownership)
- [On-call rotation and acknowledgment policy](#on-call-rotation-and-acknowledgment-policy)
- [Escalation paths](#escalation-paths)
- [Runbook cross-references](#runbook-cross-references)

## Named operational services and ownership

Every named operational service has a designated primary owner, backup owner, on-call tier, and escalation path.

| Service | Scope | Primary owner | Backup owner | On-call tier | Escalation path |
|---|---|---|---|---|---|
| `edge-caddy` | Caddy TLS, routing, rate limits, upstream weights | Platform / Infra owner | Release owner | Tier 1 (24/7) | Primary on-call → Backup engineer (15m) → Platform lead → Repository owner |
| `server-http` | `apps/server` HTTP entrypoint (Fastify API, ADR-0054) | Backend / API owner | Release owner | Tier 1 (24/7) | Primary on-call → Backup engineer (15m) → Backend lead → Repository owner |
| `server-worker` | `apps/server` worker entrypoint (outbox relay, queued jobs, reconciliation) | Backend / Worker owner | Payments / Ledger owner | Tier 1 (24/7) | Primary on-call → Backup engineer (15m) → Backend lead → Repository owner |
| `postgres-primary-replica` | PostgreSQL primary + streaming replica, WAL archiving, PITR backups | Database / Infra owner | Backend lead | Tier 1 (24/7) | Primary on-call → Backup DBA/Infra (15m) → Platform lead → Repository owner |
| `redis` | Redis-compatible cache, rate limits, distributed locks | Platform / Infra owner | Backend / Worker owner | Tier 1 (24/7) | Primary on-call → Backup engineer (15m) → Platform lead → Repository owner |
| `telecloud-obs` | Telecloud OBS onshore object storage (media, encrypted backups) | Platform / Infra owner | Media / Operations owner | Tier 2 (business + SEV-1/2 page) | Primary on-call → Backup infra (15m) → Platform lead → Hosting vendor support |
| `openbao-kms` | Onshore OpenBao secrets and `KeyManager` (Shamir key-share custody) | Security / Key custodian lead | Platform / Infra owner | Tier 1 (SEV-1/2 page) | Primary on-call → Two Shamir key-share holders → Security lead → Repository owner |
| `observability-stack` | Prometheus, Grafana, Loki, Alloy/OTel Collector, GlitchTip, external uptime probe | Platform / Observability owner | Backend / API owner | Tier 2 (business + uptime fallback) | Primary on-call → Backup infra (15m) → Platform lead → Repository owner |
| `storefront-web` | `apps/storefront` Next.js customer web app | Frontend / Storefront owner | Backend / API owner | Tier 1 (24/7) | Primary on-call → Backup frontend (15m) → Release owner → Repository owner |
| `back-office-web` | `apps/back-office` staff portal (orders, support, risk, content) | Operations / Support lead | Frontend / Storefront owner | Tier 2 (business hours) | Support lead → Primary on-call → Backend lead → Repository owner |
| `warehouse-app` | `apps/warehouse` offline-tolerant warehouse web app | Warehouse operations lead | Backend / Worker owner | Tier 2 (warehouse shift hours) | Warehouse lead → Primary on-call → Operations owner → Repository owner |
| `mobile-app` | `apps/mobile` React Native (Expo) Android/iOS client (Stage B) | Mobile owner | Frontend / Storefront owner | Tier 2 (business hours + release window) | Mobile lead → Primary on-call → Release owner → Repository owner |
| `payments-and-fiscal-integrations` | `PaymentProvider` adapters (prepaid, through payment providers only) and `FiscalAdapter` queue | Payments & Fiscal owner | Backend / Worker owner | Tier 1 (24/7) | Primary on-call → Payments/Fiscal lead (15m) → Finance owner → Provider / ERCA contact |
| `delivery-and-notifications` | `DeliveryAdapter` courier/zone integration and `NotificationProvider` (SMS/email) | Operations & Delivery owner | Backend / Worker owner | Tier 2 (business + SLA breach page) | Operations lead → Primary on-call → Courier / SMS provider contact |

## On-call rotation and acknowledgment policy

1. **Primary and secondary coverage:** Per [`OBSERVABILITY.md`](../architecture/OBSERVABILITY.md), critical alerts page the primary owner by phone and escalate to a second person after **15 minutes** of no acknowledgment.
2. **Business hours and shifts:** Standard support and warehouse operations follow `Africa/Addis_Ababa` working hours and Ethiopian public holidays; Tier 1 platform, database, security, and payment alerts remain 24/7.
3. **Personal data boundary:** Pager alerts, chat channels, and escalation tickets must never contain customer names, phone numbers, addresses, ID numbers, raw IPs, or payment identifiers. Use pseudonymous order, intent, or case IDs and `traceId` only.
4. **Two-person rule:** Production database changes, OpenBao unseal (`openbao-unseal.md`), and fraud/payout freezes (`fraud-spike-and-payout-freeze.md`) require two authorized staff members.

## Escalation paths

- **Technical / infrastructure escalation:** Primary on-call → Backup engineer (15m) → Domain/Platform lead (30m) → Repository owner (60m).
- **Financial / payment / fiscal escalation:** Primary on-call → Payments & Fiscal owner → Finance owner (for reconciliation, refund reserve, or ERCA fiscal queue backlog).
- **Security / personal data breach escalation:** Primary on-call → Security lead (Incident lead) → External counsel & Communications owner (72-hour notification clock per [`breach-72-hours.md`](runbooks/breach-72-hours.md)).
- **Customer-facing / operational escalation:** Support agent → Support lead → Operations owner → Incident commander (for SEV-1/SEV-2).

## Runbook cross-references

- Release and rollback: [`runbooks/deploy-and-rollback.md`](runbooks/deploy-and-rollback.md)
- Database promotion and PITR: [`runbooks/database-promotion.md`](runbooks/database-promotion.md), [`runbooks/pitr-restore.md`](runbooks/pitr-restore.md)
- Secrets and TLS: [`runbooks/openbao-unseal.md`](runbooks/openbao-unseal.md), [`runbooks/certificate-renewal.md`](runbooks/certificate-renewal.md)
- Outages and security: [`runbooks/payment-provider-outage.md`](runbooks/payment-provider-outage.md), [`runbooks/power-or-provider-outage.md`](runbooks/power-or-provider-outage.md), [`runbooks/fraud-spike-and-payout-freeze.md`](runbooks/fraud-spike-and-payout-freeze.md), [`runbooks/breach-72-hours.md`](runbooks/breach-72-hours.md)
