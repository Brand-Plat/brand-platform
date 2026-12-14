# Module documentation

One folder per module (canonical 32-module inventory in [architecture/ARCHITECTURE.md](../architecture/ARCHITECTURE.md)).

## Authority model
- [architecture/ARCHITECTURE.md](../architecture/ARCHITECTURE.md) is canonical for module names and first effective stages.
- Each module's `AGENTS.md` is canonical for its boundaries, owned tables, events, invariants, and implementation guidance.
- Each module's `SPEC.md` is canonical for requirement IDs, stages, meaning, and acceptance behavior, following [MODULE_SPEC_TEMPLATE.md](MODULE_SPEC_TEMPLATE.md).
- This index, [ROADMAP.md](../product/ROADMAP.md), and stage task summaries are derived navigation or projections; they never create new module ownership.

Each folder contains:
- `AGENTS.md` — `Invariants`, `Layout`, `Before coding` (boundaries, owned tables and events, invariants, what not to touch).
- `SPEC.md` — `Purpose`, optional `Identifier model`, `Source of knowledge and reference study`, `Ethiopia notes`, `Data, events, permissions`, `Requirements` (`ID | Stage | Requirement | Acceptance`), `State machines`, and `Out of scope for the current stage` per [MODULE_SPEC_TEMPLATE.md](MODULE_SPEC_TEMPLATE.md).
- `TESTS.md` — `Per-requirement tests`, `Invariants (property or database level)`, and optional `Stage C to E test plan`.

Requirement ID format: `<MODULE>-<NNN>` (for example `INV-010`). Every requirement carries a stage tag.

Canonical 32 modules: `analytics-events`, `attribution`, `catalogue`, `checkout`, `config`, `content`, `creators`, `delivery`, `fit`, `identity`, `inventory`, `invoicing`, `ledger`, `media`, `notifications`, `orders`, `payments`, `permissions`, `pricing`, `promotions`, `purchasing`, `receiving-qc`, `recommendations`, `returns`, `reviews`, `risk`, `saved-items`, `search`, `social`, `stored-value`, `support`, `warehouse`.

Stage C modules written with the Stage C to E documentation set (ADR-0033): `reviews`, `saved-items`, `social`, `fit`, `recommendations`. Their requirements and the Stage C to E requirements added to existing modules have test plans in each module's `TESTS.md` and tasks in `docs/product/tasks.yaml` (stages C to E).

Requirement ID prefixes: `CAT`, `PRC`, `INV`, `CHK`, `PAY`, `ORD`, `LED`, `FIS`, `DEL`, `RET`, `IDN` (with `PRV` and `SEC` business-rule prefixes associated with `identity`), `PRM` (`permissions`), `CFG`, `MED`, `PUR`, `QC` (`receiving-qc`), `CRT`, `ATT`, `CNT`, `NTF`, `SRC`, `SUP`, `RSK`, `WHS`, `PRO` (`promotions`), `SVL` (`stored-value`), `ANL` (`analytics-events`), `REV`, `SAV`, `SOC`, `FIT`, `RCM`.

Approved module-to-schema exceptions (where PostgreSQL schema name differs from `<module>` with hyphens replaced by underscores): `analytics-events` → `analytics`, `identity` → `identity` and `identity_vault`, `config` → `core` (`feature_flags`, `config_values`), `permissions` → `core` (`audit_log`) and `permissions`.

## Module document index (32 modules, 96 core documents)

Additional module-level documents: [MODULE_SPEC_TEMPLATE.md](MODULE_SPEC_TEMPLATE.md) (canonical template) and [notifications/TEMPLATES.md](notifications/TEMPLATES.md) (notification message templates).

