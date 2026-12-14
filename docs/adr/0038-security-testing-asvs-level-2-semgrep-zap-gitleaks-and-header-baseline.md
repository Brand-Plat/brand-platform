# ADR-0038: Security testing: ASVS 5.0 level 2 (level 3 for money and identity), Semgrep CE, ZAP, gitleaks and a header baseline

Status: Proposed (confirmed by T0-025 and T0-051)
Stage: 0
Date: 2026-12-04
Owner: Repository owner
Supersedes: None
Superseded by: None
RFC/Issue: T0-025, T0-051

## Context
SECURITY_COMPLIANCE.md section 10 requires a reviewed threat model and a penetration test before launch but names no standard, no scanners and no header policy. Evidence: documentation read on 2026-12-04, not executed. The threat model (docs/security/THREAT_MODEL.md) is a first draft with no second reviewer yet.

## Decision
1. **Standard:** OWASP ASVS 5.0.0. Level 2 for the whole application; level 3 for the ledger, payments, authentication, session management and the identity vault. T0-051 builds the checklist; a gap needs a task before Stage A.
2. **SAST:** Semgrep Community Edition with `--metrics=off` and only rules stored in the repository; Stage 0 uses our own rules (the Semgrep Rules License v1.0 is read before any registry rule is vendored). The strict ESLint zone (ADR-0035) is part of SAST.
3. **DAST:** OWASP ZAP's API scan from the OpenAPI document, on staging only, nightly and before a stage gate; never on production.
4. **Secrets:** gitleaks in the commit hook, on pull requests, nightly over full history and at release; GitHub push protection as a second layer.
5. **Headers and CSP:** the table in docs/security/SECURITY_TESTING.md section 5, with a content security policy deployed in report-only mode first and enforced by T0-025.
6. **Rate limits:** application-level, Redis-backed, by endpoint class; Caddy supplies size, time and connection limits. A WAF is added only on the triggers below.
7. **Findings:** the severity and time-to-fix table in SECURITY_TESTING.md section 8; Critical and High block a release.
8. **Penetration test:** an external test on staging with synthetic data before Stage A launch; mobile before Stage B launch.

## Consequences
- Security checks have an owner task and a place in the gate catalogue, so none is silently optional.
- Level 3 for the money and identity areas costs review time; it is limited to those areas on purpose.
- Rate-limit numbers other than the catalogued OTP limits are starting values and will change after load tests.

## Revisit trigger
Abuse the application limits cannot absorb, a bot campaign, or an attack on the edge: evaluate a WAF module or the Nginx switch named in ADR-0019. A Semgrep licence change or a better-fit Ethiopian-hosted scanner: review point 2. ASVS 5.x revises its level definitions: re-map the checklist.
