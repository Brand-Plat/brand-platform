# Event catalogue

## Envelope [0]
```json
{
  "eventId": "uuidv7",
  "type": "order.approved",
  "schemaVersion": 1,
  "occurredAt": "2026-11-26T10:00:00Z",
  "marketId": "ET-AA",
  "entity": { "type": "order", "id": "uuidv7", "version": 7 },
  "actor": { "type": "customer|staff|system|provider", "id": "uuidv7|null" },
  "traceId": "...",
  "data": { }
}
```
Rules: names are `domain.past_tense`, lowercase with dots; payloads are additive-only; never contain personal data (use pseudonymous ids); consumers are idempotent (inbox keyed by `eventId` and consumer name); per-entity ordering uses `entity.version`; a consumer that sees a gap waits then reconciles from the source tables. Events are written to `core.outbox` in the same transaction as the state change and relayed to the job queue by the worker.

### Trace context [0]
A trace can be followed from the request, through the outbox, into every job and consumer it starts:
1. **Write:** the code that writes a `core.outbox` row in the business transaction stores the active span's W3C `traceparent` in `trace_parent` (DATA_SCHEMA.md). It is null only when no span was active, such as a backfill script; a sweeper or scheduled job starts its own span first, so its rows carry one.
2. **Envelope:** `traceId` is the 32-hex trace id taken from `trace_parent`.
3. **Relay:** the relay copies `trace_parent` into the job it enqueues (ADR-0038), in the queue library's job metadata, never inside `data`.
4. **Consume:** the job handler or consumer starts its span as a child of that `traceparent`, so the request, the outbox write and the job share one trace. A handler that processes many rows at once starts its own span and links each row's `traceparent` to it.

The `traceparent` holds only random trace and span ids, so it is not personal data.

Payload schemas for every event below are in [EVENT_SCHEMAS.md](EVENT_SCHEMAS.md).

## Catalogue (producer → main consumers)
| Event | Producer | Consumers | Stage |
|---|---|---|---|
| user.registered | identity | notifications, analytics | 0 |
| login.flagged | identity | risk, support | A |
| device.bound | identity | audit | 0 |
| approval.requested / approval.decided / approval.executed | permissions | notifications, audit | 0 |
| catalogue.changed (payload: variantId, productId) | catalogue | search, content cache | 0 |
| price.changed (payload: variantId) | pricing | search, cart revalidation, margin guard | 0 |
| media.ready / media.rejected | media | catalogue activation gate, creators, search | A |
| stock.changed (payload: offerId) | inventory | search availability, low-stock alerts | 0 |
| stock.count_requested | inventory | warehouse (count task) | A |
| reservation.created / reservation.expired / reservation.converted | inventory | orders, analytics | 0 |
| checkout.started | checkout | risk, analytics | 0 |
| order.placed | orders | payments, analytics | 0 |
| order.approved | orders | inventory (allocate), delivery, invoicing (draft), notifications, ledger | 0 |
| order.cancelled / order.expired | orders | inventory, payments (refund if paid), notifications | 0 |
| line.picked / line.packed / line.shipped / line.delivered | orders | ledger, invoicing, notifications, attribution | 0 |
| payment.intent_created | payments | analytics | 0 |
| payment.requires_action | payments | storefront polling | 0 |
| payment.succeeded | payments | orders, ledger | 0 |
| payment.failed / payment.expired / payment.unknown / payment.late_success | payments | orders, reconciliation, support | 0 |
| refund.requested / refund.approved / refund.submitted / refund.succeeded / refund.failed / refund.manual_required | payments | orders, ledger, invoicing (credit note), notifications | 0 |
| journal.posted | ledger | exports, reconciliation | 0 |
| invoice.issued / invoice.registered / invoice.rejected / creditnote.registered | invoicing | orders view, notifications, audit | 0 |
| delivery.status_changed / delivery.failed / delivery.code_confirmed | delivery | orders, notifications | 0 |
| return.requested / return.received / return.inspected | returns | inventory, payments, analytics | A |
| receipt.created | receiving-qc | warehouse (putaway task) | A |
| purchase.received / batch.accepted / batch.rejected / nonconformance.opened | purchasing, receiving-qc | inventory, catalogue gate, ledger | A |
| landed_cost.finalised | purchasing | ledger, pricing margin guard | A |
| look.published / look.unpublished | creators | search, content cache, analytics | A |
| touch.recorded / order.attributed | attribution | analytics | A |
| commission.accrued / commission.reversed / statement.issued / payout.paid | attribution | ledger, notifications | B |
| storedvalue.issued / storedvalue.redeemed / storedvalue.expired | stored-value | ledger, notifications | B |
| content.published | content | storefront cache | A |
| case.opened / case.resolved | support | analytics | A |
| risk.decision | risk | orders, payments | A |
| config.changed | config | all (cache invalidation) | 0 |
| privacy.request_completed | identity | audit, reviews, fit, social, saved-items, recommendations | A |
| consent.changed | identity | recommendations, analytics, audit | C |
| notification.sent / notification.failed | notifications | analytics, support | A |
| promotion.applied | promotions | analytics, attribution | A |
| index.updated | search | analytics | A |
| scan.recorded | warehouse | inventory, orders | A |
| review.published / review.rejected | reviews | catalogue read model (rating summary), search, notifications | C |
| fit.summary_changed | fit | catalogue read model, creators (look ranking) | C |
| transfer.dispatched / transfer.received | warehouse | inventory | E |
| loyalty.accrued / loyalty.expired | stored-value | ledger, notifications | E |
| site.switched | config | all (cache invalidation), audit | E |

## Delivery semantics
At-least-once. Retries with exponential backoff and jitter; dead-letter queue with an operator view; a dead-lettered event raises an alert. Reconciliation jobs repair drift: stock levels from movements, search documents from catalogue and stock, ledger from journal lines.

## Webhooks in
Provider webhooks are written to `payments.provider_events` (minimal whitelisted fields; no raw personal data) and processed asynchronously. They never directly mutate orders.
