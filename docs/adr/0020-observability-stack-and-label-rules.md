# ADR-0020: Observability stack and label rules

Status: Accepted
Stage: A
Date: 2026-11-26
Owner: Repository owner
Supersedes: None
Superseded by: None
RFC/Issue: None

## Context
Self-hosted, lightweight, no personal data abroad.

## Decision
OpenTelemetry instrumentation; Prometheus; Grafana; Loki; Grafana Alloy or the OTel Collector ships logs (Promtail is end of life); GlitchTip for errors. Loki labels limited to service, environment, severity. Order, user and trace ids stay in the log body. Tempo only if needed.

## Consequences
Less tracing depth at launch.

## Revisit trigger
Add Tempo when cross-module latency questions appear.
