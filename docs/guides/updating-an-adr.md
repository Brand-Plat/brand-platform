# How to propose or update an ADR

- **Status:** Current
- **Stage:** `[0]`
- **Owner:** Repository owner
- **Effective date:** 2026-12-04
- **Last reviewed:** 2026-12-04
- **Next review:** 2027-03-04
- **Parent tasks:** `T0-003`, `T0-012`

This guide explains how to propose a new Architecture Decision Record (ADR), transition it through review, and supersede an accepted ADR without mutating accepted decision history.

## Contents

- [Prerequisites](#prerequisites)
- [Steps](#steps)
- [Verification](#verification)
- [Rollback and fix guidance](#rollback-and-fix-guidance)
- [Canonical sources](#canonical-sources)

## Prerequisites

- An approved task ID or spike ID (`S-001`..`S-009` in [`docs/product/TASKS.md`](../product/TASKS.md)).
- Read [`docs/adr/README.md`](../adr/README.md) for the six allowed statuses (`Proposed`, `Accepted`, `Rejected`, `Superseded`, `Deprecated`, `Withdrawn`), required header fields, and immutability rules.

## Steps

1. **Create a new numbered ADR file (never renumber existing ADRs):**
   - Pick the next sequential four-digit number after the highest entry in [`docs/adr/README.md`](../adr/README.md) and name the file `docs/adr/NNNN-<kebab-case-slug>.md`.
   - Set `Status: Proposed`, `Stage:`, `Date: YYYY-MM-DD`, `Owner:`, `Supersedes:`, `Superseded by: None`, and `RFC/Issue:`.
   - Include `## Context`, `## Decision`, `## Consequences`, and `## Revisit trigger` (or `## Review trigger`).
2. **Submit for review:**
   - All ADRs require independent `agent-review`. Decisions touching contracts, privacy, compliance, payments, ledger, permissions, authentication, or migrations require explicit repository-owner approval ([`docs/process/ENGINEERING_WORKFLOW.md`](../process/ENGINEERING_WORKFLOW.md)).
3. **Update status on decision:**
   - **Accepted:** Update `Status: Accepted` and `Date:` to the acceptance date. Once `Accepted`, `## Context`, `## Decision`, and `## Consequences` are immutable in place (enforced by `tools/check_adr_immutable.py`).
   - **Superseding an accepted ADR:** Never edit the old ADR's body. Create a new ADR with `Supersedes: ADR-XXXX`, and once accepted, update only the old ADR's header (`Status: Superseded`, `Superseded by: ADR-YYYY`).
4. **Update the ADR index:**
   - Add or update the row in [`docs/adr/README.md`](../adr/README.md) so `Title`, `Status`, `Stage`, `Owner`, `Date`, `Supersedes`, `Superseded by`, and `RFC/Issue` match the file header.

## Verification

Run the ADR governance, document-register, and documentation checks:

```bash
python3 -I tools/check_adr_immutable.py --base origin/main
python3 -I tools/check_docs.py
```

## Rollback and fix guidance

- **`check_adr_immutable.py` reports a changed section of an accepted ADR:** Revert the body edit to the accepted ADR; create a new superseding ADR instead.
- **`check_docs.py` reports `ADR index ... differs`:** Align the row in [`docs/adr/README.md`](../adr/README.md) with the exact H1 title, `Status:`, and `Stage:` in the ADR file.
- **Proposal declined or abandoned:** Set `Status: Rejected` (if evaluated and declined) or `Status: Withdrawn` (if withdrawn before acceptance) so the number is never reused.

## Canonical sources

- [`docs/adr/README.md`](../adr/README.md)
- [`docs/process/ENGINEERING_WORKFLOW.md`](../process/ENGINEERING_WORKFLOW.md)
- [`docs/process/authority.md`](../process/authority.md)
