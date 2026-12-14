# Electronic invoicing (Ministry of Revenues)

Design lives in ../fiscal/FISCAL_ADAPTER.md. This file records the regulatory facts we rely on, what is unconfirmed, and how fields map. Sources: law-firm and tax-news summaries of Directive 1142/2026 (issued 9 June 2026); read the directive text before relying on any item.

## Reported content
- Invoices are valid only after registration in the Ministry's system, which returns an invoice registration number (IRN), a receipt registration number (RRN) and a QR code (clearance model).
- Scope includes e-commerce sellers; a separate marketplace-operator track exists (each seller invoices under its own TIN). We are a first-party seller.
- Debit notes, credit notes and price adjustments are covered; an invoice cancellation workflow exists (Authority response within 48 hours).
- Technical conformity: real-time transmission, role-based access, audit logging, security clearance; a software accreditation process with an accreditation board; provider or system approvals renew periodically (reported every two years).
- Business continuity: manual invoices during outages, registered within 72 hours of restoration; offline mode for listed sectors.
- Payment processors may apply for summary reporting; this exempts our payment partners, not us.
- Start date: sources say 1 July or 2 September 2026; taxpayer rollout schedule not published; penalty reported as ETB 100,000 per missing invoice (amendment reported to take effect 30 July 2026).

## Unconfirmed (tracked as X-006 and in COMPLIANCE_REGISTER)
Our start date and category; required B2C buyer fields; whether we may use an accredited provider and which; issue timing (dispatch or delivery); whether gift-card sales need invoices at sale or redemption; invoice numbering format requirements; cancellation versus credit note rules; digital signature requirements; retention period; QR payload format.

## Field mapping (our document → authority)
| Our field | Notes |
|---|---|
| number, docType, number_seq | our gap-free series |
| issuedAt (UTC), local_date | date shown on the invoice in East Africa Time; calendar display of the Ethiopian date is a rendering concern |
| seller TIN, name, address | from company settings (PLACEHOLDERS) |
| buyer block | only what rules require; encrypted; B2C minimum TO CONFIRM |
| lines | description, quantity, unit net, VAT rate, net, VAT, gross |
| totals | sum of lines; gross equals the amount paid |
| authority_irn, authority_rrn, authority_qr | returned by the system, stored beside our number |
| related_document_id | credit and debit notes reference the original |

## Delivery of invoices to customers
PDF or secure link by SMS and in order history; QR code printed; never emailed through a foreign provider until the email decision is made.

## Compliance checklist before launch
Provider or direct route chosen and contracted; accreditation or approval evidence on file; sandbox end-to-end tests (issue, register, credit note, cancel, offline manual flow); numbering policy approved by the accountant; incident runbook for the 72-hour rule; monitoring of the queue and oldest item; penalty exposure understood.
