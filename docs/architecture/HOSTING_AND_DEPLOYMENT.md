# Hosting and deployment

## Hosting modes [ALL]
| Mode | Setup | Gate |
|---|---|---|
| 1 (launch) | Everything onshore; previews offshore with synthetic data only | none |
| 2 | CDN in front of the onshore origin for static assets only, on a cookie-less domain; API and personalised pages never proxied | Reachability and latency tests from Ethio Telecom and Safaricom show a real gain; payable; counsel confirms visitor IPs at the CDN are acceptable |
| 3 | Public pages built and served offshore; browsers call the onshore API directly for anything personal | Measured need, counsel sign-off, hard-currency payment ability |
Rules for 2 and 3: no authentication cookies on offshore domains; no server rendering of personalised pages offshore; single onshore writer; scrubbed telemetry.

## Provider decisions (spikes and quotes)
- Candidates: Telecloud (Ethio Telecom, runs on Huawei Cloud Stack; lists ECS, block and object storage, PostgreSQL database services, managed Kubernetes), Wingu (Cloud Exchange private cloud, birr billing), Raxio colocation, Safaricom, local VPS clouds.
- Selection criteria (all in RFQ, X-008): in-country; birr billing; price; written SLA; managed PostgreSQL meeting S-002 criteria; S3-compatible object storage with object lock; private networking; DDoS mitigation; power and uplink redundancy; hardware replacement lead times; second-site options at another operator; provisioning API or console-only; support hours and response; certifications; data-residency attestation; exit terms.
- Provisioning may be manual (API limits unknown); every manual step is recorded in `infra/provision` runbooks so it can be repeated.

## MVP footprint (Stage A, indicative)
| Machine | Size | Count |
|---|---|---|
| Edge: Caddy | 2 vCPU, 4 GB | 1 |
| Application: server HTTP, server worker, storefront (containers) | 2 vCPU, 8 GB | 2 |
| PostgreSQL primary and replica (or managed) | 4 vCPU, 16 GB | 2 (0 if managed) |
| Redis | 2 vCPU, 4 GB | 1 |
| Observability and build runner | 2 vCPU, 8 GB | 1 |
Roughly 18 vCPU and 64 GB, about ETB 75,000 per month at one provider's list prices found earlier (undiscounted, unquoted). Add staging at about half size, backup storage and bandwidth.

## Environments
| Environment | Data | Purpose |
|---|---|---|
| local | synthetic | development |
| ci | synthetic | automated tests, ephemeral |
| preview | synthetic | per-PR previews (may be offshore) |
| staging | synthetic | mirrors production topology, load tests, payment sandboxes |
| production | real, onshore | live |
Production secrets never leave OpenBao; staging has its own OpenBao and credentials. Domains, instances, secret paths, seed data, who deploys and the promotion flow are in [ENVIRONMENTS.md](ENVIRONMENTS.md).

## Delivery pipeline [0 design, A built]
Offshore Git remote with an onshore mirror → onshore runner builds container images → images pushed to the onshore registry (signed) → production pulls by tag (pull-based deploy: a small agent on each host pulls and restarts; no inbound SSH from CI) → migrations run first (expand only) → health checks → traffic switch → rollback by redeploying the previous tag (database changes are forward-only and compatible by design). A package mirror (Verdaccio) and cached base images allow builds during an international link outage. A break-glass hotfix procedure lets a human build and deploy from the onshore mirror. Mobile native releases cannot be hotfixed offline; logic stays server-driven.

## Edge (Caddy) [A]
Refuses `/api/health/*` (TM-036); `/api/*` → HTTP entrypoint, everything else → storefront; HTTP/2 and HTTP/3; security headers (HSTS, CSP, frame, referrer, permissions); request size limits; timeouts; gzip and brotli; static asset caching. Certificates: automatic issuance; renewal alerts at 30, 14 and 7 days; DNS-01 option and a backup certificate (S-007). Application-level rate limiting backed by Redis; a WAF module is evaluated if abuse appears.

## Backups [0 design, A live]
PostgreSQL: continuous WAL archiving plus base backups to the backups bucket, encrypted client-side with a key from OpenBao; an immutable copy (object lock at the provider, or a separate immutable store at another operator); monthly restore drill into an isolated environment with application smoke tests; independent logical dump weekly to a separate account. Object storage: versioning plus lifecycle; media is re-creatable from originals, personal documents are backed up. Secrets: OpenBao snapshots, encrypted, with the unseal procedure documented and drilled.

## Database operation at MVP [A]
Primary plus streaming replica (or managed), stable hostname via pooler, a direct address for migrations that follows the primary (ADR-0057), WAL archiving, manual promotion script with split-brain safeguards, alerts for lag, backup freshness and disk. Patroni with quorum commit at the Stage B triggers (volume above about 300 orders a day, the first outage automation would have prevented, no 24/7 reachability, or second-site DR work starting).

## Monitoring of the platform itself
An outside uptime probe on public URLs only (no personal data), plus internal alerts (OBSERVABILITY.md).

## Runbooks required before launch (docs/ops/runbooks)
Deploy and rollback; database promotion; point-in-time restore drill; OpenBao unseal; certificate renewal failure; payment provider outage; power or provider outage; fraud spike and payout freeze; privacy breach (72 hours); international link outage and hotfix.

## Open items
S-002 database and OBS tests; X-008 quotes and DDoS terms; provisioning automation limits; CI runner placement; CDN reachability tests.
