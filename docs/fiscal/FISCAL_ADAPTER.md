# Fiscal adapter (tax invoices, credit notes, registration with the tax authority)

Stage tags: interface, numbering, stub, queue skeleton [0]; real provider or direct integration, automation and monitoring [A]/[B] depending on rollout dates. Facts below come from secondary summaries of Directive 1142/2026 (Ministry of Revenues) and must be verified against the directive text and the chosen provider's documentation.

## Known context (verify)
- Mandatory electronic invoicing with a registration step: a valid invoice receives an invoice registration number (IRN), a receipt registration number (RRN) and a QR code.
- Debit and credit notes and price adjustments are covered; there is an invoice cancellation workflow (Authority response within 48 hours).
- Manual invoices are allowed during outages and must be registered within 72 hours of restoration.
- A marketplace-operator track exists (each seller invoices under its own TIN); we are a first-party seller, so it should not apply to us. Confirm with the Ministry.
- Systems used for issuing invoices must meet technical conformity rules (security clearance, role-based access, audit logging) and may need accreditation; an accredited provider is the planned route.
- Start date and taxpayer rollout order are unconfirmed (sources disagree between 1 July and 2 September 2026). Penalties are reported per missing invoice; amount unconfirmed.

## Interface (packages/fiscal)
```ts
interface FiscalAdapter {
  issue(doc: FiscalDocumentDraft): Promise<IssueResult>;       // returns our number and a pending/registered status
  register(documentId: string): Promise<RegistrationResult>;   // idempotent; may be async
  cancel(documentId: string, reason: string): Promise<CancelResult>;
  creditNote(originalId: string, lines: CreditLine[], reason: string): Promise<IssueResult>;
  status(documentId: string): Promise<FiscalStatus>;
  capabilities(): { async: boolean; supportsOfflineManual: boolean; qrProvidedByAuthority: boolean };
}
```
Implementations: `StubFiscalAdapter` [0], `ProviderFiscalAdapter` [A], `DirectFiscalAdapter` [later, only if chosen].

## Document model
- `fiscal_documents` (append-only): id, type (invoice, credit_note, debit_note), our number (gap-free per type), order id, buyer block (as law requires, encrypted), lines (description, quantity, unit net, VAT rate, VAT amount, line total, all in santim), totals, issue instant (UTC) and local date, status, authority numbers (IRN, RRN, QR payload), canonical payload, content hash, previous-document hash (hash chain), provider reference.
- `fiscal_events` (append-only): every state change and provider exchange with request id.
- `fiscal_queue`: pending operations with attempt count, next attempt time, last error.

## States
Canonical fiscal document state identity (`DRAFT`, `ISSUED`, `SUBMITTED`, `REGISTERED`, `REJECTED`, `CANCEL_REQUESTED`, `CANCELLED`, `CANCEL_REJECTED`) is owned by [the state-machine catalogue](../architecture/STATE_MACHINES.md) (Section 7). Transition behavior and adapter-specific queue/retry semantics (`invoicing.fiscal_queue`) are owned by [the invoicing module specification](../modules/invoicing/SPEC.md) and this adapter specification: documents are immutable, our gap-free number is assigned on `ISSUED`, and corrections are new immutable documents (`CREDIT_NOTE`, `DEBIT_NOTE`, or replacement `INVOICE`) with `relatedDocumentId` referencing the original, using the same canonical `UPPER_SNAKE_CASE` state machine without `CORRECTED` or `CREDIT_NOTE_ISSUED` states on the original (resolved in [ADR-0042](../adr/0042-fiscal-immutable-corrections-and-credit-note-states.md)).

## Numbering
- Separate series per document type. The number is assigned inside the issuing transaction from a counter row locked `FOR UPDATE`. Never reused, never edited, never skipped on retry (retries reuse the document). A failed issue after number assignment leaves a document in `ISSUED` status that must be resolved, not discarded.
- The authority's registration numbers are stored beside, not instead of, our number.

## Where it sits in the flows
| Flow | Step |
|---|---|
| Order | After payment confirmation, an invoice **draft** is created with the order snapshot. The issue trigger is configurable: at dispatch (default) or at delivery (`FISCAL_ISSUE_TRIGGER`). Policy flag `FISCAL_REQUIRE_REGISTRATION_BEFORE_DISPATCH` chooses between strict (no dispatch until registered) and practical (dispatch, register within the allowed time) |
| Refund and return | The refund saga creates a **credit note** for the refunded lines before or with the refund, referencing the original invoice. VAT lines mirror the original rates |
| Cancellation before issue | The draft is voided; nothing was issued |
| Cancellation after issue | Use the cancellation workflow or a credit note, as the rules require (TO CONFIRM which) |
| Gift cards | Invoice or receipt timing for the sale of a card versus its redemption is unconfirmed; configurable |

## Offline and failure handling
- Provider or authority unreachable: operations stay in `fiscal_queue` with exponential backoff and an alert when the oldest item exceeds a threshold (default 1 hour).
- Manual invoices: an emergency mode produces documents with a manual flag; they are registered within 72 hours of restoration and linked to the originals; a runbook defines who approves.
- Duplicate protection: idempotency per (order id, document type, revision). The provider call carries our document id as its idempotency key.
- Reconciliation job: daily comparison of our documents versus the provider's list; mismatches are exceptions with owners.

## VAT lines
Each line carries rate, net, VAT, gross. Customer prices are VAT-inclusive; decomposition follows MONEY_AND_ROUNDING.md (rounding rule to be confirmed with the accountant). Exempt or zero-rated lines are supported by data, not code. Totals must equal the sum of lines and the paid amount; any mismatch blocks issuing.

## Tests required
Known-answer VAT decomposition vectors; gap-free numbering under concurrent issue; idempotent retry; credit note totals never exceeding the original; hash chain verification; queue drain after outage; manual-invoice reconciliation; property test: for any refund set, credit note sums equal refunded gross.

## Open items (owners in docs/product/TASKS.md, X-006 and X-010)
Provider or direct integration; accreditation requirements; start dates; B2C buyer fields; issue timing rules; cancellation versus credit note; retention periods; gift-card invoice timing; numbering format requirements from the Ministry.
