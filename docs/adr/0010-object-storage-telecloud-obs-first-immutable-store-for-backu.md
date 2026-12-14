# ADR-0010: Object storage: Telecloud OBS first; immutable store for backups, audit and fiscal records

Status: Proposed (spike S-002)
Stage: A
Date: 2026-11-26
Owner: Repository owner
Supersedes: None
Superseded by: None
RFC/Issue: S-002

## Context
S3 is a protocol; we use S3-compatible storage hosted in Ethiopia. MinIO community edition is archived and not used for new systems.

## Decision
Telecloud OBS with separate buckets and credentials for public media, private documents and backups. Test AWS-style client compatibility early (checksum behaviour). Backups are encrypted client-side with keys from OpenBao. If OBS lacks object lock (WORM), add an independent immutable store at a different operator in Stage A (SeaweedFS single node with Object Lock, or offline copy). Stage B: SeaweedFS cluster (3 nodes) at the second operator for object-lock data.

## Consequences
Encrypted client-side backups make the storage provider replaceable.

## Revisit trigger
S-002 result; second-site DR start.
