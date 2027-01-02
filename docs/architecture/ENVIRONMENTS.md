# Environment specification

Stage: `[0]` design, `[A]` staging and production built. Built by T0-014 (local stack), T0-015 (configuration), T0-028 (provider mocks), T0-029 (environment definitions), T0-013 and T0-050 (pipeline and rollback proof). Complements [HOSTING_AND_DEPLOYMENT.md](HOSTING_AND_DEPLOYMENT.md) (which states the environment list, data classes and delivery pipeline) and ADR-0041 (**Proposed**, so the onshore runner, registry and mirror below are a design until the ADR is accepted).

Evidence labels: **Decided**, **Verified**, **Proposed** as defined in [ENGINEERING_WORKFLOW.md](../process/ENGINEERING_WORKFLOW.md).

## 1. The five environments
| | local | ci | preview | staging | production |
|---|---|---|---|---|---|
| Purpose | development | automated tests | review of one pull request | mirror of production topology, payment sandboxes, load and security scans | live shop |
| Data | synthetic | synthetic | synthetic | synthetic | real, onshore only |
| Where | the developer's or agent's machine | CI runner (onshore runner once ADR-0041 is accepted; GitHub-hosted runner until then, synthetic data only) | offshore allowed (ADR-0015) | onshore | onshore |
| Lifetime | until deleted | one job | opened with the PR, destroyed on close or after 7 days | permanent | permanent |
| Instances | Docker Compose: PostgreSQL, Redis, OpenBao (dev mode), object-store emulator, provider mocks, optional GlitchTip | Testcontainers: one PostgreSQL and one Redis per run (TEST_INFRASTRUCTURE.md section 2) | one stack per PR: server (HTTP and worker), storefront, PostgreSQL, Redis, provider mocks; smallest size | production topology at about half size (HOSTING_AND_DEPLOYMENT.md): server HTTP and worker, storefront, PostgreSQL primary and replica, Redis, OpenBao, Caddy, observability | full topology |
| Domain | `localhost` | none | `pr-<number>.<PREVIEW_DOMAIN>` | `staging.<DOMAIN>` | `<DOMAIN>` |
| OpenBao | dev-mode instance, throw-away | none; tests inject fakes | none; values come from the preview's generated configuration with synthetic secrets | **own instance**, own unseal keys and credentials | own instance, key custody per ADR-0008 |
| Providers | mocks only | mocks and recorded fixtures | mocks only | sandboxes: Chapa sandbox, SMS gateway test mode, fiscal sandbox or stub | live |
| Who may deploy | anyone | CI | CI, automatically, on pull request open and update | the deploy agent, automatically, on every merge to `main` | the founder only, by promoting an image digest that is already running in staging |

`<PREVIEW_DOMAIN>` is a different registrable domain from `<DOMAIN>`, so no cookie, CORS or HSTS setting of a preview can reach production (cookies are domain-bound, PLACEHOLDERS.md). Staging is a subdomain of `<DOMAIN>`; every cookie is host-only (no `Domain` attribute) and HSTS on production does not use `includeSubDomains` until staging and every other subdomain serve HTTPS.

## 2. Runtime configuration
- One variable, `APP_ENV`, with the values `local`, `ci`, `preview`, `staging`, `production`. The configuration module (T0-015) validates the whole environment with Zod at boot and refuses to start on a missing or invalid value.
- Provider modes are separate variables: `PAYMENT_PROVIDER_MODE` (`mock`, `sandbox`, `live`), `SMS_PROVIDER_MODE` (`mock`, `sandbox`, `live`), `FISCAL_PROVIDER_MODE` (`stub`, `sandbox`, `live`).
- `DEBUG_ENDPOINTS_ENABLED` (`true` or `false`) turns the debug endpoints on.
- `HTTP_HOST` (`127.0.0.1` or `0.0.0.0`) and `HTTP_PORT` (1 to 65535) say where the HTTP process listens; the worker reads them and opens no listener. `RELEASE_ID` is the release id of section 5 (`YYYY.MM.DD.N+sha`), which every log line carries.
- **Guard rules, tested in T0-015:** `production` refuses to boot if any provider mode is not `live` or if debug endpoints are enabled. Every other environment refuses to boot if any provider mode is `live`. `local`, `ci` and `preview` are the only environments that may use `mock`.
- **Guard rule, tested in T0-029:** `production` refuses to boot if a secret was read from a file or the process environment instead of OpenBao. No variable holds a secret yet.
- Every variable is required in every environment and has no default in code. A new variable arrives with the task that first reads it.
- `.env.example` lists every variable with a placeholder value and a comment saying which environments set it. A test compares the example with the Zod schema in both directions (no variable in one and not the other). Real values never appear in the repository (SECURITY_COMPLIANCE.md section 5).
- Feature flags and remote configuration (T0-036, CONFIG_CATALOGUE.md) differ per environment through data, not through code branches on `APP_ENV`.

