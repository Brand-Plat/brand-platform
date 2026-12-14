# ADR-0042: Fiscal immutable corrections and credit-note states

Status: Accepted
Stage: 0
Date: 2026-12-04
Owner: Repository owner
Supersedes: None
Superseded by: None
RFC/Issue: DA-007

## Context
`STATE_MACHINES.md` §7 defines the canonical fiscal document state machine (`DRAFT -> ISSUED -> SUBMITTED -> REGISTERED | REJECTED; REJECTED -> (new document); REGISTERED -> CANCEL_REQUESTED -> CANCELLED | CANCEL_REJECTED`) and states that documents are immutable and corrections are new documents. `FISCAL_ADAPTER.md` previously contained competing wording (`rejected -> corrected`, lowercase `issued`) and deferred exact corrected-document and credit-note state naming to DA-007.

## Decision
1. **Immutable documents only:** Existing fiscal documents (`invoicing.fiscal_documents`) are never mutated into a `CORRECTED` or `CREDIT_NOTE_ISSUED` state. Those state names do not exist in the fiscal state machine.
2. **Corrections create new documents:** Any correction, adjustment, or reversal creates a **new immutable document** (`docType` = `CREDIT_NOTE`, `DEBIT_NOTE`, or replacement `INVOICE` after rejection/cancellation) with `relatedDocumentId` referencing the original document ID.
3. **Unified canonical state machine:** Invoices, credit notes, and debit notes all use the single canonical `UPPER_SNAKE_CASE` state machine in `STATE_MACHINES.md` §7:
   `DRAFT -> ISSUED -> SUBMITTED -> REGISTERED | REJECTED`; `REGISTERED -> CANCEL_REQUESTED -> CANCELLED | CANCEL_REJECTED`.
4. **Gap-free numbering:** Each document type maintains its own gap-free number series assigned inside the issuing transaction on transition to `ISSUED` (ADR-0015, ADR-0025).
5. **Separation of queue/retry mechanics:** Provider-specific queue and retry state lives in `invoicing.fiscal_queue` and `invoicing.fiscal_events`, separate from the canonical document state.
6. **Legal rules remain human-owned:** Whether a post-issue cancellation uses the cancellation workflow or a credit note remains routed to human owners (`Q-005`, `X-006`, `X-010`) and is not invented here.

## Consequences
- `STATE_MACHINES.md` §7, `FISCAL_ADAPTER.md`, `DATA_SCHEMA.md`, and `docs/modules/invoicing/SPEC.md` share one unambiguous `UPPER_SNAKE_CASE` state machine.
- Competing `CORRECTED`, `CREDIT_NOTE_ISSUED`, and lowercase `issued` state references are eliminated from active documentation.

## Revisit trigger
Ministry of Revenues Directive 1142/2026 implementation guidance or accredited fiscal provider specification requiring an additional canonical state.
