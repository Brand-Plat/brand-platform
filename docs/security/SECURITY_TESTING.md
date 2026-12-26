# Security testing

Stage: `[0]` pipeline and baseline checks, `[A]` staging scans and penetration test before launch. Decision record: ADR-0043. Built by T0-025 (pipeline), T0-051 (threat-model review) and the pre-launch gates of SECURITY_COMPLIANCE.md section 10. Input: [THREAT_MODEL.md](THREAT_MODEL.md). Rows in the gate catalogue ([QUALITY_GATES.md](../testing/QUALITY_GATES.md)) are the single place that says when each check runs and whether it blocks.

Evidence labels: **Decided**, **Verified** (documentation read 2026-12-04; nothing here has been executed in this repository), **Proposed**.

## 1. Standard and target
- **OWASP ASVS 5.0.0** (published May 2025; 17 chapters and about 345 requirements, Verified) is the checklist. Target: **level 2 for the whole application, level 3 for the ledger, payments, authentication, session management and the identity vault** (Proposed; level 3 is for applications that protect high-value transactions and sensitive data).
- T0-051 produces `docs/security/ASVS_CHECKLIST.md`: every ASVS 5.0.0 requirement at level 2 (and level 3 for the listed areas) with one of `met (test id)`, `not applicable (reason)`, `gap (task)`. Requirement text is copied from the published standard by the task, not paraphrased here. Chapter names are not repeated in this document because they were not re-read for it.
- The checklist is a Stage A gate: no `gap` without a task, no `met` without a named test or document.

## 2. Static analysis (SAST)
| Check | Tool | Notes | Evidence |
|---|---|---|---|
| Security rules over source | Semgrep Community Edition, run with `--metrics=off` and rules from files in the repository (`tools/semgrep/`); no rule fetched from the registry at run time | The engine is LGPL-2.1. Semgrep's own rules are under the Semgrep Rules License v1.0 and are not vendored until their terms are read against our use; Stage 0 ships our own rules. Local rules send no metrics. | Verified |
| Our own rules (minimum set) | SQL built by string concatenation or template literal outside migrations; `child_process` and `eval`; `fetch` of a URL that comes from a request; `redirect` to a request value; `Math.random` for tokens or codes; `console.*` in server code; JWT or token comparison with `==`; `any` cast of request bodies; raw `innerHTML` and `dangerouslySetInnerHTML`; missing `await` on a webhook handler (also caught by the strict ESLint zone, ADR-0031) | each rule has a passing and a failing fixture in `tests/fixtures/semgrep/` | Proposed |
| Type-aware correctness | typescript-eslint strict zone and Biome (ADR-0031) | counts as SAST for money and state code | Decided |
| Dependency vulnerabilities, licences, secrets | SUPPLY_CHAIN.md section 5 | | Proposed |
| Infrastructure files | Semgrep or a linter over Compose, Caddy and workflow files for obvious mistakes (privileged containers, `latest` tags, secrets in environment blocks, `pull_request_target`) | tool for workflows chosen in T0-025 (candidate: actionlint for syntax plus Semgrep rules for policy) | Proposed |

## 3. Tests derived from the threat model and ASVS
Automated tests in the normal suite (Vitest, Testcontainers), named after the threat ID so `check:trace`-style tooling can list coverage. They run on every pull request that touches the module.

1. **Webhook trust** (TM-001, TM-002, TM-003): forged signature, replay, duplicate, out-of-order, wrong amount, wrong currency, late success after expiry.
2. **Authorisation matrix** (TM-006, TM-007): a generated test crosses every route in the OpenAPI document with each role fixture (anonymous, customer A, customer B, each staff role, warehouse device) and asserts the expected status (200 or 403/404). Routes absent from the expected-access table fail the test, so a new route cannot ship without an access decision.
3. **Object-level access** (TM-006): customer B requests customer A's order, address, gift card, return and receipt by id; each returns 404 (ADR-0013 problem details).
4. **Session and OTP** (TM-009, TM-010, TM-011): limits, expiry, attempt counts, new-device `LIMITED` session, CSRF token required on cookie sessions, session revocation takes effect on the next request.
5. **Error and log hygiene** (TM-013, TM-014): planted phone, name, address and token strings never appear in logs, problem details or URLs; a forced 500 shows no stack.
6. **Input handling** (TM-012, TM-017, TM-030): Ge'ez and mixed-script text round-trips unchanged; script payloads in reviews, names and addresses are stored as text and rendered encoded; SQL metacharacters in search and filters change nothing.
7. **Rate limits** (TM-009, TM-025): every limited endpoint returns the problem-details rate-limit response after its limit and recovers after the window.
8. **Environment guards** (TM-023): the configuration guard rules in ENVIRONMENTS.md section 2.

