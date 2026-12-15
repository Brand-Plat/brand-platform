# Product documentation

This index is **navigation-only** and does not define requirements, business rules, configuration keys, or task meaning. Authority and classification rules live in [`docs/process/authority.md`](../process/authority.md).

## Canonical product and backlog artifacts

| Artifact | Classification | Purpose |
|---|---|---|
| [COMPANY.md](COMPANY.md) | Current — canonical (approved by the founder on 2026-12-15) | Mission, customer, north star, business and operating model, non-goals |
| [BUSINESS_RULES.md](BUSINESS_RULES.md) | Current — canonical | Cross-module business rules (`BR-*`) |
| [CONFIG_CATALOGUE.md](CONFIG_CATALOGUE.md) | Current — canonical | Configuration keys and feature flags |
| [GLOSSARY.md](GLOSSARY.md) | Current — canonical | Canonical product terminology and status policy |
| [POLICY_PAGES.md](POLICY_PAGES.md) | Current — canonical | Customer-facing policy page specifications and legal copy requirements |
| [ROADMAP.md](ROADMAP.md) | Current — canonical | Stage-by-stage product scope and delivery gates |
| [tasks.yaml](tasks.yaml) | Current — canonical | The only backlog, all stages (schema: `tools/tasks/load.py`) |
| [TASKS.md](TASKS.md) | Generated | Task index (`python3 -I tools/tasks/render.py`) |

## Derived and generated projections

| Artifact | Classification | Purpose |
|---|---|---|
| [TRACEABILITY.md](TRACEABILITY.md) | Generated | Generated requirement-to-task seed (`python3 -I tools/trace_seed.py`) |
