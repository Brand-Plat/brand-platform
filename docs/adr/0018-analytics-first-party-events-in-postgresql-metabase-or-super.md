# ADR-0018: Analytics: first-party events in PostgreSQL; Metabase or Superset; Umami for storefront traffic

Status: Accepted
Stage: A
Date: 2026-11-26
Owner: Repository owner
Supersedes: None
Superseded by: None
RFC/Issue: None

## Context
Foreign analytics tools collect IP addresses and behaviour; PostHog self-hosted is hobby-scale only.

## Decision
Typed first-party events with consent, pseudonymous visitor id, no raw personal data or IP; monthly partitions with BRIN; BI on a read-only replica or user with statement_timeout; archive old events to object storage after 12 to 24 months; Umami configured to avoid storing raw IPs.

## Consequences
Limited product-analytics features at launch.

## Revisit trigger
Event volume near 100 million per year: add a columnar store.
