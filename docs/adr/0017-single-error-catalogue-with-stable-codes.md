# ADR-0017: Single error catalogue with stable codes

Status: Accepted; the problem field is spelled `traceId` per ADR-0034
Stage: 0
Date: 2026-11-26
Owner: Repository owner
Supersedes: None
Superseded by: None
RFC/Issue: None

## Context
Clients branch on codes; old app versions persist.

## Decision
One YAML catalogue generates backend constants and TypeScript enums. Codes are never reused or re-meaninged. Responses are problem+json with code, trace_id and field errors for 422. Unhandled errors mask details and log the full trace.

## Consequences
Catalogue growth needs ownership.

## Revisit trigger
—
