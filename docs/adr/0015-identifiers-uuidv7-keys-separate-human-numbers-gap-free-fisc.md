# ADR-0015: Identifiers: UUIDv7 keys, separate human numbers, gap-free fiscal numbering

Status: Accepted
Stage: 0
Date: 2026-11-26
Owner: Repository owner
Supersedes: None
Superseded by: None
RFC/Issue: None

## Context
Time-ordered keys keep indexes efficient; fiscal documents require gap-free immutable numbering.

## Decision
UUIDv7 primary keys; order, return and gift-card display numbers are separate; invoice and credit-note numbers from per-type gap-free series inside the issuing transaction.

## Consequences
Gap-free series serialise issuing; acceptable at planned volume.

## Revisit trigger
Volume far beyond design headroom.
