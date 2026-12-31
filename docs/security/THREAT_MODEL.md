# Threat model

Stage: `[0]` baseline, reviewed again at the Stage A pre-launch gate (SECURITY_COMPLIANCE.md section 10: "threat model reviewed"). Task T0-051 holds the review. Method: STRIDE per trust boundary, written by the author of the design, **not yet reviewed by a second person**. That review is part of T0-051; until it is done this is a working draft and the status of every row below is "designed" or "gap", never "verified".

Evidence labels: **Decided** (existing documents), **Proposed** (this document). A control is cited by the document that defines it. A row marked **gap** has no control yet and names the task that adds one.

## 1. What is protected (assets)
| ID | Asset | Why it matters | Class (SECURITY_COMPLIANCE.md section 1) |
|---|---|---|---|
| A1 | Money movement: payment confirmations, refunds, ledger entries, stored value (gift cards, store credit) | direct financial loss; ledger is the source of truth | Restricted |
| A2 | Customer identity: phone, name, addresses, device records | privacy law, residency, fraud | Personal |
| A3 | Sessions and staff credentials | account takeover; staff access reaches everything | Restricted |
| A4 | Secrets and keys in OpenBao; backup keys | everything else falls if these fall | Restricted |
| A5 | Fiscal records and gap-free numbering | legal obligation; tampering is an offence | Restricted |
| A6 | Inventory counts and prices | revenue; overselling; margin | Internal |
| A7 | Source code, build pipeline, signing key | a poisoned build reaches every asset | Restricted |
| A8 | Availability of checkout and payment confirmation | lost sales, stuck money | — |

## 2. Actors
Anonymous visitor; customer; a customer abusing the system (promotions, returns, gift cards); bot operator (OTP, credential stuffing, scraping); malicious or compromised staff account; compromised warehouse device; compromised or hostile payment, SMS, fiscal or delivery provider; a supply-chain attacker; an agent that is manipulated by hostile text in data it reads (SECURITY_COMPLIANCE.md section 11); an insider with infrastructure access; a network attacker on a mobile network.

## 3. Trust boundaries
```mermaid
flowchart LR
  V[Browser / app] -->|B1 TLS, Caddy| EDGE[Caddy]
  EDGE -->|B2| API[Server HTTP]
  API -->|B3| DB[(PostgreSQL)]
  API -->|B3| RD[(Redis)]
  API -->|B4| OB[OpenBao]
  PRV[Payment, SMS, fiscal, delivery providers] -->|B5 webhooks| EDGE
  API -->|B6 outbound calls| PRV
  STAFF[Back-office, warehouse] -->|B7 allowed CIDRs, TOTP| EDGE
  CI[Repository, CI, registry] -->|B8 signed images| DEP[Deploy agent]
  CI -->|B10 Docker socket, harness-gate only| DK[Docker on the build machine]
  PRE[Previews, offshore] -.->|B9 no data, no secrets| CI
```
B1 public internet to edge; B2 edge to application; B3 application to data stores; B4 application to key custody; B5 provider to us (untrusted input); B6 us to provider (untrusted output); B7 staff network boundary; B8 build to run; B9 offshore previews to everything onshore (must not connect); B10 a job of the local CI mirror (`pnpm ci:local`) to the build machine's Docker.

## 4. Threats and controls
Status: **designed** = a control is specified in a named document and a task builds and tests it; **gap** = no sufficient control yet; **accepted** = residual risk accepted by the founder (none yet). The "Test" column names where the control is proven; SECURITY_TESTING.md section 3 turns each row into a check.

