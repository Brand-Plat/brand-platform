# Analytics events — specification

## Purpose
First-party event intake for product analytics (page views, search, cart, checkout), stored onshore in a partitioned table, consumed by Metabase or Superset and Umami, with no personal data and no foreign analytics services.

## Source of knowledge and reference study
Volume 7 (analytics architecture). Umami and Metabase/Superset are self-hosted tools; no open-source commerce project is a reference.

## Ethiopia notes
No foreign analytics (decided). Events carry a rotating anonymous visit id, not a user id; consent tooling for linking events to accounts arrives at Stage C. Retention follows ANALYTICS_RAW_RETENTION_MONTHS.

## Data, events, permissions
Tables: analytics.events (partitioned monthly, BRIN on time); [E] archive_manifests, archive_restores.
Publishes: —. Consumes: all domain events (copied by an analytics consumer), plus client events.
Permissions: analytics.view, archive.restore, archive.view. Configuration: ANALYTICS_RAW_RETENTION_MONTHS, ANALYTICS_EVENT_MAX_BYTES, ARCHIVE_RESTORE_TTL_DAYS. Errors: ANALYTICS_EVENT_REJECTED, RATE_LIMIT_EXCEEDED, RESOURCE_NOT_FOUND.
Business rules: BR-PRV-001 (../../product/BUSINESS_RULES.md).
Contracts: [stage-d-and-e.md](../../api/contracts/stage-d-and-e.md). Routes tagged with module `analytics-events` in those files.

## Requirements
Requirement IDs are `ANL-NNN`. Stage tag shows when to implement. Acceptance criteria are Given/When/Then and become tests first. First drafts: refine at the start of the stage that implements them.

| ID | Stage | Requirement | Acceptance |
|---|---|---|---|
| ANL-001 | [A] | `AnalyticsSink` interface with a PostgreSQL implementation; client and server events share one envelope (name, version, anonymous id, time, properties). | Given a server event, when it is ingested through AnalyticsSink, then it is stored with the same envelope. |
| ANL-002 | [A] | Event names and property schemas are declared (Zod) and unknown events or properties are rejected, so no free-text or personal data slips in. | Given an event payload with a property named 'email', when it is validated, then ANALYTICS_EVENT_REJECTED. |
| ANL-003 | [A] | The intake endpoint is rate limited, size limited (ANALYTICS_EVENT_MAX_BYTES), and never blocks the user flow (fire and forget with a short timeout). | Given the database is slow, when an analytics event is submitted, then the storefront is unaffected. |
| ANL-004 | [A] | The anonymous visit id rotates at least every 24 hours and is not derived from IP, device fingerprints or user ids. | Given two consecutive days for the same browser, when visit ids are generated, then two different ids are produced. |
| ANL-005 | [A] | Funnel events: product_viewed, search_performed, cart_updated, checkout_started, payment_selected, order_placed, with server-side order events as the source of truth for revenue. | Given an order.approved event, when funnel revenue is recorded, then the revenue figure comes from orders, not the client. |
| ANL-006 | [A] | Partitions are created monthly in advance; expired partitions are dropped by a job according to retention. | Given a partition older than retention, when the retention job runs, then it is dropped and logged. |
| ANL-007 | [A] | Dashboards for conversion funnel, search quality, stock-outs, delivery times and return reasons run on views, not raw tables. | Given the dashboard view, when queried, then it returns within its budget. |
| ANL-008 | [C] | Columnar store and change-data-capture pipeline when measured triggers are hit; same envelope. | Given the CDC pipeline running beside PostgreSQL, when counts are compared per day, then the columnar store matches PostgreSQL for the same envelope fields. |
| ANL-009 | [E] | Before an analytics partition is dropped under ANL-006 it is exported to object storage with a manifest (table, period, row count, checksum); a restore is read-only, verifies the checksum and expires after ARCHIVE_RESTORE_TTL_DAYS. Only tables named in DATA_SCHEMA.md as archivable are archived. | Given a partition past retention, when the job runs, then a manifest with checksum exists before the partition is dropped; given a corrupted archive, when restored, then the restore fails and nothing is exposed. |

## State machines
See ../../architecture/STATE_MACHINES.md for this module's machines. Transitions not listed are illegal.

## Out of scope for the current stage
Everything tagged with a later stage. Keep the interfaces compatible; do not build it.
