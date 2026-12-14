# ADR-0008: Redis with BullMQ, fed by a transactional outbox; timers backed by the database

Status: Accepted (spike S-006)
Stage: 0
Date: 2026-11-26
Owner: Repository owner
Supersedes: None
Superseded by: None
RFC/Issue: S-006

## Context
Background work must not block requests (reservation expiry, webhook retries, notifications). A crash between commit and enqueue must not lose work.

## Decision
Business changes and job intents commit together in PostgreSQL (outbox). A relay enqueues to BullMQ. Handlers are idempotent (inbox dedupe). Reservation expiry lives in the database and a sweeper reconciles. Redis uses append-only persistence plus a replica at Stage B. Confirm Redis vs Valkey licence terms.

## Consequences
Redis loss delays work but cannot leak stock or lose business facts.

## Revisit trigger
S-006 result; queue lag; fan-out needs.
