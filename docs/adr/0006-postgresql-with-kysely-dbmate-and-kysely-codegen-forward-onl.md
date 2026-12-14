# ADR-0006: PostgreSQL with Kysely, dbmate and kysely-codegen; forward-only migrations; Squawk in CI

Status: Accepted
Stage: 0
Date: 2026-11-26
Owner: Repository owner
Supersedes: None
Superseded by: None
RFC/Issue: None

## Context
Strong consistency for orders, stock, payments and ledger. Type-safe SQL without a heavy ORM.

## Decision
PostgreSQL. Kysely query builder. dbmate plain SQL migrations. kysely-codegen regenerates types after each migration. Squawk lints every migration. Every breaking or locking change follows expand/migrate/contract (MIGRATIONS.md). Explicit transactions for checkout and stock. SQLSTATE codes mapped to the error catalogue at the repository boundary. Connection pooler in front of the database.

## Consequences
More SQL discipline required from agents; mitigated by CI gates.

## Revisit trigger
Squawk or dbmate incompatibility found in S-005.
