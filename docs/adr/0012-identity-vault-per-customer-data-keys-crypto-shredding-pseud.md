# ADR-0012: Identity vault, per-customer data keys, crypto-shredding, pseudonymous ids

Status: Accepted
Stage: 0
Date: 2026-11-26
Owner: Repository owner
Supersedes: None
Superseded by: None
RFC/Issue: None

## Context
Erasure and access rights collide with append-only financial records and tax retention.

## Decision
Identity fields live in a vault schema, encrypted per customer. Orders and ledger use pseudonymous customer ids. Erasure destroys the customer's data key. Retention classes and legal holds are configuration. See PRIVACY_AND_RETENTION.md.

## Consequences
More moving parts in identity code; strong testing needed.

## Revisit trigger
Counsel confirms retention periods and erasure exceptions.
