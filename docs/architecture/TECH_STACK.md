# Tech stack

Status key: **D** decided, **R** recommended pending a spike, **O** open. Stage = when it first appears. ADR = decision record.

| Layer | Choice | Stage | Status | ADR |
|---|---|---|---|---|
| Language and runtime | TypeScript 7 (strict) on Node.js 26 LTS | 0 | D | 0045, 0051 |
| Monorepo | pnpm 12 workspaces + Turborepo | 0 | D | 0045 |
| Backend framework | Plain Fastify 5 with an explicit composition root; no decorators; domain code framework-free | 0 | D | 0054 |
| Contracts and validation | Zod v4 in `packages/contracts`; `fastify-type-provider-zod` bridge and `@fastify/swagger` for OpenAPI 3.1; generated clients | 0 | D | 0055 |
| Database | PostgreSQL (managed on Telecloud if it passes S-002, else self-managed) | 0 | R | 0006, 0039 |
| DB access and migrations | Kysely, dbmate (plain SQL), kysely-codegen, Squawk in CI, forward-only, expand/contract | 0 | D | 0006 |
| Cache, rate limits, locks | Redis (or Valkey after licence review) | 0 | R (S-006) | 0016, 0038 |
| Background jobs | A PostgreSQL job queue (library chosen in S-006), fed by the transactional outbox; timers backed by DB state | 0 | R (S-006) | 0038 |
| Search | PostgreSQL full-text + trigram behind `SearchIndex`; OpenSearch when triggers hit | A → C | D | 0007 |
| Object storage | Telecloud OBS (S3-compatible), separate buckets and credentials; independent immutable store for backups/audit/fiscal if OBS lacks object lock | A (B for the full immutable cluster) | R (S-002) | 0040 |
| Secrets and key custody | OpenBao (transit engine, envelope encryption, audit device); onshore | 0 | D | 0008 |
| Edge proxy | Caddy: TLS, routing `/api/*` → server and `/*` → storefront, security headers, limits | A | R (S-007) | 0016 |
| Observability | OpenTelemetry; Prometheus; Grafana; Loki; Grafana Alloy or OTel Collector for logs (no Promtail); GlitchTip for errors; Tempo only if needed | A | D | 0017 |
| Analytics | First-party events in partitioned PostgreSQL; Metabase (or Superset) on a read-only replica/user; Umami for storefront traffic | A | D | 0018 |
| Storefront | Next.js (imported by T0-017), self-hosted in Ethiopia, installable web app; presentation-only, and the framework is confirmed by T0-017 against the ADR-0050 criteria | 0 | D | 0015, 0050 (Proposed) |
| Back-office | React app on the shared design system (framework chosen by ADR after baseline audit T0-001) | A | O | — |
| Warehouse app | Offline-tolerant React web app (local queue, append-only scan events) | A | R | — |
| Mobile | React Native with Expo; Android and iOS from one codebase; content-free push | B | D | 0020 |
| Maps | `MapSource` (Google client-side and Gebeta tiles) and `PlaceSearch` (Gebeta first) seams | A | D | 0019 |
| Payments | `PaymentProvider` interface with capability flags; Chapa first; second provider decided after contracts | 0 / B | D | 0023 |
| Fiscal | `FiscalAdapter` interface; stub at Stage 0; provider or direct per Ministry rules | 0 | D | 0022 |
| Messaging | `NotificationProvider`: two SMS gateways (one live), in-app messages, content-free push; email deferred | A | D | — |
| Testing | Vitest (Vite's default transform for every package, the server included), Playwright with axe, Maestro (mobile, Stage B), fast-check, k6, Testcontainers, StrykerJS on money and state domain code, coverage floors. The shared harness is the test-support package `@repo/test-support` in `packages/test-support` (T0-027) | 0 | D | 0032, 0056 |
| Supply chain | pnpm age gate and trust policy, exact versions, dependency register, self-hosted Renovate, OSV-Scanner, gitleaks, Syft SBOM, cosign signing with an OpenBao key | 0 / A | R (T0-019) | 0042 |
| Security testing | ASVS 5.0 level 2 (level 3 for money and identity), Semgrep CE, OWASP ZAP on staging, header and CSP baseline | 0 / A | R (T0-025) | 0043 |
| Code quality gates | Strict TypeScript flag set, Knip, jscpd, Biome complexity limits, hygiene checks | 0 | D | 0033 |
| Lint and structure | Biome (format, lint, naming) plus typescript-eslint `strictTypeChecked` on money and state code only (ADR-0031); `tools/test-arch.mjs` on the TypeScript compiler for `pnpm test:arch` (ADR-0053, proposed) | 0 | R | — |
| CI/CD | Git remote offshore plus onshore mirror; onshore runners, container registry, npm mirror (Verdaccio); pull-based deploys | 0 / A | R | 0041 |
| Provisioning | Scripts first (Telecloud automation limits unknown); Terraform/Ansible where APIs exist | A | O | — |

## Dependency policy
1. Tier 0 foundations are allowed: OS, Node.js and its standard library (including crypto), PostgreSQL, TLS.
2. Tier 1 frameworks are allowed behind our own interfaces: TypeScript, React, Next.js, Fastify, Expo/React Native.
3. Tier 2 dev tools are allowed; they never ship in the product.
4. Tier 3 operations tools are allowed; they are not linked into product code.
5. **Product code never imports** Medusa, Saleor, Payload, Casbin, Cerbos or OpenFGA packages. We study them; we do not use them.
6. Licence gate for any runtime dependency: MIT, BSD, Apache-2.0, ISC, MPL-2.0 allowed. GPL, AGPL, SSPL, BUSL, FSL and unknown licences are not allowed in product runtime. Copyleft tools (for example Metabase's open edition, AGPL) are allowed only as separate internal operations tools.
7. Before adding a runtime dependency: record licence, maintainer health (last release, number of maintainers), size, and why it is not replaceable by a few lines of our code. Dependencies with a single maintainer need an isolation layer (see the Zod bridge in ADR-0055).
8. Lockfile committed; installs are frozen in CI; dependency, licence and secret scans run in CI; an SBOM is produced per release. Details, tools and the procedure for adding a package: docs/security/SUPPLY_CHAIN.md and docs/architecture/DEPENDENCY_REGISTER.md.
9. Node.js and pnpm versions are pinned in the root `package.json` `devEngines` field, and every dependency to an exact version (ADR-0045); upgrades happen on a schedule, one at a time, with the full suite.

## Offshore services allowed
Source hosting, CI with synthetic data, preview deployments with synthetic data, design tools. Nothing that receives personal data.
