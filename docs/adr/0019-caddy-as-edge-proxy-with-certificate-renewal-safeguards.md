# ADR-0019: Caddy as edge proxy with certificate-renewal safeguards

Status: Accepted (spike S-007)
Stage: A
Date: 2026-11-26
Owner: Repository owner
Supersedes: None
Superseded by: None
RFC/Issue: S-007

## Context
Automatic HTTPS and simple routing suit a solo operator; renewal needs outbound connectivity.

## Decision
Caddy routes /api/* to the server and /* to the storefront; sets security headers, size limits and timeouts. Application-level rate limiting (Redis). Alerts at 30, 14 and 7 days before certificate expiry; DNS-01 challenge option and a backup certificate.

## Consequences
Weaker built-in rate limiting and WAF than Nginx; add a WAF module later if needed.

## Revisit trigger
Switch to Nginx if edge rate limiting or WAF needs exceed Caddy.
