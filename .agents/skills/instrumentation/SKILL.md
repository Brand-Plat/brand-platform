---
name: instrumentation
description: Use when adding or changing a log line, structured event, OpenTelemetry span or attribute, metric or label, trace propagation through the outbox or job queue, the release id in telemetry, or the telemetry exporter or collector; or when deciding how a new route, job, webhook or saga step will show whether it works in production.
---

# Instrumentation

Tests show the code does what we expected. Telemetry shows what it does with real traffic, real providers and real phones on slow networks, including questions nobody thought to ask. Instrument as you build, not after the first incident. Source: Majors, Fong-Jones and Miranda, Observability Engineering, chapters 5 to 8, 11, 14 and 18.

## One wide event per unit of work

Each request, job run, webhook, saga step and sweeper batch emits one structured completion event with everything needed to understand it later. (R-OBS-001)

```ts
logger.info({
  event: 'payment.confirmation.completed', module: 'payments',
  outcome: 'SUCCEEDED', durationMs, attempt, provider: 'chapa',
  orderId, paymentIntentId, campaignMode,
});
```

- Add fields as the code learns them, on one event, rather than scattering ten log lines. Fields are flat: the scrubber removes an object whole.
- Include the outcome even when it is a business result (`STOCK_INSUFFICIENT`), not only on errors.
- The required fields and the scrubber are in OBSERVABILITY.md. Personal data never appears, only pseudonymous ids (`sensitive-data`).

## Cardinality goes in fields, not labels

The book stores wide events in a store you can slice by any field. Our stack splits that across three places. (R-OBS-002)

| Where | High-cardinality values (ids) | Labels |
|---|---|---|
| Log fields (Loki, LogQL filters) | Yes: order, intent, offer, trace and request ids, `customer_ref` | Only `service`, `environment`, `severity` |
| Span attributes (OpenTelemetry) | Yes, using semantic conventions plus our ids | n/a |
| Metrics (Prometheus) | Never | A fixed small set: route group, status class, provider, outcome |

An id in a metric label creates a new time series for every order, and Prometheus falls over.

## Traces cross every boundary

(R-OBS-003)
- Every outbound call (provider, Redis, object store, database) is a span. Wrap it with `span()` from `packages/telemetry` (automatic instrumentation is experimental, ADR-0052), and do the same for domain steps that matter (re-price, reserve, verify).
- **Trace context crosses the outbox and the job queue.** Writing a `core.outbox` row stores the active span's W3C `traceparent` in `trace_parent`. The relay copies it into the job's metadata, and the handler starts its span as a child of it (EVENTS.md, trace context). Then "webhook → saga step → refund job" reads as one trace.
- A batch job that handles many items links each item's span to the batch span.

## Done means observed

- A change is done when its events, spans and metrics exist and someone has checked them in a non-production environment: "is it working, and for whom?" Record that check in the task's evidence. (R-OBS-004)
- Every event, span, error and metric carries the release id (`YYYY.MM.DD.N+sha`), and each deploy is a marker, so "errors rose after release N" is one query. (R-OBS-005)

## Telemetry never hurts the request

Telemetry is sent asynchronously through bounded buffers that drop on overflow, and always through the collector (Grafana Alloy or the OpenTelemetry Collector), never straight from code to a vendor. If observability is down, services keep working (RELIABILITY_AND_DR.md). (R-OBS-006)

## By stage

Your stage is the task's `stage`, never later than `CURRENT_STAGE` in docs/STAGES.md. Apply every row up to it. A later row only tells you what to keep compatible; build nothing from it.

| Stage | What applies |
|---|---|
| [0] | Structured JSON logs with the required fields and the tested scrubber. OpenTelemetry spans from day one, exported to a collector. Trace context in the event envelope. Completion events for the Stage 0 routes, webhooks, jobs, sagas and sweepers. The release id on everything. Telemetry kept off the request path. |
| [A] | The full stack goes live: Prometheus, Grafana, Loki, GlitchTip and the outside probe. Metrics from the OBSERVABILITY.md table for each area as it ships. Deploy markers. Business and cost metrics (SMS spend, payment fees). Add Tempo only when cross-module latency questions appear. |
| [B] | Mobile apps report crashes and key spans with the app version and platform, never personal data. The second provider gets the same span and outcome attributes as the first, so they can be compared. |
| [C] | Change data capture and the columnar store have their own pipeline metrics. High-volume events may need sampling (`slo-alerting`). |
| [D] | Extracted services propagate trace context over every call. Cross-service traces need Tempo or an equivalent. |

## Project binding

- Stack, required log fields, label rules, metric names and the scrubber: [OBSERVABILITY.md](../../../docs/architecture/OBSERVABILITY.md) and ADR-0017. Event envelope with `traceId`: [EVENTS.md](../../../docs/architecture/EVENTS.md).
- Release id: [ENVIRONMENTS.md](../../../docs/architecture/ENVIRONMENTS.md) and ENGINEERING_WORKFLOW.md §5. Degradation when observability is down: [RELIABILITY_AND_DR.md](../../../docs/architecture/RELIABILITY_AND_DR.md).
- What must never appear in telemetry: `sensitive-data`. Alerts and SLOs built on this telemetry: `slo-alerting`.
