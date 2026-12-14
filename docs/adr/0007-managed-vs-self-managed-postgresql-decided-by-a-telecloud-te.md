# ADR-0007: Managed vs self-managed PostgreSQL decided by a Telecloud test

Status: Proposed (spike S-002)
Stage: 0
Date: 2026-11-26
Owner: Repository owner
Supersedes: None
Superseded by: None
RFC/Issue: S-002

## Context
Telecloud lists PostgreSQL database services; version, HA, point-in-time recovery, extensions, price and SLA are unconfirmed. For a solo operator, operational load is the main risk.

## Decision
Prefer managed PostgreSQL if it meets the criteria in TASKS.md S-002 (current version, PITR >= 7 days, automatic HA, read replica, needed extensions, private access, metrics, exportable backups, SLA, birr price). Otherwise self-managed on ECS with primary + streaming replica + WAL archiving + manual failover runbook; Patroni with quorum commit at the Stage B triggers. Either way keep an independent logical backup in a separate account and storage. Applications use a stable database hostname.

## Consequences
Switching between options is a configuration change.

## Revisit trigger
S-002 outcome; order volume > ~300/day; first outage automation would have prevented.