| Module | `AGENTS.md` | `SPEC.md` | `TESTS.md` |
|---|---|---|---|
| `analytics-events` | [AGENTS.md](analytics-events/AGENTS.md) | [SPEC.md](analytics-events/SPEC.md) | [TESTS.md](analytics-events/TESTS.md) |
| `attribution` | [AGENTS.md](attribution/AGENTS.md) | [SPEC.md](attribution/SPEC.md) | [TESTS.md](attribution/TESTS.md) |
| `catalogue` | [AGENTS.md](catalogue/AGENTS.md) | [SPEC.md](catalogue/SPEC.md) | [TESTS.md](catalogue/TESTS.md) |
| `checkout` | [AGENTS.md](checkout/AGENTS.md) | [SPEC.md](checkout/SPEC.md) | [TESTS.md](checkout/TESTS.md) |
| `config` | [AGENTS.md](config/AGENTS.md) | [SPEC.md](config/SPEC.md) | [TESTS.md](config/TESTS.md) |
| `content` | [AGENTS.md](content/AGENTS.md) | [SPEC.md](content/SPEC.md) | [TESTS.md](content/TESTS.md) |
| `creators` | [AGENTS.md](creators/AGENTS.md) | [SPEC.md](creators/SPEC.md) | [TESTS.md](creators/TESTS.md) |
| `delivery` | [AGENTS.md](delivery/AGENTS.md) | [SPEC.md](delivery/SPEC.md) | [TESTS.md](delivery/TESTS.md) |
| `fit` | [AGENTS.md](fit/AGENTS.md) | [SPEC.md](fit/SPEC.md) | [TESTS.md](fit/TESTS.md) |
| `identity` | [AGENTS.md](identity/AGENTS.md) | [SPEC.md](identity/SPEC.md) | [TESTS.md](identity/TESTS.md) |
| `inventory` | [AGENTS.md](inventory/AGENTS.md) | [SPEC.md](inventory/SPEC.md) | [TESTS.md](inventory/TESTS.md) |
| `invoicing` | [AGENTS.md](invoicing/AGENTS.md) | [SPEC.md](invoicing/SPEC.md) | [TESTS.md](invoicing/TESTS.md) |
| `ledger` | [AGENTS.md](ledger/AGENTS.md) | [SPEC.md](ledger/SPEC.md) | [TESTS.md](ledger/TESTS.md) |
| `media` | [AGENTS.md](media/AGENTS.md) | [SPEC.md](media/SPEC.md) | [TESTS.md](media/TESTS.md) |
| `notifications` | [AGENTS.md](notifications/AGENTS.md) | [SPEC.md](notifications/SPEC.md) | [TESTS.md](notifications/TESTS.md) |
| `orders` | [AGENTS.md](orders/AGENTS.md) | [SPEC.md](orders/SPEC.md) | [TESTS.md](orders/TESTS.md) |
| `payments` | [AGENTS.md](payments/AGENTS.md) | [SPEC.md](payments/SPEC.md) | [TESTS.md](payments/TESTS.md) |
| `permissions` | [AGENTS.md](permissions/AGENTS.md) | [SPEC.md](permissions/SPEC.md) | [TESTS.md](permissions/TESTS.md) |
| `pricing` | [AGENTS.md](pricing/AGENTS.md) | [SPEC.md](pricing/SPEC.md) | [TESTS.md](pricing/TESTS.md) |
| `promotions` | [AGENTS.md](promotions/AGENTS.md) | [SPEC.md](promotions/SPEC.md) | [TESTS.md](promotions/TESTS.md) |
| `purchasing` | [AGENTS.md](purchasing/AGENTS.md) | [SPEC.md](purchasing/SPEC.md) | [TESTS.md](purchasing/TESTS.md) |
| `receiving-qc` | [AGENTS.md](receiving-qc/AGENTS.md) | [SPEC.md](receiving-qc/SPEC.md) | [TESTS.md](receiving-qc/TESTS.md) |
| `recommendations` | [AGENTS.md](recommendations/AGENTS.md) | [SPEC.md](recommendations/SPEC.md) | [TESTS.md](recommendations/TESTS.md) |
| `returns` | [AGENTS.md](returns/AGENTS.md) | [SPEC.md](returns/SPEC.md) | [TESTS.md](returns/TESTS.md) |
| `reviews` | [AGENTS.md](reviews/AGENTS.md) | [SPEC.md](reviews/SPEC.md) | [TESTS.md](reviews/TESTS.md) |
| `risk` | [AGENTS.md](risk/AGENTS.md) | [SPEC.md](risk/SPEC.md) | [TESTS.md](risk/TESTS.md) |
| `saved-items` | [AGENTS.md](saved-items/AGENTS.md) | [SPEC.md](saved-items/SPEC.md) | [TESTS.md](saved-items/TESTS.md) |
| `search` | [AGENTS.md](search/AGENTS.md) | [SPEC.md](search/SPEC.md) | [TESTS.md](search/TESTS.md) |
| `social` | [AGENTS.md](social/AGENTS.md) | [SPEC.md](social/SPEC.md) | [TESTS.md](social/TESTS.md) |
| `stored-value` | [AGENTS.md](stored-value/AGENTS.md) | [SPEC.md](stored-value/SPEC.md) | [TESTS.md](stored-value/TESTS.md) |
| `support` | [AGENTS.md](support/AGENTS.md) | [SPEC.md](support/SPEC.md) | [TESTS.md](support/TESTS.md) |
| `warehouse` | [AGENTS.md](warehouse/AGENTS.md) | [SPEC.md](warehouse/SPEC.md) | [TESTS.md](warehouse/TESTS.md) |
