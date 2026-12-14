# Incidents, severity policy, and postmortem archive

- **Status:** Current
- **Stage:** `[0]`
- **Owner:** Operations owner
- **Authority class:** `canonical`
- **Effective date:** 2026-12-04
- **Last reviewed:** 2026-12-04
- **Next review:** 2027-03-04
- **Supersession:** None (initial canonical incident governance; supersedes planned placeholder in [`docs/ops/README.md`](../README.md))

This index governs incident severity (`SEV-1`–`SEV-4`), incident communications, and the postmortem archive. **Canonical operational procedures and runbooks remain separate from incident records and drill reports:** canonical procedures live in [`docs/ops/runbooks/`](../runbooks/README.md), [`docs/ops/playbooks/`](../playbooks/README.md), and [`service-ownership.md`](../service-ownership.md), while individual incident reports, postmortems, and drill exercise records are archived under `docs/ops/incidents/` without modifying canonical procedures inline.

## Contents

- [Incident severity levels (SEV-1 to SEV-4)](#incident-severity-levels-sev-1-to-sev-4)
- [Incident communications](#incident-communications)
- [Postmortem template and archive separation](#postmortem-template-and-archive-separation)
- [Postmortem archive index](#postmortem-archive-index)

## Incident severity levels (SEV-1 to SEV-4)

| Severity | Definition and impact | Initial acknowledgment | Update cadence | Escalation and command |
|---|---|---|---|---|
| `SEV-1` | Complete outage of checkout, payments, storefront, or core database; confirmed or suspected personal data breach; stock-below-zero or ledger-imbalance invariant failure | Immediate (<= 15 minutes; auto-escalates to backup at 15m) | Every 30 minutes | Incident commander + Service owner + Operations lead; for data breach, activate [`breach-72-hours.md`](../runbooks/breach-72-hours.md) |
| `SEV-2` | Major degradation: single prepaid payment provider outage, fiscal queue stalled > 1h, replication lag > 30s, warehouse app offline during shift, or high error rate (> 2% for 5m) | <= 30 minutes | Every 60 minutes | Service owner + Backup engineer; Support lead notified if customer-visible |
| `SEV-3` | Partial or non-critical degradation with workaround (e.g., search fallback to PostgreSQL, non-critical back-office slowness, single notification channel delay) | <= 4 working hours | Daily until resolved | Service owner handles in normal queue |
| `SEV-4` | Minor defect, cosmetic issue, or single-case anomaly with no systemic customer or financial impact | Next working day (`Africa/Addis_Ababa`) | On closure | Tracked as standard defect or support case |

## Incident communications

1. **Internal channel:** Open one dedicated incident thread per `SEV-1` or `SEV-2` event with severity, `traceId`/pseudonymous IDs, affected service from [`service-ownership.md`](../service-ownership.md), and current Incident Commander.
2. **Customer communications:** Support lead coordinates storefront banner (`content` module) and `notifications` SMS/email updates for `SEV-1`/`SEV-2` customer-facing outages. Never include personal data in broadcast templates or incident logs.
3. **Regulator & legal communications:** Suspected or confirmed personal data exposure starts the 72-hour clock and routes through external counsel per [`breach-72-hours.md`](../runbooks/breach-72-hours.md).
4. **PII hygiene:** Incident channels, status updates, and archived postmortems must never contain customer names, phone numbers, addresses, ID numbers, raw IPs, or payment identifiers.

## Postmortem template and archive separation

- **Template:** Use [`postmortem-template.md`](postmortem-template.md) for every `SEV-1` and `SEV-2` incident (and `SEV-3` incidents with repeat recurrence or financial/stock risk) within 2 working days of resolution.
- **Record separation:** Completed postmortems and drill reports are stored as dated lowercase kebab-case files under `docs/ops/incidents/` (for example `YYYY-MM-DD-<slug>.md`) and listed in the archive index below. Never embed incident logs inside canonical runbooks or playbooks; instead, file the postmortem here and link any resulting runbook or test improvements via PR.

## Postmortem archive index

| Date (UTC) | Incident ID | Severity | Affected service | Summary | Record |
|---|---|---|---|---|---|
| — | — | — | — | No real production postmortems recorded yet (Stage 0 walking skeleton) | — |
