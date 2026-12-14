# Incident postmortem template

- **Status:** Current
- **Stage:** `[0]`
- **Owner:** Operations owner
- **Authority class:** `canonical`
- **Effective date:** 2026-12-04
- **Last reviewed:** 2026-12-04
- **Next review:** 2027-03-04
- **Supersession:** None (initial canonical postmortem template)

Copy this template to a new lowercase kebab-case file under `docs/ops/incidents/` (e.g., `YYYY-MM-DD-incident-slug.md`) and register it in [`docs/ops/incidents/README.md`](README.md). Do not edit this template in place with incident data, and never include personal data (names, phone numbers, addresses, raw IPs, or payment identifiers).

## Contents

- [Incident metadata](#incident-metadata)
- [Summary and customer impact](#summary-and-customer-impact)
- [Timeline (UTC)](#timeline-utc)
- [Root cause and contributing factors](#root-cause-and-contributing-factors)
- [Detection, response, and what went well](#detection-response-and-what-went-well)
- [Action items](#action-items)

## Incident metadata

- **Incident ID:** `INC-YYYY-NNN`
- **Severity:** `SEV-1` | `SEV-2` | `SEV-3` | `SEV-4`
- **Affected service(s):** `<service name from docs/ops/service-ownership.md>`
- **Incident Commander:** `<role / staff identifier>`
- **Authors:** `<roles / staff identifiers>`
- **Start time (UTC):** `YYYY-MM-DDTHH:MM:SSZ`
- **Detection time (UTC):** `YYYY-MM-DDTHH:MM:SSZ`
- **Mitigation / resolution time (UTC):** `YYYY-MM-DDTHH:MM:SSZ`
- **Runbooks used:** `<links to docs/ops/runbooks/*.md>`
- **Related `traceId` / PRs / tasks:** `<ids only, no PII>`

## Summary and customer impact

- Brief plain-English summary of what failed, why, and how it was resolved.
- Quantified impact (affected orders, `UNKNOWN` payment intents, SLA breaches, downtime minutes) using pseudonymous counts only.

## Timeline (UTC)

| Timestamp (UTC) | Event / action | Actor (role) |
|---|---|---|
| `YYYY-MM-DDTHH:MM:SSZ` | Alert fired / issue detected | `<role>` |
| `YYYY-MM-DDTHH:MM:SSZ` | Mitigation applied | `<role>` |
| `YYYY-MM-DDTHH:MM:SSZ` | Service verified healthy | `<role>` |

## Root cause and contributing factors

- **Root cause:** Technical or operational failure mechanism.
- **Contributing factors:** Monitoring gaps, missing invariants, or process friction.

## Detection, response, and what went well

- How was the incident detected (alert, uptime probe, support escalation)?
- What worked well during triage and mitigation?
- What slowed down recovery?

## Action items

| Action | Type (Prevention / Detection / Runbook / Test) | Owner (role) | Target task / PR | Due date |
|---|---|---|---|---|
| `<action>` | `<type>` | `<role>` | `<task or PR>` | `YYYY-MM-DD` |
