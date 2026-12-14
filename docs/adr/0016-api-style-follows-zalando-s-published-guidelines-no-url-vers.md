# ADR-0016: API style follows Zalando's published guidelines; no URL versioning

Status: Accepted; the spelling of JSON properties and query parameters is superseded by ADR-0034 (camelCase)
Stage: 0
Date: 2026-11-26
Owner: Repository owner
Supersedes: None
Superseded by: None
RFC/Issue: None

## Context
Mobile apps linger in the wild; a compatibility-first style plus a minimum app version fits. Zalando's guidelines are public and proven.

## Decision
Adopt the guidelines (kebab-case paths, snake_case properties and query parameters, JSON objects at top level, plural resource names, cursor pagination, RFC 9457 problem responses, compatible evolution, media-type versioning only for unavoidable breaks, no URL versioning). Deviations are listed in API_GUIDELINES.md. Spectral lint in CI.

## Consequences
Breaking changes are expensive by design.

## Revisit trigger
A breaking change that cannot be avoided: add a media-type version and record an ADR.