## 3. Secrets in OpenBao (Decided: ADR-0008; Proposed: path layout)
Each environment that has an OpenBao instance uses the same layout. The environment name stays in the path so a mistaken cross-environment configuration is visible in review and in the audit device.

| Path (KV v2 mount `kv`) | Contents | Read by |
|---|---|---|
| `kv/<env>/server/database` | connection details for the application role and the migrator role (two roles: the application cannot alter schema); the migrator's address goes straight to PostgreSQL, never through the pooler (ADR-0057) | server HTTP and worker (application); deploy agent (migrator) |
| `kv/<env>/server/database-readonly` | analytics read-only role | analytics tool |
| `kv/<env>/server/redis` | Redis URL and password | server |
| `kv/<env>/providers/chapa` | secret key, webhook signing secret (shape per S-003) | server |
| `kv/<env>/providers/sms-primary`, `kv/<env>/providers/sms-secondary` | gateway credentials, sender ID | server |
| `kv/<env>/providers/fiscal` | provider credentials | server |
| `kv/<env>/providers/maps` | Gebeta key | server |
| `kv/<env>/auth/session-signing` | session signing key, rotated with overlap | server |
| `kv/<env>/auth/otp-hmac` | key for OTP storage | server |
| `kv/<env>/auth/gift-card-pepper` | pepper for hashed gift-card codes | server |
| `transit/<env>/` keys: `identity-master`, `backups`, `analytics-pseudonym` | encryption keys; per-customer data keys are derived and wrapped by `identity-master` (ADR-0009, S-008) | server (encrypt and decrypt only); never exported |
| `kv/<env>/ops/…` | observability, error reporter, mirror and registry credentials | deploy agent, observability stack |

Rules: each service authenticates with its own OpenBao identity and a policy that grants read on exactly its paths (Proposed: AppRole or equivalent, chosen in S-008). The CI runner and previews hold no production or staging credential and no path to either OpenBao. The audit device is on in staging and production. Secret rotation procedure, unseal and custody drill are runbooks (HOSTING_AND_DEPLOYMENT.md, SECURITY_COMPLIANCE.md section 10).

## 4. Seed data
| Profile | Contents | Used in |
|---|---|---|
| `reference` | the single `market` row (`ET-AA`, ETB), roles and permissions as data, configuration defaults, feature-flag defaults, error and notification template references | every environment, applied by migrations or an idempotent seed command; the only profile production ever receives |
| `demo` | a synthetic catalogue (about 50 products with variants, offers, images from `tests/fixtures`), synthetic customers with phone numbers from the reserved test range, staff users with explicit permission sets, sample orders in each state | local, preview, staging |
| `load` | generated volume sized for the 3× peak test (TESTING_GUIDE.md): large catalogue, many customers, many orders | staging only, on demand |

Production data is never copied to any other environment, not even scrubbed (SECURITY_COMPLIANCE.md section 2). Seed commands are idempotent, refuse to run with `APP_ENV=production` for `demo` and `load`, and print what they changed. Phone numbers, names and addresses in seeds are generated by the data builders (TEST_INFRASTRUCTURE.md section 2), never copied from a person.

