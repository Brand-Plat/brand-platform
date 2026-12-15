# ADR-0038: Background jobs on a transactional outbox and a PostgreSQL queue

Status: Accepted
Stage: 0
Date: 2026-12-15
Owner: Repository owner
Supersedes: None
Superseded by: None
RFC/Issue: S-006

## Context
Background work must not block requests (reservation expiry, webhook retries, notifications), and a crash between commit and enqueue must not lose work. PostgreSQL is already the system of record. A separate Redis queue would add a stateful system for one operator, would delay or lose jobs when Redis is lost, and Redis 8 and later conflict with the stack's licence rule. The founder chose a PostgreSQL queue by default on 2026-12-15 (decision E4).

## Decision
1. Background jobs run on a queue stored in PostgreSQL, in the same database as the outbox, so a business change, its event intent and its job are durable together. Candidate libraries are pg-boss and Graphile Worker; spike S-006 chooses one after checking its licence and its behaviour under the failure cases below.
2. Business changes and job intents commit together in PostgreSQL (transactional outbox); a relay hands them to the queue. Handlers are idempotent (inbox dedupe). Reservation expiry lives in the database and a sweeper reconciles.
3. Redis is not used for jobs. S-006 may refute this decision only with measured throughput: a result showing that the PostgreSQL queue cannot carry the load of the Stage A exit-gate load test (docs/STAGES.md rule 4). A refutation needs a new ADR.
4. Redis 8 and later are not used. Caching and rate limiting are not decided by this ADR; they keep a Redis-compatible store (TECH_STACK.md, ADR-0016, ADR-0043), whose product and licence are settled in S-006.

## Consequences
- One fewer stateful system for jobs; queue depth and lag are database metrics.
- Job throughput shares the database; S-006 measures it.
- Queue and job names follow ADR-0030.
- Losing the cache store delays nothing that matters: jobs, timers and the outbox are in PostgreSQL.

## Revisit trigger
S-006 measures a shortfall; queue load becomes a material part of database load; a Stage B high-availability design needs the queue outside the primary database.
