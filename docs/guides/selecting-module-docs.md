# How to select module documentation

- **Status:** Current
- **Stage:** `[0]`
- **Owner:** Repository owner
- **Effective date:** 2026-12-04
- **Last reviewed:** 2026-12-04
- **Next review:** 2027-03-04
- **Parent tasks:** `T0-002`, `T0-003`, `T0-004`

This guide explains how to locate the minimal, authoritative set of module documents for a task without loading unrelated modules or historical rationale files.

## Contents

- [Prerequisites](#prerequisites)
- [Steps](#steps)
- [Verification](#verification)
- [Rollback and fix guidance](#rollback-and-fix-guidance)
- [Canonical sources](#canonical-sources)

## Prerequisites

- Read [`AGENTS.md`](../../AGENTS.md) and [`docs/STAGES.md`](../STAGES.md) to confirm the current active stage (`CURRENT_STAGE: 0`).
- Know the task ID from [`docs/product/TASKS.md`](../product/TASKS.md) and any requirement IDs it references.

## Steps

1. **Identify the owning module(s):**
   - Look up the canonical 32-module inventory and requirement ID prefixes (`CAT`, `PRC`, `INV`, `CHK`, `PAY`, `ORD`, `LED`, `FIS`, `DEL`, `IDN`, `PRM`, `CFG`, etc.) in [`docs/modules/README.md`](../modules/README.md).
   - Confirm module boundaries and cross-module seams in [`docs/architecture/ARCHITECTURE.md`](../architecture/ARCHITECTURE.md).
2. **Load the module's three core files in order:**
   - `docs/modules/<module>/AGENTS.md` — module boundaries, owned tables, published/consumed events, config keys, errors used, and implementation guardrails.
   - `docs/modules/<module>/SPEC.md` — canonical requirements (`ID | Stage | Requirement | Acceptance`), Ethiopia notes, and out-of-scope boundaries for later stages.
   - `docs/modules/<module>/TESTS.md` — per-requirement tests and domain/database invariants.
3. **Load conditional cross-cutting documents only when the task touches them:**
   - **Money or VAT:** [`docs/architecture/DATA_CONVENTIONS.md`](../architecture/DATA_CONVENTIONS.md) and [`docs/ethiopia/README.md`](../ethiopia/README.md).
   - **API routes or errors:** [`docs/api/API_GUIDELINES.md`](../api/API_GUIDELINES.md), the owning contract file in [`docs/api/contracts/README.md`](../api/contracts/README.md), and [`docs/api/error-catalogue.yaml`](../api/error-catalogue.yaml).
   - **Events or state transitions:** [`docs/architecture/EVENTS.md`](../architecture/EVENTS.md) and [`docs/architecture/STATE_MACHINES.md`](../architecture/STATE_MACHINES.md).
   - **Permissions or personal data:** [`docs/architecture/ROLE_PERMISSION_MATRIX.md`](../architecture/ROLE_PERMISSION_MATRIX.md) and [`docs/security/SECURITY_COMPLIANCE.md`](../security/SECURITY_COMPLIANCE.md).
   - **Database tables or migrations:** [`docs/architecture/DATA_SCHEMA.md`](../architecture/DATA_SCHEMA.md) and [`docs/architecture/MIGRATIONS.md`](../architecture/MIGRATIONS.md).
4. **Skip non-normative history during normal implementation:**

## Verification

Confirm that every requirement ID and task ID in your bundle resolves and passes documentation checks (implemented):

```bash
python3 -I tools/check_docs.py
```

On Windows hosts where `python3 -I` excludes user-site `PyYAML`, run `.tmp-docs-venv/Scripts/python.exe -I tools/check_docs.py`.

## Rollback and fix guidance

- **Loaded the wrong module or a later-stage requirement:** Check the `[0]`..`[E]` stage tag in `SPEC.md` and [`docs/STAGES.md`](../STAGES.md); drop any `[B]`–`[E]` implementation details and keep only interface compatibility.
- **Conflict between a module doc and a cross-cutting doc:** Consult [`docs/process/authority.md`](../process/authority.md) to determine the winning authority; if the conflict is unresolved, record a question in [`docs/process/OPEN_QUESTIONS.md`](../process/OPEN_QUESTIONS.md).

## Canonical sources

- [`AGENTS.md`](../../AGENTS.md)
- [`docs/STAGES.md`](../STAGES.md)
- [`docs/modules/README.md`](../modules/README.md)
- [`docs/architecture/ARCHITECTURE.md`](../architecture/ARCHITECTURE.md)
- [`docs/process/authority.md`](../process/authority.md)
