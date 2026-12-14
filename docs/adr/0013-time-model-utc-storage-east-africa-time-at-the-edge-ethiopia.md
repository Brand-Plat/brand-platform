# ADR-0013: Time model: UTC storage, East Africa Time at the edge, Ethiopian calendar for display and fiscal periods

Status: Accepted
Stage: 0
Date: 2026-11-26
Owner: Repository owner
Supersedes: None
Superseded by: None
RFC/Issue: None

## Context
Ethiopia has its own calendar and a traditional clock that causes ambiguity in delivery slots.

## Decision
timestamptz UTC everywhere; Africa/Addis_Ababa for local dates; Ethiopian calendar helpers in packages/domain-et; explicit slot instants; only 24-hour or AM/PM in copy. Fiscal-period definition confirmed with the accountant (expected to differ from Gregorian year).

## Consequences
Fiscal period boundaries must be confirmed before ledger go-live.

## Revisit trigger
Accountant confirmation.
