# How to add or change a module

- **Status:** Current
- **Stage:** `[0]`
- **Owner:** Repository owner
- **Effective date:** 2026-12-04
- **Last reviewed:** 2026-12-04
- **Next review:** 2027-03-04
- **Parent tasks:** `T0-003`, `T0-004`, `T0-012`

This guide explains how to update an existing module specification or propose a new module while preserving the canonical 32-module inventory, template structure, and layering rules.

## Contents

- [Prerequisites](#prerequisites)
- [Steps](#steps)
- [Verification](#verification)
- [Rollback and fix guidance](#rollback-and-fix-guidance)
- [Canonical sources](#canonical-sources)

## Prerequisites

- An approved task ID in [`docs/product/TASKS.md`](../product/TASKS.md).
- Familiarity with [`docs/modules/MODULE_SPEC_TEMPLATE.md`](../modules/MODULE_SPEC_TEMPLATE.md) and [`docs/architecture/ARCHITECTURE.md`](../architecture/ARCHITECTURE.md).
- Adding a brand-new module or renaming an existing module directory requires an accepted ADR and explicit updates to [`docs/architecture/ARCHITECTURE.md`](../architecture/ARCHITECTURE.md) and [`docs/modules/README.md`](../modules/README.md).

## Steps

1. **Confirm module ownership and boundaries:**
   - Check [`docs/modules/README.md`](../modules/README.md) for the module's canonical directory name, requirement prefix, and any approved PostgreSQL schema exceptions.
   - Verify domain/infra/http layering rules in [`AGENTS.md`](../../AGENTS.md) and [`docs/architecture/ARCHITECTURE.md`](../architecture/ARCHITECTURE.md): modules communicate only through their root `index.ts` facade or domain events.
2. **Update `SPEC.md` following the canonical template:**
   - Preserve the exact `##` section order required by [`docs/modules/MODULE_SPEC_TEMPLATE.md`](../modules/MODULE_SPEC_TEMPLATE.md): `Purpose`, optional `Identifier model`, `Source of knowledge and reference study`, `Ethiopia notes`, `Data, events, permissions`, `Requirements`, `State machines`, and `Out of scope for the current stage`.
   - Assign unique `<PREFIX>-<NNN>` requirement IDs, explicit `[0]`..`[E]` stage tags, and verifiable Given/When/Then acceptance criteria.
3. **Synchronize `AGENTS.md` and `TESTS.md`:**
   - Update `docs/modules/<module>/AGENTS.md` (`- Owns tables:`, `- Publishes events:`, `- Consumes events:`, `- Permissions:`, `- Config keys:`, `- Errors used:`). Every config key and error code cited must exist in [`docs/product/CONFIG_CATALOGUE.md`](../product/CONFIG_CATALOGUE.md) and [`docs/api/error-catalogue.yaml`](../api/error-catalogue.yaml).
   - Update `docs/modules/<module>/TESTS.md` so every requirement ID in `SPEC.md` has planned test coverage and every ID in `TESTS.md` is defined in `SPEC.md`.
4. **Update cross-module indexes and coverage tables:**
   - If adding Stage 0 requirements, list them under the Stage 0 task's `requirements` in [`docs/product/tasks.yaml`](../product/tasks.yaml).
   - If adding a new module (with ADR approval), update [`docs/modules/README.md`](../modules/README.md), [`docs/architecture/ARCHITECTURE.md`](../architecture/ARCHITECTURE.md), [`docs/process/authority.md`](../process/authority.md), and regenerate [`docs/process/authority.md`](../process/authority.md).

## Verification

Run the implemented documentation and traceability checks from the repository root:

```bash
python3 -I tools/check_docs.py
python3 -I tools/trace_seed.py
```

Stage 0 target checks (not yet implemented in `package.json`):

- `pnpm test:arch` (`T0-011`, G-015): validates module layering, facade boundaries and that every module folder is listed in ARCHITECTURE.md.
- `pnpm check:stages` — **Stage 0 target (`T0-004`)**: validates stage tags across specs, tasks, and schemas.

## Rollback and fix guidance

- **`TESTS references undefined <ID>` or `SPEC.md` section-order failure:** Ensure the requirement ID is defined inside `## Requirements` in `SPEC.md` and matches the module's prefix in [`docs/modules/README.md`](../modules/README.md).
- **`config key ... not in CONFIG_CATALOGUE` or `error code ... not in catalogue`:** Add the missing key or error code to its canonical catalogue first (see the corresponding how-to guides) before referencing it in `AGENTS.md`.
- **Unapproved directory or file rename:** Revert any physical move under `docs/modules/`.

## Canonical sources

- [`docs/modules/README.md`](../modules/README.md)
- [`docs/modules/MODULE_SPEC_TEMPLATE.md`](../modules/MODULE_SPEC_TEMPLATE.md)
- [`docs/architecture/ARCHITECTURE.md`](../architecture/ARCHITECTURE.md)
- [`docs/product/TASKS.md`](../product/TASKS.md)
