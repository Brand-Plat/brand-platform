# ADR-0026: Fayda national ID: not for customers; seam for creators and staff in Stage B

Status: Accepted
Stage: B
Date: 2026-11-26
Owner: Repository owner
Supersedes: None
Superseded by: None
RFC/Issue: None

## Context
Fayda is central to banking and wallets, but collecting national ID for shoppers adds friction and risk. A developer sandbox exists; production requires onboarding.

## Decision
No Fayda requirement for customers. IdentityVerification seam exists. Stage B may use Fayda for creator payout verification and staff onboarding. Never store the national ID number; store only the opaque identifier returned.

## Consequences
Reliance on payment providers for customer KYC.

## Revisit trigger
Stage B.