## 4. Dynamic scanning (DAST)
| Check | Tool | Target | When | Evidence |
|---|---|---|---|---|
| API scan from the OpenAPI document | OWASP ZAP packaged scan `zap-api-scan.py` | **staging only**, with synthetic accounts for each role | nightly, and before a stage gate | Verified (script exists); ZAP's own licence is Proposed to be confirmed in T0-025 |
| Baseline passive scan of the storefront | ZAP baseline scan | staging and preview | on merge to `main` | Proposed |
| Authenticated flows | the Playwright end-to-end run proxied through ZAP, or ZAP automation with scripted login | staging | before a stage gate | Proposed |

Rules: DAST never targets production or any environment holding real data; scans are rate-limited so they do not trigger OTP sends to real numbers (the SMS gateway is in test mode in staging); the scan account set uses the reserved test phone range; scan reports contain no personal data and are stored with the release record. The scan runs on the onshore runner when it exists; before that it targets only an ephemeral stack with synthetic data.

## 5. Security headers and content security policy
Set at Caddy for the storefront and back-office (HOSTING_AND_DEPLOYMENT.md "Edge"), and by the application for anything Caddy does not front. The storefront also sends them itself, except the script, style, picture, font and connection parts of the policy, which T0-025 adds (`apps/storefront/lib/utils/production-rules.ts`). Its trailing-slash redirects, the API answers it passes on and its answers to malformed addresses carry none of them, so Caddy must. A test in CI requests the preview and staging and compares the headers with this table.

| Header | Value | Notes |
|---|---|---|
| `Strict-Transport-Security` | `max-age=31536000` | `includeSubDomains` only after every subdomain serves HTTPS (ENVIRONMENTS.md §1); `preload` only by decision |
| `Content-Security-Policy` | starts as `default-src 'self'; script-src 'self' 'nonce-<per-response>' 'strict-dynamic'; style-src 'self'; img-src 'self' data: <MEDIA_ORIGIN>; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'` | Deployed first as `Content-Security-Policy-Report-Only` with reports sent to our own endpoint (scrubbed), tightened to enforcing by T0-025 when no violation remains. The address-pin screen needs map origins (`<MAPS_ORIGINS>`, S-004); they are added to that route's policy only. Whether Next.js can run with `style-src 'self'` without `'unsafe-inline'` is confirmed in T0-025; if not, the fallback is a nonce on styles, not `'unsafe-inline'`. |
| `X-Content-Type-Options` | `nosniff` | |
| `Referrer-Policy` | `strict-origin-when-cross-origin` | no personal data in URLs anyway (AGENTS.md) |
| `Permissions-Policy` | `camera=(), microphone=(), payment=(), geolocation=(self)` | geolocation only for the address pin; widened per route if needed |
| `Cross-Origin-Opener-Policy` | `same-origin` | |
| `Cache-Control` | `no-store` on authenticated and personal responses | public catalogue pages cache as designed |
| Cookies | `__Host-` prefix, `Secure`, `HttpOnly`, `SameSite=Lax`, no `Domain` attribute | session cookie; CSRF token separate (IDENTITY_AND_SESSIONS.md) |
| CORS | none: same origin; the mobile app uses bearer tokens | |
| `Server` and framework banners | removed | |

