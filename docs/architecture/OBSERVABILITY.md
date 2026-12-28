# Observability

## Stack [A]
OpenTelemetry instrumentation in `packages/telemetry`; Prometheus (metrics); Grafana (dashboards and alerts); Loki (logs); Grafana Alloy or the OpenTelemetry Collector ships logs (Promtail is end of life); GlitchTip (errors); Tempo only if cross-module latency questions appear; an outside uptime probe on public URLs only.

## Logging rules
Structured JSON. Required fields: `ts`, `level`, `service`, `env`, `traceId`, `requestId`, `module`, `event`, `releaseId` (R-OBS-005), plus ids as strings (order id, intent id). `requestId` is the id of the HTTP request being served, a provider webhook's included, and null everywhere else: a job, sweeper or event handler never copies it and never puts its own id in it. Work outside a request runs in a span, so its `traceId` is set; a job started from an outbox row has the trace id of the request that wrote the row. Its lines carry `jobId` and `attempt`, and `eventId` when an event started it. To follow a request into its jobs, search by `traceId`. **Loki labels: `service`, `environment`, `severity` only**; never order, user, trace or request ids as labels. A scrubber removes personal and restricted values (phone, name, address, pin, IP, tokens, codes) and is covered by tests. It runs in `packages/telemetry` on every log line and span and keeps only ids, numbers, times, event and span names, and the words of a vocabulary the composition root registers (states, error codes, provider, table and queue names, route templates): any other word, free text, nested objects and error messages are removed, and an error keeps its type, code and location. Retention 30 to 90 days; security logs 12 months.

## Metrics (names are stable; labels low-cardinality)
| Area | Metrics |
|---|---|
| HTTP | request rate, latency histograms, errors by route group and status class |
| Checkout | started, completed, `CART_PRICE_CHANGED`, `STOCK_INSUFFICIENT`, abandonment by step |
| Payments | intents by status, attempt outcomes by provider and method, verify latency, webhook lag, UNKNOWN count and age, late successes, amount mismatches, refund states and age, refund reserve balance |
| Inventory | reservations active and expired, stock below zero (must be 0), low-stock count, movement rate |
| Orders | orders by status, time in status, SLA breaches, exceptions queue depth |
| Queue | Job queue depth, lag, failures, dead letters, outbox unpublished age |
| Fiscal | queue depth, oldest item age, rejections, registration latency |
| Delivery | status counts, failed attempts, code-confirmation rate |
| Database | connections, replication lag, WAL archive freshness, last successful backup age, slow queries, table and disk growth |
| Redis | memory, evictions, persistence status |
| Identity | OTP sends by outcome, rate-limit hits, new-device sessions, SMS spend |
| Business | orders, revenue, return rate by reason, creator-attributed share |
| Platform | certificate days to expiry, deploy count, error budget burn |

## Alerts (page the owner) [A]
Payment success rate drop; UNKNOWN older than 30 minutes; webhook lag above 60 s; stock below zero; outbox unpublished age above 5 minutes; queue lag above 10 minutes; dead letters above 0; replication lag above 30 s; WAL archive or backup older than 24 hours; disk above 85%; certificate under 14 days; error rate above 2% for 5 minutes; fiscal queue oldest above 1 hour; refund reserve below threshold; unusual OTP volume; invariant job failures (ledger imbalance, stored-value mismatch).
Alerts reach the owner by phone and a second person after 15 minutes of no acknowledgement.

## Dashboards
Executive (orders, revenue, funnel); payments; inventory and warehouse; delivery; fiscal; platform health; security (login, OTP, risk decisions); cost (SMS, bandwidth, payment fees).

## Errors
GlitchTip receives scrubbed errors with `traceId`; 5xx responses carry the same id; new error groups raise an alert only if they affect checkout, payments, fiscal or identity.

## Tracing
OpenTelemetry spans are emitted from day one and exported to a collector as OTLP JSON by our own exporter, because OpenTelemetry's exporters and automatic instrumentation are experimental (ADR-0052), so code wraps each outbound call in a span; a trace store (Tempo) is added only when needed. Trace context crosses the outbox and the job queue through `core.outbox.trace_parent` (EVENTS.md, trace context), so an asynchronous step joins the trace of the request that caused it.
