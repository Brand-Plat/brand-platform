---
name: security-tests
description: Use when writing tests for input validation, a domain primitive, a parser, a webhook, an authorisation check, a rate limit, a feature flag or kill switch, an expensive or costly operation (OTP, SMS, search, checkout), or a threat-model control; or when deciding which security cases a new endpoint, job or form needs.
---

# Security tests

Most security tests are ordinary unit and integration tests aimed at the inputs and states attackers use. Write them with the feature, not before launch. Source: Deogun, Johnsson and Sawano, Secure by Design, chapter 8.

## Four kinds of input for every boundary

For each domain primitive, parser and command, test all four. (R-SEC-015)

| Kind | Examples here |
|---|---|
| Normal | `+251911234567`, quantity 2, a short Amharic landmark |
| Boundary | quantity 1 and the limit, limit + 1; a name at the maximum length and one character over; the last second before an OTP expires |
| Invalid | landline numbers, `0`, `-1`, a UUID of the wrong kind, an unknown enum value, a malformed signature |
| Extreme | a 1 MB string, deeply nested JSON, mixed scripts and combining marks, script and SQL payloads, null bytes |

Two cases to always include:
- **Valid Ethiopic and mixed-script text round-trips unchanged** wherever free text is accepted. Rejecting it is a bug too.
- **Oversized input fails fast,** before any regular expression or database work.

## Flags and switches

- Every feature flag that changes behaviour gets a test for each state. The rule of thumb in the book: one test per toggle, and watch the combinations. (R-SEC-016)
- A flag for a later stage cannot be switched on early (CFG-001). Test that refusal.
- A change to a security, money or stock flag, or to a kill switch (pause looks, maintenance mode, disable a payment method), is audited. Test that the audit row is written. (R-SEC-016)

## Availability is security

Cheap requests that cause expensive work are an attack. (R-SEC-017)
- OTP and SMS sends cost money per message.
- Search facets cost database time.
- Checkout locks stock.
- Webhooks trigger provider lookups.

For each one, test that the limit holds: the problem-details rate-limit response with `Retry-After` after the limit, recovery after the window, and a safe local default when Redis is down. The load and abuse runs at the stage gate exercise them at scale.

## Name tests after the threat

Tests for a threat-model control carry the threat id in their name (`TM-006 customer B cannot read customer A's order`), so coverage can be listed. Use the categories in SECURITY_TESTING.md §3: webhook trust, the authorisation matrix, object-level access, session and OTP, error and log hygiene, input handling, rate limits, environment guards. Shape them with `unit-test-design` and `integration-testing`. Fakes stay at the boundary (`test-doubles-boundaries`).

## By stage

Your stage is the task's `stage`, never later than `CURRENT_STAGE` in docs/STAGES.md. Apply every row up to it. A later row only tells you what to keep compatible; build nothing from it.

| Stage | What applies |
|---|---|
| [0] | The SECURITY_TESTING.md §3 tests for each Stage 0 route and webhook. The four kinds of input for each domain primitive. Flag tests, including the stage refusal (CFG-001). Log-hygiene tests with planted phone, name and token strings. SAST, secret scanning and dependency scanning in CI. |
| [A] | Abuse and availability tests for OTP, SMS, checkout, search and webhooks, and the 3× load test with abuse mixed in (R-SEC-017). ZAP against staging, the ASVS level 2 and 3 checklist completed with evidence, an external penetration test with findings fixed, and kill-switch tests (CFG-005). |
| [B] | Mobile security tests (SECURITY_TESTING.md §10): token storage, minimum-version gate, kill switch. Gift-card brute-force lockouts, payout step-up, and second-provider webhook trust tests. |
| [C] | User-generated content (reviews, fit feedback): stored as text, rendered encoded, spam limits. Consent gates tested on every analytics and recommendation path. |
| [D] | Authorisation tests on every service-to-service call. A service never trusts its caller's checks. |
| [E] | The offshore public tier is tested to serve public data only and to hold no account, cart or order endpoints (CFG-007). |

## Project binding

- Test categories, DAST, headers, rate-limit classes, the penetration test and finding deadlines: [SECURITY_TESTING.md](../../../docs/security/SECURITY_TESTING.md). Threat ids: [THREAT_MODEL.md](../../../docs/security/THREAT_MODEL.md). Both founder-owned.
- Pre-launch gates: [SECURITY_COMPLIANCE.md](../../../docs/security/SECURITY_COMPLIANCE.md) §10. ASVS target: ADR-0043 and [ASVS_CHECKLIST.md](../../../docs/security/ASVS_CHECKLIST.md).
- Flags and kill switches: the `config` module spec (CFG-001, CFG-005). Unfixed findings are recorded only in [ACCEPTED_RISKS.md](../../../docs/security/ACCEPTED_RISKS.md), by the founder.
- Test data is synthetic. Planted strings in tests are fake, never a real person's details (AGENTS.md).