## 5. Promotion: pull request to production
1. **Pull request:** CI runs the gates in [QUALITY_GATES.md](../testing/QUALITY_GATES.md). A preview is deployed with synthetic data.
2. **Merge to `main`:** the release job builds each image **once**, from the merged commit, on the onshore runner. It produces a CycloneDX SBOM, signs the image and attaches the SBOM as an attestation with a key held in OpenBao (SUPPLY_CHAIN.md), and pushes to the onshore registry. The release id is `YYYY.MM.DD.N+sha` (ENGINEERING_WORKFLOW.md section 5).
3. **Staging:** the pull-based deploy agent on the staging host sees the new signed digest, verifies the signature, runs expand-only migrations over the migrator's direct address, restarts services and runs health checks. A concurrent index is the only pending migration of its run, with its own time limits in the connection URL (MIGRATIONS.md, rules 4 and 5). Staging-only gates run: end-to-end suite, contract tests against the Chapa sandbox, nightly ZAP API scan (SECURITY_TESTING.md), and before a stage gate the load and failure-injection runs.
4. **Promotion:** the founder triggers promotion of that same digest to production. Nothing is rebuilt. The production agent verifies the signature and the SBOM attestation, takes a pre-deploy backup marker, runs expand-only migrations first, over the migrator's direct address, starts the new version beside the old, checks health, switches traffic, and keeps the previous tag for rollback. A contract migration (dropping or tightening) is a later, separate promotion after the expand phase has been live and the old code is gone (MIGRATIONS.md). A concurrent index is a promotion of its own too: it is the only pending migration of its run, with its own time limits in the connection URL (MIGRATIONS.md, rules 4 and 5).
5. **Rollback:** redeploy the previous tag. Database changes are forward-only and compatible by design, so rollback needs no down migration. T0-050 proves deploy and rollback end to end before Stage A.
6. **Break-glass hotfix:** the founder builds from the onshore Git mirror, signs with the same key, deploys, and reconciles into `main` within one working day (ENGINEERING_WORKFLOW.md section 7).

Mobile: store builds are produced per profile (`development`, `preview`, `production`); each profile fixes the API base URL and nothing else. The server-driven version gate (T0-036) lets production refuse an old build. Mobile releases cannot be hotfixed offline (HOSTING_AND_DEPLOYMENT.md); S-009 and the mobile tasks decide the build service. Builds contain code and no personal data, which is what the offshore rule allows.

## 6. Local provider mocks (T0-028)
One small mock server, `infra/mocks/`, started by the dev compose stack and by preview. Its behaviour comes from recorded sandbox responses stored with the date they were recorded (`tests/fixtures/providers/<provider>/`, TEST_INFRASTRUCTURE.md). **No endpoint path, header name or payload shape of a real provider is written in this document**; S-003 records them, and the mock is built from those recordings. Until S-003 is done the mock exists as a shape-unverified stub and every test that uses it says so.

| Mock | Controls | Scenarios |
|---|---|---|
| Payment (Chapa shape from S-003) | a control endpoint chooses the scenario per payment reference; the mock calls the server's webhook URL with a correctly signed body using the dev secret | success; failed; stays pending; late success after expiry; duplicate webhook; out-of-order webhooks; webhook with a wrong signature; amount mismatch; refund accepted; refund rejected; provider timeout |
| SMS gateway | a read endpoint returns the messages "sent" so a developer or test can read the OTP; a control endpoint chooses the scenario | delivered; delayed; failed; duplicate delivery receipt; sender-ID rejected |
| Fiscal | the `FiscalAdapter` stub from T0-046 | gap-free numbering under concurrency; provider down; credit note |
| Delivery partner | the stub from T0-047 | code confirms delivery; delivery failed |

The mock listens on localhost only, never on a public interface, and refuses to start when `APP_ENV` is `staging` or `production`. A test proves both.

## 7. Runtime versions
Node.js 26 is Active LTS (2026-10-28) with end of life on 2029-04-30; 24 and 22 are in maintenance (Verified: nodejs.org release index and schedule, 2026-12-15). Next.js 16.5 and Expo 58.1 support it (npm `engines`, 2026-12-15). The root `package.json` `devEngines` field pins Node.js 26.15.0 and pnpm 12.29.0, and pnpm, Turborepo and CI read it (ADR-0045). Container base images use the same major when they arrive. The pin is one number in one place per artifact; a drift check is part of `tools/check-hygiene.mjs` (QUALITY_GATES.md).

## 8. Open items
- Q-015 (Node.js line, decided in ADR-0045); `<PREVIEW_DOMAIN>`, `<DOMAIN>` (PLACEHOLDERS.md).
- Where previews run (offshore host not chosen) and which mobile build service is used (S-009).
- The onshore runner, registry and mirror do not exist until ADR-0041 is accepted and X-008 quotes are in; until then CI runs on GitHub-hosted runners with synthetic data only, and no image is deployed anywhere.
- AppRole versus another OpenBao auth method per service: S-008.
