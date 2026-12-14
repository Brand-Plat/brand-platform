# Invoicing and fiscal adapter — specification

## Purpose
Tax invoices and credit notes with gap-free numbering, a FiscalAdapter seam, registration queue, offline handling.

## Source of knowledge and reference study
Directive 1142/2026 summaries (docs/ethiopia/E_INVOICING.md); no open-source reference.

## Ethiopia notes
Registration numbers and QR code from the Ministry's system; credit notes; cancellation window; 72-hour manual-invoice rule; Ethiopian calendar display TO CONFIRM.

## Data, events, permissions
Tables: invoicing.number_series, fiscal_documents, fiscal_lines, fiscal_events, fiscal_queue.
Publishes: invoice.issued, invoice.registered, invoice.rejected, creditnote.registered. Consumes: order.approved (draft), line.shipped or line.delivered (issue), refund.approved (credit note).
Permissions: finance.fiscal. Configuration: FISCAL_ADAPTER, FISCAL_ISSUE_TRIGGER, FISCAL_REQUIRE_REGISTRATION_BEFORE_DISPATCH, FISCAL_QUEUE_ALERT_MINUTES. Errors: FISCAL_REGISTRATION_PENDING, FISCAL_REGISTRATION_REJECTED.
Business rules: BR-FIS-001..005 (../../product/BUSINESS_RULES.md).

## Requirements
Requirement IDs are `FIS-NNN`. Stage tag shows when to implement. Acceptance criteria are Given/When/Then and become tests first.

| ID | Stage | Requirement | Acceptance |
|---|---|---|---|
| FIS-001 | [0] | Gap-free number series per document type assigned inside the issuing transaction. | Given an active fiscal number series, when 50 concurrent issues run, then numbers are contiguous with no gaps or duplicates. |
| FIS-002 | [0] | A fiscal document is built from the order snapshot; line values decompose per MONEY_AND_ROUNDING.md; totals equal the sum of lines and the paid amount. | Given an order snapshot with a line-total mismatch, when fiscal document building runs, then issuing is blocked. |
| FIS-003 | [0] | FiscalAdapter interface with a stub implementation producing clearly marked test registration fields. | Given the FiscalAdapter stub, when a fiscal document is submitted, then it reaches REGISTERED with stub numbers flagged non-production. |
| FIS-004 | [0] | Credit notes reference the original, mirror VAT rates and never exceed the original. | Given an issued invoice, when refunds summing above the invoice total attempt a credit note, then the last credit note is rejected. |
| FIS-005 | [0] | Operations queue with retry, backoff, idempotency by (order, type, revision) and hash chain. | Given a queued fiscal operation, when the adapter fails and the queue retries, then the document is not duplicated. |
| FIS-006 | [A] | Provider adapter, registration states, cancellation workflow, manual-invoice mode with reconciliation within the allowed time. | Given a fiscal provider outage, when manual-invoice mode is used and later reconciled, then manual invoices are flagged and linked to registered ones. |
| FIS-007 | [A] | Invoices delivered to customers as a secure link by SMS and in order history; QR code printed. | Given a registered invoice, when the customer opens its signed link before expiry, then it loads without login and expires after TTL. |
| FIS-008 | [A] | Daily reconciliation against the provider's list; alert when the oldest queued item exceeds the threshold. | Given a local issued invoice missing from the provider list, when daily reconciliation runs, then an exception is raised. |

## State machines
See ../../architecture/STATE_MACHINES.md for this module's machines. Transitions not listed are illegal.

## Out of scope for the current stage
Everything tagged with a later stage. Keep the interfaces compatible; do not build it.
