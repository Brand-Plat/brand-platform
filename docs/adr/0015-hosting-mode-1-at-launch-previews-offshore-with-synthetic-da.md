# ADR-0015: Hosting mode 1 at launch; previews offshore with synthetic data only

Status: Accepted
Stage: A
Date: 2026-11-26
Owner: Repository owner
Supersedes: None
Superseded by: None
RFC/Issue: None

## Context
Personal data must stay in Ethiopia; offshore adds latency, payment and legal questions; Vercel has no Ethiopian region and an Addis edge is unconfirmed.

## Decision
Everything onshore at launch. Vercel or similar only for preview deployments with synthetic data. Public tier designed to be movable. Mode 2 (CDN for static assets) after reachability tests from Ethio Telecom and Safaricom networks; mode 3 only with counsel sign-off.

## Consequences
No offshore convenience for production.

## Revisit trigger
Measured benefit and counsel approval.