## 6. Rate limits and WAF
Caddy has weak built-in rate limiting (ADR-0016), so the primary control is **application-level limiting backed by Redis**, keyed by client type and endpoint class (SECURITY_COMPLIANCE.md section 4). Caddy provides request-size limits, timeouts and connection limits. A WAF module is evaluated only if abuse appears (HOSTING_AND_DEPLOYMENT.md); the trigger is recorded in ADR-0043.

Limit classes (all values live in CONFIG_CATALOGUE.md as configuration, with the OTP values already catalogued; the other values below are **starting points from no measurement** and are tuned during load tests in T0-050 and Stage A):

| Class | Applies to | Key | Starting limit |
|---|---|---|---|
| OTP and sign-in | OTP send, OTP verify, staff sign-in | number, IP, device | catalogued: 5 sends per number per hour, 20 per IP per hour, 10 per number per day (CONFIG_CATALOGUE.md); verify attempts five per challenge (IDENTITY_AND_SESSIONS.md) |
| Checkout and payment | checkout submit, payment initiation, gift-card redemption | session | 10 per minute |
| Search and listing | search, list routes | IP and session | 60 per minute |
| General read | other authenticated reads | session | 300 per minute |
| Staff | back-office and warehouse API | staff session | 120 per minute |
| Webhooks | provider endpoints | source IP when the provider publishes ranges, otherwise global | bounded work per request; 600 per minute global |

Every limited response is problem+json with a stable error code and a `Retry-After` header; every limit emits a metric with an endpoint-class label only (no personal label, OBSERVABILITY.md).

## 7. Secret scanning
gitleaks runs in the `pre-commit` hook on staged changes, on every pull request, and as a full-history scan nightly and at release (SUPPLY_CHAIN.md section 5). Custom rules cover our own token formats (session, OTP key, gift-card code) once they exist. GitHub secret scanning with push protection is a second layer (ENGINEERING_WORKFLOW.md section 7). A confirmed leaked secret is rotated in OpenBao first and removed from history second; the incident goes in the register.

## 8. Findings: severity and time to fix (Proposed)
| Severity | Examples | Release | Fix or mitigate within |
|---|---|---|---|
| Critical | auth bypass, payment forgery, remote code execution, exposed secret, personal data exposure | blocked | 24 hours (or take the feature offline) |
| High | object-level authorisation gap, stored XSS, SQL injection without proven exploit, vulnerable dependency reachable from our code | blocked | 7 days |
| Medium | missing header, verbose error, rate-limit gap, vulnerable dependency not reachable | allowed with a written accepted-risk record | 30 days |
| Low | hardening and informational | allowed | 90 days or closed with a reason |

An accepted-risk record names the finding, the reason, the compensating control, an owner and an expiry date; it lives in `docs/security/ACCEPTED_RISKS.md` (created by T0-025 when the first record is needed). Scanner findings that are false positives are suppressed in the tool's configuration with the finding ID and a reason, and the suppression has an expiry.

## 9. Penetration test (pre-launch gate)
An external tester runs against staging with synthetic data before Stage A launch; scope is every route in the OpenAPI document, the webhook endpoints, the back-office and warehouse apps, the OTP flow and the edge configuration; mobile is a separate engagement before the Stage B launch. Rules of engagement are signed before the test; no real customer data is involved. Every finding is mapped to a threat-model row (THREAT_MODEL.md section 6), fixed or accepted by section 8, and re-tested. The report is stored with the release record. The tester is chosen by the founder; Ethiopian availability of a qualified tester is an open question (X-series task to be added when quotes are sought).

## 10. Mobile (Stage B)
Checklist from OWASP MASVS and the mobile section of ASVS to be adopted when the mobile app starts (S-009); minimum items now: tokens only in the platform secure store, no secret in the bundle (checked by gitleaks over the build output), certificate handling left to the platform, server-driven minimum-version gate.

## 11. Open items
- ZAP and Semgrep configuration and licence confirmation (T0-025).
- Whether Next.js allows an enforcing CSP without `'unsafe-inline'` for styles (T0-025).
- Map and media origins for the CSP (S-004, MEDIA.md).
- Penetration tester sourcing and budget.
