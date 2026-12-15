# Architecture decision records

Governing index and lifecycle rules for Architecture Decision Records (ADRs) and Requests for Comments (RFCs). Existing ADR numbers are permanent and must never be renumbered.

## Contents

- [Statuses](#statuses)
- [Required metadata](#required-metadata)
- [Proposal review and acceptance workflow](#proposal-review-and-acceptance-workflow)
- [Decision register](#decision-register)

## Statuses

Every ADR/RFC uses one of the six defined base statuses (`Accepted` and `Proposed` may carry scoped qualifiers in parentheses or after a semicolon):

| Status | Meaning |
|---|---|
| `Proposed` | Under evaluation or awaiting a spike, confirmation, or owner decision; records intent only and is not binding. |
| `Accepted` | Approved by the repository owner and binding within its stage and scope; semantic meaning is immutable in place. |
| `Rejected` | Evaluated and declined; retained with rationale so the same option is not re-proposed unknowingly. |
| `Superseded` | Replaced by a newer numbered ADR (`Superseded by:` must point to the successor ADR, and the successor must list this ADR in `Supersedes:`). |
| `Deprecated` | Decision is phased out or no longer recommended (`Superseded by:` must name a replacement ADR or canonical document). |
| `Withdrawn` | Proposal was withdrawn by its author before acceptance. |

## Required metadata

Every ADR/RFC file (`docs/adr/0*.md`) must include:

- **Header fields:** `Status:`, `Stage:`, `Date:` (`YYYY-MM-DD`), `Owner:`, `Supersedes:`, `Superseded by:`, and `RFC/Issue:`.
- **Body sections:** `## Context`, `## Decision`, `## Consequences`, and `## Revisit trigger` (or `## Review trigger`).

## Proposal review and acceptance workflow

1. **Draft (`Proposed`):** Open a new sequentially numbered file (`docs/adr/NNNN-<kebab-case-slug>.md`, never renumbering existing ADRs) with `Status: Proposed`, all required headers, `Superseded by: None`, and a concrete `## Revisit trigger`. Link the motivating task or issue in `RFC/Issue:`.
2. **Review:** Affected domain owners and an independent agent reviewer (`agent-review` per [`ENGINEERING_WORKFLOW.md`](../process/ENGINEERING_WORKFLOW.md)) evaluate context, alternatives, consequences, and stage/compliance alignment. Decisions touching contracts, privacy, compliance, payments, ledger, permissions, authentication, or migrations require explicit repository-owner (human) review.
3. **Decision outcome:**
   - **Accept (`Proposed` → `Accepted`):** Repository owner approves; update `Status:` to `Accepted` and `Date:` to the acceptance date. Once accepted, `## Context`, `## Decision`, and `## Consequences` are immutable in place (enforced by `tools/check_adr_immutable.py`, gate G-063, which fails a pull request that changes them).
   - **Reject (`Proposed` → `Rejected`):** Repository owner declines; record rationale in `## Decision` / `## Consequences`.
   - **Withdraw (`Proposed` → `Withdrawn`):** Author withdraws the proposal prior to acceptance.
4. **Supersede or deprecate (`Accepted` → `Superseded` / `Deprecated`):** Never edit an accepted ADR's semantic meaning in place. Author a new numbered ADR with `Supersedes: ADR-XXXX`; once accepted, update only the old ADR's header (`Status: Superseded` and `Superseded by: ADR-YYYY`, or `Status: Deprecated` with a replacement pointer) and update this index.

## Historical references
ADRs accepted before this repository existed cite audit IDs (`DA-007`, `DA-008`) and two validation scripts from the archived prototype repository. They are historical and do not exist here; the checks now live in `tools/`. Module paths such as `src/modules/<name>` are relative to `apps/server`.

## Decision register

| ADR | Title | Status | Stage | Owner | Date | Supersedes | Superseded by | RFC/Issue |
|---|---|---|---|---|---|---|---|---|
| [0001](0001-modular-monolith-with-enforced-module-boundaries.md) | Modular monolith with enforced module boundaries | Accepted | 0 | Repository owner | 2026-11-26 | None | None | None |
| [0002](0002-stage-tagged-documentation-and-implementation.md) | Stage-tagged documentation and implementation | Accepted | ALL | Repository owner | 2026-11-26 | None | None | None |
| [0003](0003-typescript-strict-node-js-lts-pnpm-workspaces-turborepo.md) | TypeScript strict, Node.js LTS, pnpm workspaces, Turborepo | Accepted | 0 | Repository owner | 2026-11-26 | None | None | None |
| [0004](0004-nestjs-with-the-fastify-adapter-domain-code-framework-free.md) | NestJS with the Fastify adapter; domain code framework-free | Accepted (spike S-001 gate) | 0 | Repository owner | 2026-11-26 | None | None | S-001 |
| [0005](0005-zod-v4-as-contract-source-openapi-generated-nestjs-zod-v5-br.md) | Zod v4 as contract source; OpenAPI generated; nestjs-zod v5 bridge | Accepted (spike S-001 gate) | 0 | Repository owner | 2026-11-26 | None | None | S-001 |
| [0006](0006-postgresql-with-kysely-dbmate-and-kysely-codegen-forward-onl.md) | PostgreSQL with Kysely, dbmate and kysely-codegen; forward-only migrations; Squawk in CI | Accepted | 0 | Repository owner | 2026-11-26 | None | None | None |
| [0007](0007-managed-vs-self-managed-postgresql-decided-by-a-telecloud-te.md) | Managed vs self-managed PostgreSQL decided by a Telecloud test | Proposed (spike S-002) | 0 | Repository owner | 2026-11-26 | None | None | S-002 |
| [0008](0008-redis-with-bullmq-fed-by-a-transactional-outbox-timers-backe.md) | Redis with BullMQ, fed by a transactional outbox; timers backed by the database | Superseded | 0 | Repository owner | 2026-11-26 | None | ADR-0045 | S-006 |
| [0009](0009-search-starts-on-postgresql-full-text-behind-searchindex-ope.md) | Search starts on PostgreSQL full-text behind SearchIndex; OpenSearch on triggers | Accepted | A | Repository owner | 2026-11-26 | None | None | None |
| [0010](0010-object-storage-telecloud-obs-first-immutable-store-for-backu.md) | Object storage: Telecloud OBS first; immutable store for backups, audit and fiscal records | Proposed (spike S-002) | A | Repository owner | 2026-11-26 | None | None | S-002 |
| [0011](0011-secrets-and-key-custody-in-openbao-onshore.md) | Secrets and key custody in OpenBao, onshore | Accepted | 0 | Repository owner | 2026-11-26 | None | None | None |
| [0012](0012-identity-vault-per-customer-data-keys-crypto-shredding-pseud.md) | Identity vault, per-customer data keys, crypto-shredding, pseudonymous ids | Accepted | 0 | Repository owner | 2026-11-26 | None | None | None |
| [0013](0013-time-model-utc-storage-east-africa-time-at-the-edge-ethiopia.md) | Time model: UTC storage, East Africa Time at the edge, Ethiopian calendar for display and fiscal periods | Accepted | 0 | Repository owner | 2026-11-26 | None | None | None |
| [0014](0014-money-integer-santim-bigint-in-the-ledger-central-rounding-r.md) | Money: integer santim, bigint in the ledger, central rounding rules | Accepted; JSON spelling `amountMinor` per ADR-0034 (database column suffix `_minor` unchanged) | 0 | Repository owner | 2026-11-26 | None | None | None |
| [0015](0015-identifiers-uuidv7-keys-separate-human-numbers-gap-free-fisc.md) | Identifiers: UUIDv7 keys, separate human numbers, gap-free fiscal numbering | Accepted | 0 | Repository owner | 2026-11-26 | None | None | None |
| [0016](0016-api-style-follows-zalando-s-published-guidelines-no-url-vers.md) | API style follows Zalando's published guidelines; no URL versioning | Accepted; the spelling of JSON properties and query parameters is superseded by ADR-0034 (camelCase) | 0 | Repository owner | 2026-11-26 | None | None | None |
| [0017](0017-single-error-catalogue-with-stable-codes.md) | Single error catalogue with stable codes | Accepted; the problem field is spelled `traceId` per ADR-0034 | 0 | Repository owner | 2026-11-26 | None | None | None |
| [0018](0018-hosting-mode-1-at-launch-previews-offshore-with-synthetic-da.md) | Hosting mode 1 at launch; previews offshore with synthetic data only | Accepted | A | Repository owner | 2026-11-26 | None | None | None |
| [0019](0019-caddy-as-edge-proxy-with-certificate-renewal-safeguards.md) | Caddy as edge proxy with certificate-renewal safeguards | Accepted (spike S-007) | A | Repository owner | 2026-11-26 | None | None | S-007 |
| [0020](0020-observability-stack-and-label-rules.md) | Observability stack and label rules | Accepted | A | Repository owner | 2026-11-26 | None | None | None |
| [0021](0021-analytics-first-party-events-in-postgresql-metabase-or-super.md) | Analytics: first-party events in PostgreSQL; Metabase or Superset; Umami for storefront traffic | Accepted | A | Repository owner | 2026-11-26 | None | None | None |
| [0022](0022-maps-separate-mapsource-and-placesearch-seams-gebeta-search-.md) | Maps: separate MapSource and PlaceSearch seams; Gebeta search first; Google client-side only | Accepted (pilot S-004) | A | Repository owner | 2026-11-26 | None | None | S-004 |
| [0023](0023-mobile-react-native-with-expo-android-and-ios-content-free-p.md) | Mobile: React Native with Expo, Android and iOS; content-free push | Accepted | B | Repository owner | 2026-11-26 | None | None | None |
| [0024](0024-reference-study-workflow-outside-the-repository-oracle-tests.md) | Reference-study workflow outside the repository; oracle tests | Accepted | 0 | Repository owner | 2026-11-26 | None | None | None |
| [0025](0025-fiscal-adapter-with-gap-free-numbering-queue-and-credit-note.md) | Fiscal adapter with gap-free numbering, queue and credit notes | Accepted | 0 | Repository owner | 2026-11-26 | None | None | None |
| [0026](0026-payments-provider-interface-with-capability-flags-explicit-u.md) | Payments: provider interface with capability flags; explicit unknown state | Accepted; property spelling is camelCase per ADR-0034 | 0 | Repository owner | 2026-11-26 | None | None | None |
| [0027](0027-prepaid-only-no-cash-on-delivery.md) | Prepaid only; no cash on delivery | Accepted | ALL | Repository owner | 2026-11-26 | None | None | None |
| [0028](0028-market-id-and-currency-kept-as-constants.md) | market_id and currency kept as constants | Accepted | 0 | Repository owner | 2026-11-26 | None | None | None |
| [0029](0029-fayda-national-id-not-for-customers-seam-for-creators-and-st.md) | Fayda national ID: not for customers; seam for creators and staff in Stage B | Accepted | B | Repository owner | 2026-11-26 | None | None | None |
| [0030](0030-courier-app-deferred-until-a-delivery-partner-is-chosen.md) | Courier app deferred until a delivery partner is chosen | Accepted | A | Repository owner | 2026-11-26 | None | None | None |
| [0031](0031-deployment-onshore-registry-package-mirror-runner-pull-based.md) | Deployment: onshore registry, package mirror, runner, pull-based deploys | Proposed | A | Repository owner | 2026-11-26 | None | None | None |
| [0032](0032-canonical-catalogue-identifiers-productid-variantid-offerid.md) | Canonical catalogue identifiers: productId, variantId, offerId | Accepted | 0 | Repository owner | 2026-12-01 | None | None | None |
| [0033](0033-stage-c-to-e-modules-and-ownership-of-follows-consents-and-campaigns.md) | Stage C to E modules and ownership of follows, consents and campaigns | Accepted | C | Repository owner | 2026-12-03 | None | None | DA-008 |
| [0034](0034-naming-conventions-camelcase-json-snake-case-database.md) | Naming conventions: camelCase JSON and code, snake_case database, kebab-case files and paths | Accepted | 0 | Repository owner | 2026-12-03 | None | None | None |
| [0035](0035-biome-for-format-and-lint-typescript-eslint-on-money-and-state.md) | Biome for format and lint; typescript-eslint type-checked rules on money and state code | Accepted | 0 | Repository owner | 2026-12-03 | None | None | None |
| [0036](0036-test-strategy-vitest-playwright-maestro-fast-check-stryker.md) | Test strategy: Vitest, Playwright, Maestro, fast-check, StrykerJS and coverage floors | Accepted | 0 | Repository owner | 2026-12-04 | None | None | None |
| [0037](0037-software-supply-chain-pinning-age-gate-renovate-osv-syft-cosign.md) | Software supply chain: pinning, release-age gate, Renovate, OSV-Scanner, Syft and cosign with an OpenBao key | Proposed (depends on ADR-0031; confirmed by T0-019) | 0 | Repository owner | 2026-12-04 | None | None | T0-019 |
| [0038](0038-security-testing-asvs-level-2-semgrep-zap-gitleaks-and-header-baseline.md) | Security testing: ASVS 5.0 level 2 (level 3 for money and identity), Semgrep CE, ZAP, gitleaks and a header baseline | Proposed (confirmed by T0-025 and T0-051) | 0 | Repository owner | 2026-12-04 | None | None | T0-025, T0-051 |
| [0039](0039-code-quality-gates-for-agent-written-code.md) | Code-quality gates for agent-written code: strict TypeScript flags, Knip, jscpd, complexity limits and hygiene checks | Accepted | 0 | Repository owner | 2026-12-04 | None | None | None |
| [0040](0040-joint-mobile-release-versioning-and-platform-headers.md) | Joint mobile release, versioning, and platform headers | Accepted | B | Repository owner | 2026-12-04 | None | None | DA-007 |
| [0041](0041-checkout-transaction-coordinator-and-caller-owned-transaction.md) | Checkout transaction coordinator and caller-owned transaction context | Accepted | 0 | Repository owner | 2026-12-04 | None | None | DA-007 |
| [0042](0042-fiscal-immutable-corrections-and-credit-note-states.md) | Fiscal immutable corrections and credit-note states | Accepted | 0 | Repository owner | 2026-12-04 | None | None | DA-007 |
| [0043](0043-cart-line-quantity-limit-and-ddl-safety-ceiling.md) | Cart line quantity limit and DDL safety ceiling | Accepted | 0 | Repository owner | 2026-12-04 | None | None | DA-007 |
| [0044](0044-storefront-images-self-hosted-through-next-image-no-offshore-image-service.md) | Storefront images are self-hosted through next/image; no offshore image service | Proposed | 0 | Repository owner | 2026-12-06 | None | None | T0-017 |
| [0045](0045-background-jobs-on-a-postgresql-queue-redis-only-on-measured-need.md) | Background jobs on a PostgreSQL queue; Redis only on measured need | Accepted | 0 | Repository owner | 2026-12-15 | ADR-0008 | None | S-006 |
