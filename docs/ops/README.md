# Operations documentation

This index is **navigation-only** and does not define operational procedures, runbooks, or incident policy. Authority and classification rules live in [`docs/process/authority.md`](../process/authority.md). Canonical procedures are kept separate from future incident and drill records.

## Active operations artifacts

| Artifact | Classification | Purpose |
|---|---|---|
| [WAREHOUSE_SOPS.md](WAREHOUSE_SOPS.md) | Current — canonical | Warehouse standard operating procedures (first draft; trial-run with real goods before launch) |
| [COST_AND_CAPACITY.md](COST_AND_CAPACITY.md) | Current — canonical | Cost and capacity planning assumptions (quantities computed; vendor prices blank pending quotes `X-003`, `X-004`, `X-005`, `X-008`) |
| [service-ownership.md](service-ownership.md) | Current — canonical | Service ownership, primary/backup on-call coverage, and escalation paths for every named operational service |
| [runbooks/README.md](runbooks/README.md) | Current — canonical | Sub-index covering all 10 operational and incident runbooks under `docs/ops/runbooks/` and the separated drill-report archive |
| [incidents/README.md](incidents/README.md) | Current — canonical | Incident severity policy (`SEV-1`–`SEV-4`), incident communications, and postmortem archive index (separate from canonical procedures) |
| [incidents/postmortem-template.md](incidents/postmortem-template.md) | Current — canonical | Canonical incident postmortem template (`INC-YYYY-NNN`, UTC timeline, PII-free) |
| [playbooks/README.md](playbooks/README.md) | Current — canonical | Sub-index covering operational and support playbooks under `docs/ops/playbooks/` |
| [playbooks/customer-and-order-support.md](playbooks/customer-and-order-support.md) | Current — canonical | Support playbook for prepaid order exceptions, `UNKNOWN` payments, delivery failures, refunds, audited view-as, and PII reveal |

## Planned operations artifacts

No planned operations artifacts are currently outstanding; all declared operations artifacts (including service ownership, incident and playbook indexes, the international-link-outage hotfix runbook and the drill-report archive) are active and linked above or in [runbooks/README.md](runbooks/README.md).
