# ADR-0045: Background jobs on a PostgreSQL queue; Redis only on measured need

Status: Accepted
Stage: 0
Date: 2026-12-15
Owner: Repository owner
Supersedes: ADR-0008
Superseded by: None
RFC/Issue: S-006

## Context
ADR-0008 put background jobs on BullMQ and Redis, fed by a PostgreSQL outbox. The readiness audit found that this adds a stateful system for one operator to run, that job intents can be lost or delayed when Redis is lost, and that the licence of Redis 8 and later conflicts with the stack's licence rule. PostgreSQL is already the system of record, and the outbox already lives in it. The founder accepted the audit's recommendation (decision E4) on 2026-12-15.

## Decision
1. Background jobs run on a queue stored in PostgreSQL, in the same database as the outbox, so a business change, its event intent and its job are durable together. Candidate libraries are pg-boss and Graphile Worker; spike S-006 chooses one after checking its licence and its behaviour under the failure cases below.
2. The outbox stays the source of truth (ADR-0008's outbox, inbox dedupe and database-backed timers are kept). Handlers are idempotent.
3. Redis is not used for jobs. S-006 may refute this decision only with a measured result: the PostgreSQL queue cannot carry the Stage A design peak in docs/STAGES.md within its latency targets. A refutation needs a new ADR.
4. Redis 8 and later are not used. Caching and rate limiting are not decided by this ADR; ADR-0019 and ADR-0038 keep a Redis-compatible store for them, and its product and licence are settled in S-006.

## Consequences
- One fewer stateful system for jobs; queue depth and lag are database metrics.
- Job throughput shares the database; S-006 measures it and T0-069 sets its latency budget.
- ADR-0008 is superseded. Its naming rule for queue and job names (ADR-0034) applies to the chosen library.

## Revisit trigger
S-006 measures a shortfall; queue load becomes a material part of database load; a Stage B high-availability design needs the queue outside the primary database.
