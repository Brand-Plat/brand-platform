# ADR-0028: market_id and currency kept as constants

Status: Accepted
Stage: 0
Date: 2026-11-26
Owner: Repository owner
Supersedes: None
Superseded by: None
RFC/Issue: None

## Context
Costs almost nothing now and avoids a migration later.

## Decision
market_id text default 'ET-AA' and currency char(3) default 'ETB' on relevant tables; no multi-market features.

## Consequences
Slight schema noise.

## Revisit trigger
Expansion decision.
