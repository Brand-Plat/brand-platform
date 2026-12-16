---
name: api-operations
description: Use when designing or changing a list route, cursor, sort or filter parameter; a batch or bulk endpoint; a slow or background operation that returns 202; an Idempotency-Key route; a dry run, preview or evaluation; a delete, archive or purge; a versioned rule, term, template or rate; an import or export; the analytics intake; or retry behaviour in a client.
---

# API operations

A resource design says what exists. Operations say how clients work with many resources, slow work, repeated requests and dangerous actions. This is where an API quietly becomes slow, unsafe or impossible to retry. Source: Geewax, API Design Patterns, chapters 10, 11, 18 to 23 and 25 to 29.

Our guidelines win. Pagination is `cursor` and `limit` (not page tokens), filters are typed query parameters (not filter strings), and `Idempotency-Key` is required where the guidelines say.

## Slow work returns 202

If the work may not finish well within the request timeout (CSV imports, payout batches, exports, approvals), return 202 with a resource the client polls: status, then result or problem. Or return a pending `stateCode` from the catalogue (`PAYMENT_PENDING_CONFIRMATION`, `APPROVAL_REQUIRED`). Never hold a request open while background work runs. (R-API-008)

## Collections

- **Pagination.** The cursor is opaque: clients never build or decode it. The sort is deterministic, with ties broken by id (docs/api/contracts/README.md and API_GUIDELINES.md). `limit` uses the shared default of 20 and maximum of 100 from `packages/contracts`. A total count is returned only if the contract says so, because counting is expensive on large tables. (R-API-010)
- **Filtering.** Each filter is a typed query parameter the contract lists (`status`, `kind`), validated by Zod. Never accept an expression, a column name or a sort key the server didn't define (`query-design`, R-SQL). (R-API-010)
- **Batch.** State the maximum size, and whether the batch is atomic or returns one result or problem per item (bulk media upload: 1 to 100 items, per-item results). Return results in request order, and validate each item as if it were sent alone. (R-API-009)

## Repeated requests

- **Idempotency keys.** The server stores the response by key and a fingerprint of the request. The same key and request return the stored response. The same key with a different request gets `IDEMPOTENCY_KEY_REUSED`. Keys expire after a recorded period, and the purge job is in `stability-patterns`. (R-API-011)
- **Retry guidance.** Each error code's catalogue entry says whether retrying helps. 429 and 503 carry `Retry-After`. Our clients retry automatically only safe or keyed requests, with capped backoff and jitter. (R-API-015)

## Dangerous actions

- **Dry run first.** A costly or hard-to-undo action has a way to see its effect without changing anything. (R-API-012) Existing patterns: catalogue imports with `dryRun`, risk rule dry runs, promotion evaluations, template and page previews. Follow the module's existing form.
- **No hard deletes of business records.** Deleting a record means a status (`ARCHIVED`, `CANCELLED`, `INACTIVE`) that reads still resolve, so old orders still show what was bought. Ledger, stock movements, order events, audit rows and fiscal documents are append-only. Personal data is erased by the erasure workflow (crypto-shredding), not by `DELETE`. Deleting business records by criteria ("all drafts older than…") needs an ADR. Technical tables with a stated retention (`core.idempotency_keys` past expiry, processed `core.inbox` rows, published `core.outbox` rows) are purged by age without one (`stability-patterns`). (R-API-013)
- **Revisions.** Rules, terms, templates and rates (withholding rules, VAT rates, notification templates, risk rules) are revisioned. An active revision is never edited; a change adds a new one with its effective time, and each record stores the revision it used. (R-API-014)

## Moving data in and out

- **Imports and exports are jobs.** Files move through signed object-store URLs with a size limit. Imports validate row by row and report problems by row. Exports of personal data need a permission, are logged and expire. Neither one is a backup. (R-API-016)
- **Analytics intake is write-only.** `POST /events` accepts events, returns no resource, deduplicates by event id and is never read back through the API. (R-API-017)

## By stage

Your stage is the task's `stage`, never later than `CURRENT_STAGE` in docs/STAGES.md. Apply every row up to it. A later row only tells you what to keep compatible; build nothing from it.

| Stage | What applies |
|---|---|
| [0] | Pagination and the shared limit, idempotency keys and `IDEMPOTENCY_KEY_REUSED`, 202 pending states for payments, refunds and approvals, bulk `:resolve` lookups, no hard deletes, retry guidance in the catalogue, VAT rates as revisions. |
| [A] | Catalogue imports (202 jobs with `dryRun`), journal exports, risk dry runs, promotion evaluations, template and page previews, warehouse scan batches (offline, deduplicated by client scan id), and the analytics intake (R-API-016, R-API-017). |
| [B] | Payout batches as 202 jobs with decisions; withholding rules revisioned; gift-card bulk issue bounded and governed. Mobile clients retry over poor networks, so every keyed route must be safe to repeat. |
| [C] | Feeds and reviews are large lists: cursor pagination only, with no total counts. Consent changes propagate as jobs. |
| [D] | Look imports as jobs (`POST /look-imports`). Campaign reports as exports. |
| [E] | Archive restores as 202 jobs with approval. Transfers between locations as batches with per-item results. |

## Project binding

- Shared route rules (idempotency, pagination limits, errors, approvals, audit, personal data): [contracts/README.md](../../../docs/api/contracts/README.md). Guidelines: [API_GUIDELINES.md](../../../docs/api/API_GUIDELINES.md).
- Pending states and retryability: [ERROR_CODES.md](../../../docs/api/ERROR_CODES.md) and `error-catalogue.yaml`. The idempotency store: [CONSISTENCY_AND_SAGAS.md](../../../docs/architecture/CONSISTENCY_AND_SAGAS.md) §9.
- Append-only records: [DATA_CONVENTIONS.md](../../../docs/architecture/DATA_CONVENTIONS.md). Erasure: [PRIVACY_AND_RETENTION.md](../../../docs/security/PRIVACY_AND_RETENTION.md).
- Resource shapes: `api-resource-design`. Server-side effects behind a key: `idempotent-effects`. Bounds and governors: `stability-patterns`.
