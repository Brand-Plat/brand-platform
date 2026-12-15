# ADR-0003: TypeScript strict, Node.js LTS, pnpm workspaces, Turborepo

Status: Superseded
Stage: 0
Date: 2026-11-26
Owner: Repository owner
Supersedes: None
Superseded by: ADR-0045
RFC/Issue: None

## Context
One language across storefront, mobile, back-office, backend and tooling lets agents and one engineer share types and validation.

## Decision
TypeScript in strict mode on the current Node.js LTS. pnpm workspaces. Turborepo for task caching. Versions pinned in .tool-versions.

## Consequences
npm supply chain exposure; mitigated by lockfile, frozen installs, scans and a mirror (ADR-0041).

## Revisit trigger
Node LTS changes yearly; upgrade on schedule.