| ID | Boundary | STRIDE | Threat | Control (defined in) | Status | Task | Test |
|---|---|---|---|---|---|---|---|
| TM-001 | B5 | Spoofing | Forged payment webhook marks an order paid | Signature verified where the provider signs; server-side lookup is the only trust source where it does not; second verification call; amount and currency match (SECURITY_COMPLIANCE.md §4, ARCHITECTURE.md) | designed | T0-043 | replay and forged-signature tests |
| TM-002 | B5 | Tampering | Replayed or duplicated webhook creates a second payment effect | Dedupe table, reference uniqueness, replay window, idempotent consumers | designed | T0-043 | replay tests |
| TM-003 | B5 | Tampering | Customer shows a screenshot or receipt as proof of payment | Never proof of payment (§4) | designed | T0-043 | acceptance test |
| TM-004 | B2 | Tampering | Client sends a price, discount or total | Server re-prices at checkout; client values are display only | designed | T0-042 | tampered-price test |
| TM-005 | B2 | Tampering | Double submit or retry creates two orders or two refunds | `Idempotency-Key` on every state-changing POST (§4) | designed | T0-032 | replay tests |
| TM-006 | B2 | Elevation | Broken object-level authorisation: a customer reads or changes another customer's order, address or gift card | Customer id taken from the session, never from the request; per-route permission check; ownership filters in queries | designed | T0-034, T0-035 | authorisation matrix test (SECURITY_TESTING.md §3.2) |
| TM-007 | B7 | Elevation | A staff role performs an action outside its permission set | Roles and permissions as data; checked on every request; maker-checker for refunds, write-offs, payouts (IDENTITY_AND_SESSIONS.md) | designed | T0-035 | permission matrix test; maker cannot approve own action |
| TM-008 | B7 | Spoofing | Staff password phished or reused | Authenticator-app TOTP, short sessions, allowed CIDRs, separate admin and daily accounts, audit of every privileged action | designed | T0-034 | sign-in tests |
| TM-009 | B1 | Spoofing | OTP abuse: SMS pumping, enumeration, brute force | Per-number, per-IP, per-device, daily caps; five attempts; progressive delays; alert on global spike; refuse before calling the gateway | designed | T0-034 | rate-limit tests |
| TM-010 | B1 | Spoofing | SIM swap or recycled number takes over an account | Phone plus trusted device; new device gives a `LIMITED` session; cooling periods; staff-assisted recovery audited | designed | T0-034 | new-device and recycled-number tests |
| TM-011 | B1 | Tampering | Cross-site request forgery on cookie sessions | SameSite cookies plus CSRF tokens; strict same-origin CORS | designed | T0-034 | CSRF test |
| TM-012 | B1 | Tampering | Cross-site scripting through user text (reviews, names, addresses, Ge'ez text) | Output encoding by the framework, Zod validation at the edge, CSP (SECURITY_TESTING.md §5) | designed | T0-025 | CSP header test; XSS payload fixtures |
| TM-013 | B1 | Info disclosure | Personal data in logs, events, errors, URLs, analytics | PII scrubber (T0-024); rule in AGENTS.md; planted-string tests (TEST_INFRASTRUCTURE.md §2) | designed | T0-024 | scrubber and planted-string tests |
| TM-014 | B2 | Info disclosure | Error responses or stack traces leak internals | 500 masking, problem+json with trace id only | designed | T0-031 | error contract tests |
| TM-015 | B3 | Info disclosure | Database dump or backup exposes personal data | Identity vault with per-customer keys, crypto-shredding; client-side encrypted backups with a separate key | designed | T0-023, S-008 | restore drill; shred proof of concept |
| TM-016 | B3 | Tampering | Direct database change of ledger or fiscal rows | Append-only journal and balance triggers (`stage0_integrity.sql`); application role cannot alter schema; migrator role separate | designed | T0-023 | `tests/sql/` |
| TM-017 | B3 | Tampering | SQL injection | Kysely parameterised queries; no string-built SQL outside migrations; Semgrep rule (SECURITY_TESTING.md §2) | designed | T0-025 | Semgrep fixture |
| TM-018 | B4 | Elevation | Secret read by the wrong service or leaked in a repository | OpenBao per-service policies (ENVIRONMENTS.md §3); gitleaks hook and scan; push protection | designed | T0-025, S-008 | gitleaks fixture; policy test |
| TM-019 | B4 | Info disclosure | Loss or theft of unseal keys or backup keys | Key custody drill, documented unseal procedure, separate backup key | designed | S-008 | custody drill |
| TM-020 | B8 | Tampering | Poisoned dependency or build | SUPPLY_CHAIN.md: age gate, trust policy, scans, signed images verified before start | designed | T0-019 | bad-fixture runs |
| TM-021 | B8 | Elevation | A pull request exfiltrates CI secrets or modifies the pipeline | Read-only default token; no secrets for pull requests from forks or previews; CODEOWNERS on `.github/` and `tools/`; third-party actions pinned by digest | designed | T0-018 | workflow review; branch-protection check |
| TM-022 | B8 | Elevation | A hostile instruction hidden in data, a web page or an issue steers an agent into leaking data or changing code | Agents never touch production or real data; instructions in data are untrusted (§11); independent review; human review of sensitive paths | designed | T0-018 | review process; hygiene gates |
| TM-023 | B9 | Info disclosure | Preview environment holds or reaches real data | Synthetic data only, separate registrable domain, no credential for staging or production (ENVIRONMENTS.md §1) | designed | T0-029 | config guard tests |
| TM-024 | B5 | Denial | Webhook flood or slow-loris on the edge | Caddy limits and timeouts; per-endpoint rate limits; webhook handler does bounded work and enqueues | designed | S-007 | load and rate-limit tests |
| TM-025 | B2 | Denial | Expensive endpoints (search, list with large `limit`) exhausted by a bot | Maximum `limit` 100 (Q-009); Redis rate limits per client type; search budget | designed | T0-030 (maximum `limit`), T0-025 (rate limits) | k6 smoke; list-limit tests; rate-limit tests |
| TM-026 | B6 | Denial | Provider outage leaves orders in limbo | Explicit `unknown` payment state; resumable state machines; reconciliation; provider-outage runbook | designed | T0-043, T0-050 | failure-injection test |
| TM-027 | B2 | Tampering | Gift-card code guessing or reuse | Codes stored hashed with a pepper; shown once; attempt limits; redemption is a ledger posting | designed | stored-value task (Stage B) | brute-force rate test |
| TM-028 | B2 | Tampering | Promotion, return and refund abuse | Risk module rules, maker-checker, refund never exceeds captured amount (property tests) | designed | T0-048 | property tests |
| TM-029 | B7 | Repudiation | A staff member denies an action | Audit log of privileged actions, append-only, with actor and trace id | designed | T0-035 | audit tests |
| TM-030 | B2 | Info disclosure | Server-side request forgery or open redirect through a URL field | No server fetch of customer-supplied URLs in Stage 0; redirect targets from an allow-list; Semgrep rule | gap | T0-025 | Semgrep fixture |
| TM-031 | B2 | Tampering | Unsafe file upload (creator photos, returns images, CSV imports) | Type and size checks, re-encode images, store outside the web root with random keys, antivirus decision pending | gap | media and import tasks | upload fixtures (TEST_INFRASTRUCTURE.md §3 CSV) |
| TM-032 | B1 | Spoofing | Mobile app tampering or token theft from the device | Tokens in platform secure store; server-driven checks; minimum-version gate; no secret in the app bundle | designed | Stage B (S-009) | mobile security checklist |
| TM-033 | B7 | Elevation | Warehouse device lost or compromised | Device-bound sessions, remote revocation, offline queue is append-only scan events with server-side validation | designed | warehouse tasks (Stage A) | device revocation test |
| TM-034 | B3 | Denial | Worker or Redis loss drops jobs or locks | Database is the source of truth; jobs and outbox in PostgreSQL (ADR-0038); DB-backed sweeper | designed | T0-033 | worker-kill failure-injection test; INV-003 sweeper test with Redis stopped |
| TM-035 | B1 | Info disclosure | A third-party script or tag on the storefront exfiltrates personal data | No third-party tag manager; Umami self-hosted; CSP `script-src` allow-list; Google Maps client-side only on address screens (ADR-0019) | designed | T0-025, S-004 | CSP test; script inventory check |
| TM-036 | B1 | Info disclosure | The health routes answer the public internet and tell an attacker which stores are down, because Caddy sends all of `/api/*` to the server | The edge refuses `/api/health/*` from outside; the routes are marked internal (docs/api/contracts/core-ops.md) and name no address or version | designed | S-007 | a request for `/api/health/ready` through the edge is refused |
| TM-037 | B10 | Elevation | A local CI job that holds the build machine's Docker socket controls that machine, so a change to a workflow step could reach the source code and the build tools (A7) | `tools/ci-local/plan.mjs` gives the socket to `harness-gate` alone, and only for a step that is exactly `pnpm test:int` with at most a file filter; text that mentions the command gives nothing. The limit protects against a mistake that gives Docker to another job or to a step that only mentions the command. It does not have to stop someone who edits `harness-gate` itself, because they could change the tests it runs, and those can use the socket (founder, 2026-12-31) | designed | T0-148 | `tests/ci-local/plan.test.mjs` and `tests/ci-local/run.test.mjs` (G-076) |

## 5. Not modelled yet
Stage C to E features (reviews, social, recommendations, analytics warehouse) and the creator dashboard get their own rows when those stages begin. The legal and counsel questions on stored value and data transfer (X-007) are not security controls and stay in the compliance register.

## 6. Review procedure (T0-051)
1. A second person, or an agent session that did not write this file, walks each boundary and adds missing threats.
2. Each **gap** gets a task or an accepted-risk record signed by the founder with an expiry date.
3. Each **designed** row is traced to a named test; a row with no test is a gap.
4. The model is revisited when a boundary changes (a new provider, a new entrypoint, hosting mode 2 or 3) and before each stage gate.
5. Findings from the penetration test (SECURITY_TESTING.md §7) are mapped back to rows; a finding with no row means the model was missing a threat.
