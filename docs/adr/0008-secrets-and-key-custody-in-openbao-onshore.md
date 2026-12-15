# ADR-0008: Secrets and key custody in OpenBao, onshore

Status: Accepted
Stage: 0
Date: 2026-11-26
Owner: Repository owner
Supersedes: None
Superseded by: None
RFC/Issue: None

## Context
Keys held offshore would likely not resolve data-transfer questions for encrypted copies. Secrets must never live in the repository.

## Decision
OpenBao on a separate machine; transit engine for envelope encryption (per-customer data keys); audit device on; unseal via Shamir shares held by two or three trusted people (automatic unseal later); recovery runbook before launch.

## Consequences
Operational burden (unsealing); mitigated by runbook and drills.

## Revisit trigger
Move to HSM at Stage E or if compliance demands.
