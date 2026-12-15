# How to run traceability and documentation checks

- **Status:** Current
- **Stage:** `[0]`
- **Owner:** Repository owner
- **Effective date:** 2026-12-04
- **Last reviewed:** 2026-12-04
- **Next review:** 2027-03-04
- **Parent tasks:** `T0-002`, `T0-003`, `T0-004`, `T0-012`

This guide explains how to run the repository's documentation, contract, event, role, gate, and traceability checks locally, and distinguishes implemented validators from Stage 0 target commands.

## Contents

- [Prerequisites](#prerequisites)
- [Steps](#steps)
- [Verification](#verification)
- [Rollback and fix guidance](#rollback-and-fix-guidance)
- [Canonical sources](#canonical-sources)

## Prerequisites

- Python 3.10+ with pinned dependencies installed from `tools/requirements.txt` (`PyYAML==6.0.2`).
- pnpm 12 installed; it downloads the Node.js version that the root `package.json` pins in `devEngines` (ADR-0045).
- **Windows local reproduction:** create `.tmp-docs-venv` (`python -m venv .tmp-docs-venv && .tmp-docs-venv/Scripts/python.exe -m pip install -r tools/requirements.txt`) and run `.tmp-docs-venv/Scripts/python.exe -I ...`, because `python3 -I` on Windows excludes user-site packages.
- **Linux / macOS / CI reproduction:** create `.tmp-docs-venv` (`python3 -m venv .tmp-docs-venv && .tmp-docs-venv/bin/python -m pip install -r tools/requirements.txt`) and run `.tmp-docs-venv/bin/python -I ...` (or `python3 -I ...` when `tools/requirements.txt` is installed in that Python environment).
- **CI-only network exceptions:** all documentation gate validators run offline against repository files; only CI setup and dependency/audit steps (`pip install -r tools/requirements.txt`, `pnpm install --frozen-lockfile`, `pnpm audit --prod --json`, and GitHub Action setup) use network access in `.github/workflows/ci.yml`.

## Steps

1. **Run the unified documentation and governance check:**
   - `python3 -I tools/check_docs.py` runs source-of-truth authority checks, link and anchor checks, error-catalogue checks, requirement ID checks, ADR index checks, and count checks.
2. **Run specialized cross-cutting checks:**
   - `python3 -I tools/check_contracts.py` — validates [`docs/api/API_SURFACE.md`](../api/API_SURFACE.md) against `docs/api/contracts/*.md` and `error-catalogue.yaml`.
   - `python3 -I tools/check_events.py` — validates [`docs/architecture/EVENTS.md`](../architecture/EVENTS.md) against [`docs/architecture/EVENT_SCHEMAS.md`](../architecture/EVENT_SCHEMAS.md) and module specs.
   - `python3 -I tools/check_roles.py` — validates [`docs/architecture/ROLE_PERMISSION_MATRIX.md`](../architecture/ROLE_PERMISSION_MATRIX.md) against [`docs/architecture/sql/seed_roles_permissions.sql`](../architecture/sql/seed_roles_permissions.sql).
   - `python3 -I tools/check_gates.py` — validates [`docs/testing/quality-gates.yaml`](../testing/quality-gates.yaml) and [`docs/testing/QUALITY_GATES.md`](../testing/QUALITY_GATES.md).
   - `node tools/check-hygiene.mjs` and `node tools/lint-names.mjs` — validates `TODO` task IDs, dependency register hygiene, and file/folder naming.
3. **Regenerate and inspect the requirement-to-task traceability seed:**
   - `python3 -I tools/trace_seed.py` parses `docs/modules/*/SPEC.md` and `docs/product/tasks.yaml` and writes [`docs/product/TRACEABILITY.md`](../product/TRACEABILITY.md).
   - Review `git diff docs/product/TRACEABILITY.md` before committing generated changes.
4. **Target traceability and stage-lint commands (Stage 0 targets `T0-003`, `T0-004`):**
   - `pnpm check:trace` — **Stage 0 target (`T0-003`)**: full bidirectional trace graph (`requirement ↔ screen ↔ API ↔ tables ↔ events ↔ tests ↔ tasks`) with orphan reporting.
   - `pnpm check:stages` — **Stage 0 target (`T0-004`)**: rejects untagged requirements, tasks, tables, or feature flags.

## Verification

Run the implemented documentation and traceability suite from the repository root (on Windows, replace `python3 -I` with `.tmp-docs-venv/Scripts/python.exe -I`; on Linux/CI with `.tmp-docs-venv`, use `.tmp-docs-venv/bin/python -I`):

```bash
python3 -I tools/check_docs.py
python3 -I tools/check_contracts.py
python3 -I tools/check_events.py
python3 -I tools/check_roles.py
python3 -I tools/check_gates.py
python3 -I tools/check_naming.py
python3 -I tools/trace_seed.py
git diff --exit-code docs/product/TRACEABILITY.md docs/testing/QUALITY_GATES.md
```

Expected result: every command exits `0` with `doc checks OK` and matching counts.

## Rollback and fix guidance

- **`TRACEABILITY.md` shows an unmapped Stage 0 requirement:** Add the requirement ID to the task's `requirements` in [`docs/product/tasks.yaml`](../product/tasks.yaml) or fix the stage tag in the owning module's `SPEC.md`.
- **A generated file is stale:** Regenerate it with the command its row in [`docs/process/authority.md`](../process/authority.md) names (never hand-edit generated files).
- **Unintended diff in `docs/product/TRACEABILITY.md`:** Run `git checkout -- docs/product/TRACEABILITY.md` if you only wanted to test `trace_seed.py` without modifying the file, or run `trace_seed.py` against a temporary copy.

## Canonical sources

- [`tools/README.md`](../../tools/README.md)
- [`docs/product/TRACEABILITY.md`](../product/TRACEABILITY.md)
- [`docs/testing/QUALITY_GATES.md`](../testing/QUALITY_GATES.md)
- [`docs/process/authority.md`](../process/authority.md)
