# ADR-0001: Modular monolith with enforced module boundaries

Status: Accepted (NestJS wording superseded by ADR-0054)
Stage: 0
Date: 2026-11-26
Owner: Repository owner
Supersedes: None
Superseded by: ADR-0054 (in part)
RFC/Issue: None

## Context
One person plus agents operate this. Microservices would multiply stateful systems and failure modes before any load justifies them.

## Decision
One deployable NestJS application with two entrypoints (HTTP, worker). Modules under apps/server/src/modules/<name>/{domain,infra,http}. Separate PostgreSQL schema per module. Cross-module access only via a module facade (index.ts) or events. Boundaries enforced by architecture tests in CI.

## Consequences
Extraction later (search indexer, media, notifications, ledger) becomes a deployment change, not a rewrite. Requires discipline: boundary violations fail CI.

## Revisit trigger
Extract a module only when measured load or team size demands it (STAGES.md, stage D).
