# How to add a domain event

- **Status:** Current
- **Stage:** `[0]`
- **Owner:** Repository owner
- **Effective date:** 2026-12-04
- **Last reviewed:** 2026-12-04
- **Next review:** 2027-03-04
- **Parent tasks:** `T0-003`, `T0-012`, `T0-033`

This guide explains how to register a new domain event or extend an existing event payload while preserving outbox/inbox guarantees, camelCase naming, and PII-free payloads.

## Contents

- [Prerequisites](#prerequisites)
- [Steps](#steps)
- [Verification](#verification)
- [Rollback and fix guidance](#rollback-and-fix-guidance)
- [Canonical sources](#canonical-sources)

## Prerequisites

- An approved task ID in [`docs/product/TASKS.md`](../product/TASKS.md) and requirement ID in the producer module's `SPEC.md`.
- Read [`docs/architecture/EVENTS.md`](../architecture/EVENTS.md) and [`docs/architecture/EVENT_SCHEMAS.md`](../architecture/EVENT_SCHEMAS.md).

## Steps

1. **Name and scope the event:**
   - Use `domain.past_tense` in lowercase with dots (for example `order.approved`).
   - Tag the event with its first active stage (`0`..`E`) and ensure the producer module owns the state change.
2. **Design an additive, PII-free `camelCase` payload:**
   - Follow the standard envelope (`eventId`, `type`, `schemaVersion`, `occurredAt`, `marketId`, `entity`, `actor`, `traceId`, `data`) in [`docs/architecture/EVENTS.md`](../architecture/EVENTS.md).
   - Use `camelCase` for all payload fields ([`docs/adr/0030-naming-conventions-camelcase-json-snake-case-database.md`](../adr/0030-naming-conventions-camelcase-json-snake-case-database.md)).
   - Never include personal data (names, phone numbers, addresses, raw IPs, or payment identifiers); use pseudonymous UUIDv7 identifiers instead.
   - Evolve existing schemas additively only; never remove or rename a shipped field.
3. **Register the event in all canonical places:**
   - Add the event row (`Event | Producer | Consumers | Stage`) to [`docs/architecture/EVENTS.md`](../architecture/EVENTS.md).
   - Add the JSON payload schema to [`docs/architecture/EVENT_SCHEMAS.md`](../architecture/EVENT_SCHEMAS.md).
   - Update `Publishes:` / `Consumes:` in the producer and consumer modules' `SPEC.md` and `AGENTS.md`.
4. **Implement transactional outbox and idempotent inbox (Stage 0 target `T0-033`):**
   - Write events to `core.outbox` in the same database transaction as the state change, with the active span's `traceparent` in `trace_parent` (EVENTS.md, trace context); consumers deduplicate in `core.inbox` by `(eventId, consumerName)` and start their span as a child of that `traceparent`.

## Verification

Run the implemented event, naming, and documentation validators:

```bash
python3 -I tools/check_events.py
python3 -I tools/check_naming.py
python3 -I tools/check_docs.py
```

Stage 0 target checks (not yet implemented in `package.json`):

- `pnpm check:trace` — **Stage 0 target (`T0-003`)**: verifies event edges across modules, schemas, and tests.

## Rollback and fix guidance

- **`check_events.py` reports a missing schema or orphan consumer:** Every published event must have a schema in [`docs/architecture/EVENT_SCHEMAS.md`](../architecture/EVENT_SCHEMAS.md) and every consumed event must have a producer in [`docs/architecture/EVENTS.md`](../architecture/EVENTS.md) and the module specs.
- **`check_naming.py` reports snake_case payload fields:** Rename the `data` payload keys to `camelCase`.
- **Accidental PII in an event schema:** Replace the PII field with a pseudonymous UUIDv7 reference before merging; never log or publish PII to the job queue.

## Canonical sources

- [`docs/architecture/EVENTS.md`](../architecture/EVENTS.md)
- [`docs/architecture/EVENT_SCHEMAS.md`](../architecture/EVENT_SCHEMAS.md)
- [`docs/architecture/NAMING_CONVENTIONS.md`](../architecture/NAMING_CONVENTIONS.md)
- [`docs/security/SECURITY_COMPLIANCE.md`](../security/SECURITY_COMPLIANCE.md)
