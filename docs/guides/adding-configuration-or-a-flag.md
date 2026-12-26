# How to add configuration or a feature flag

- **Status:** Current
- **Stage:** `[0]`
- **Owner:** Repository owner
- **Effective date:** 2026-12-04
- **Last reviewed:** 2026-12-04
- **Next review:** 2027-03-04
- **Parent tasks:** `T0-004`, `T0-015`, `T0-029`, `T0-036`

This guide explains how to introduce a new business-tunable configuration key, environment variable, or feature flag without creating undocumented settings or stage leaks.

## Contents

- [Prerequisites](#prerequisites)
- [Steps](#steps)
- [Verification](#verification)
- [Rollback and fix guidance](#rollback-and-fix-guidance)
- [Canonical sources](#canonical-sources)

## Prerequisites

- An approved task ID in [`docs/product/TASKS.md`](../product/TASKS.md).
- Read [`docs/product/CONFIG_CATALOGUE.md`](../product/CONFIG_CATALOGUE.md) and [`docs/architecture/ENVIRONMENTS.md`](../architecture/ENVIRONMENTS.md).
- Confirm whether the setting is a **runtime business config key** (`core.config_values`), a **deployment/boot environment variable** (`.env.example` / OpenBao), or a **feature flag** (`core.feature_flags`).

## Steps

1. **Register runtime business configuration or feature flags in `CONFIG_CATALOGUE.md`:**
   - Every runtime setting must have a concrete key in [`docs/product/CONFIG_CATALOGUE.md`](../product/CONFIG_CATALOGUE.md) with `Type`, `Default`, `Stage` (`0`..`E`), `Owner`, and `Notes`.
   - Feature flags go in the `## Feature flags` table using dotted lowercase names (for example `catalogue.kids_enabled`) with `Default` (`false` for unreleased capabilities), `Stage`, and `Purpose`.
   - Never invent an unlisted configuration key in code or module docs.
2. **Register deployment environment variables:**
   - Add the variable to the Zod schema in `apps/server/src/config/environment-schema.ts` and, with a safe placeholder and a `# Set in:` comment, to `.env.example`; a test compares the two. Document environment-specific constraints (mock/sandbox vs live guards) in [`docs/architecture/ENVIRONMENTS.md`](../architecture/ENVIRONMENTS.md).
   - Never commit `.env` or `.env.local` or real secrets; production secrets live in OpenBao ([`docs/adr/0008-secrets-and-key-custody-in-openbao-onshore.md`](../adr/0008-secrets-and-key-custody-in-openbao-onshore.md)).
3. **Link the key in the owning module:**
   - Reference the exact key in `docs/modules/<module>/AGENTS.md` (`- Config keys:`) and `SPEC.md` (`Configuration:`).
   - Add or update the validation of stored settings once `T0-036` is implemented.
4. **Emit audit and cache-invalidation events on runtime changes:**
   - Runtime config and flag changes in `core.config_values` / `core.feature_flags` must be audited and emit `config.changed` ([`docs/architecture/EVENTS.md`](../architecture/EVENTS.md)).

## Verification

Run the implemented documentation checks to confirm all module `AGENTS.md` config references exist in `CONFIG_CATALOGUE.md`:

```bash
python3 -I tools/check_docs.py
```

Stage 0 target checks (not yet implemented in `package.json`):

- `pnpm check:stages` — **Stage 0 target (`T0-004`)**: verifies that every configuration key and feature flag carries a valid stage tag and no later-stage flag is enabled in Stage 0.

## Rollback and fix guidance

- **`check_docs.py` reports `config key ... not in CONFIG_CATALOGUE`:** Add the exact key to [`docs/product/CONFIG_CATALOGUE.md`](../product/CONFIG_CATALOGUE.md) or fix the typo in `docs/modules/<module>/AGENTS.md`.
- **Bad runtime config or feature flag value deployed:** Toggle the feature flag back to `false` or revert the `core.config_values` entry via the audited admin path (`config.changed` invalidates caches).
- **Missing `.env.example` variable:** `pnpm test -- config` names it. Add the variable with a non-secret placeholder and its `# Set in:` comment to `.env.example`.

## Canonical sources

- [`docs/product/CONFIG_CATALOGUE.md`](../product/CONFIG_CATALOGUE.md)
- [`docs/architecture/ENVIRONMENTS.md`](../architecture/ENVIRONMENTS.md)
- [`docs/modules/config/SPEC.md`](../modules/config/SPEC.md)
- `.env.example`, kept equal to the schema in `apps/server/src/config/environment-schema.ts`
