---
name: diagnosing-bugs
description: Use when something is broken, throwing, failing, wrong or slow and the cause is not yet known; when a test, a CI job, a factory verify stage or a production alert fails unexpectedly; when a bug report or incident comes in; or when tempted to fix a symptom with a guard, a retry or a default.
---

# Diagnosing bugs

The skill in debugging is building a fast signal that goes red on this exact bug. With one, bisecting, testing guesses and probing are mechanical. Without one, reading code produces theories that sound right and fixes that don't hold. Source: adapted from Matt Pocock's skills (MIT), skill diagnosing-bugs, and Lauren Tan's pstack (cursor/plugins, MIT), skills principle-fix-root-causes and principle-attack-the-premise.

## 1. Build a loop that goes red

Before forming a theory, build **one command** that fails on the symptom the reporter described and show it running (R-DEBUG-001). In rough order of preference:

1. A failing test at the seam that reaches the bug: Vitest unit or integration (Testcontainers PostgreSQL), or Playwright for a screen.
2. An HTTP script against the local server.
3. A replay of a captured, redacted payload (a provider webhook, an event from `core.outbox`, a job) through its handler.
4. A property loop (fast-check) for "sometimes wrong"; a bisection script for "worked last week" (`git bisect run`).
5. A differential run: the same input through the old and new commit, outputs compared.

Make it tight: seconds, the same verdict every run, asserting the user's exact symptom rather than "didn't crash". For a flaky bug, raise the reproduction rate (loop it, add concurrency, narrow the timing window) until it is debuggable. If no loop can be built, stop, list what you tried, and ask for the missing artifact or access.

## 2. Shrink it, then guess on paper

Cut inputs, steps and setup one at a time, rerunning after each, until every remaining part is needed (R-DEBUG-002). Then write three to five ranked hypotheses, each with the observation that would refute it: "if the sweeper releases first, delaying it makes the bug vanish". Test them one variable at a time. When two fixes built on the same assumption have failed, test the assumption itself before writing a third.

## 3. Probe cleanly

Prefer a debugger or a test assertion over logs. Debug output you add carries one unique tag for this session (`[DEBUG-7f3a]`) so a single search removes it before commit (R-DEBUG-003). It never prints phone numbers, names, addresses, tokens or payment references, and captured requests and logs are redacted before they go in a pull request or finding (`sensitive-data`). For a slow path, measure first: a trace, a profile or `EXPLAIN ANALYZE`, then bisect.

## 4. Fix where it went wrong

Trace the symptom back to the first place the system went wrong and fix it there (R-DEBUG-004). A guard, retry or default is a fix only when the state it handles is legitimate: a `null` check for an order line that should never be null hides the bug that made it. The loop from step 1 becomes the regression test (R-TEST-024), at the seam where the bug actually happens. If no seam reaches the real pattern (the bug needs two concurrent callers and the only test is single-caller), record that as a finding with a task; `formal-models` covers concurrency.

## By stage

Your stage is the task's `stage`, never later than `CURRENT_STAGE` in docs/STAGES.md. Apply every row up to it. A later row only tells you what to keep compatible; build nothing from it.

| Stage | What applies |
|---|---|
| [0] | Failures come from tests, CI gates and the factory's verify and e2e stages. Every fix has its red loop, minimised repro and regression test (R-DEBUG-001 to R-DEBUG-004). |
| [A] | Production incidents: start from the alert's runbook and the trace by `traceId` (OBSERVABILITY.md); replay from logs and spans, never from production data copied locally. The postmortem records the query that found the cause. |
| [B] | Mobile crashes and field reports: reproduce on the reported app version and device class before fixing. Second-provider bugs replay that provider's recorded sandbox payloads. |
| [C] | Data bugs in search and analytics: diff the derived data against PostgreSQL and replay the events that produced it. |
| [D] | Cross-service bugs: follow one trace across services; the loop runs against the services' contracts. |
| [E] | Bugs that appear only on the offshore tier are reproduced against its configuration, not the main site's. |

## Project binding

- Regression tests: R-TEST-024 in [rule-register.yaml](../../../docs/process/rule-register.yaml); test infrastructure: [TEST_INFRASTRUCTURE.md](../../../docs/testing/TEST_INFRASTRUCTURE.md).
- Tracing and logs: [OBSERVABILITY.md](../../../docs/architecture/OBSERVABILITY.md). Incidents and postmortems: [docs/ops/incidents](../../../docs/ops/incidents/README.md). Privacy: [PRIVACY_AND_RETENTION.md](../../../docs/security/PRIVACY_AND_RETENTION.md).
- Errors and fallbacks: `error-design`. Telemetry to add after the fix: `instrumentation`. Pinning existing behaviour: `characterization-tests`.
