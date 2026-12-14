# Support — specification

## Purpose
A lean in-house support module: cases, notes, customer lookups, audited view-as, macros, and links to orders, returns and refunds.

## Source of knowledge and reference study
Medusa/Saleor customer admin views for scope comparison only. No helpdesk product is used, to keep customer data onshore.

## Ethiopia notes
Customers reach support by phone, SMS and in-app contact; WhatsApp and Telegram are channels customers use, but data stays onshore, so conversations are logged as staff-entered notes unless an onshore-compatible integration is approved (open question). Staff see masked personal data by default.

## Data, events, permissions
Tables: support.cases, case_notes, view_as_sessions.
Publishes: case.opened, case.resolved. Consumes: return.requested, refund.manual_required, delivery.failed, login.flagged, payment.unknown.
Permissions: support.case, support.view_as, support.pii.reveal. Configuration: SUPPORT_FIRST_RESPONSE_HOURS, SUPPORT_VIEW_AS_MAX_MINUTES. Errors: AUTH_FORBIDDEN, VALIDATION_FAILED.
Business rules: BR-SEC-001..004 (audit and privacy) (../../product/BUSINESS_RULES.md).

## Requirements
Requirement IDs are `SUP-NNN`. Stage tag shows when to implement. Acceptance criteria are Given/When/Then and become tests first. First drafts: refine at the start of the stage that implements them.

| ID | Stage | Requirement | Acceptance |
|---|---|---|---|
| SUP-001 | [A] | Case fields: category, priority, status per machine 14, linked order or return, assignee, first-response and resolution timestamps. | Given a failed delivery, when a support case is opened from it, then it links to the order and delivery. |
| SUP-002 | [A] | Cases open automatically from selected events (manual refund required, unknown payment, repeated delivery failure) and manually from staff. | Given a payment.unknown event beyond the hold, when processed, then a case opens once. |
| SUP-003 | [A] | Customer lookup by order number or by phone (hash lookup); results show masked fields until support.pii.reveal is used with a reason. | Given a customer record, when support performs a lookup by phone hash, then the phone is masked in the result. |
| SUP-004 | [A] | View-as shows the storefront or account as the customer sees it, read-only, for at most SUPPORT_VIEW_AS_MAX_MINUTES, with a mandatory reason; each session is logged. | Given a support view-as request, when no reason is provided, then the session is refused. |
| SUP-005 | [A] | Macros (canned replies and actions) are versioned; actions such as 'request refund' create approvals, never execute directly. | Given a support case, when the refund macro is triggered, then an approval is created for a different staff member. |
| SUP-006 | [A] | Case notes are append-only; edits create new notes with a link to the original. | Given an existing case note, when an edit is submitted, then both versions are retained. |
| SUP-007 | [A] | SLA clocks: SUPPORT_FIRST_RESPONSE_HOURS counted in working hours with Ethiopian public holidays and Africa/Addis_Ababa time. | Given an Ethiopian public holiday, when a case is opened on that day, then the SLA clock starts next working day. |
| SUP-008 | [A] | Privacy requests and legal holds are visible to support as read-only status and block erasure macros while a hold exists. | Given a customer under a legal hold, when support views the case, then the erasure macro is disabled. |
| SUP-009 | [A] | Search across cases uses only non-personal fields; free-text search is limited to notes the user may see. | Given cases with masked personal data, when support searches cases, then results exclude masked data. |
| SUP-010 | [B] | Satisfaction rating after resolution, stored without personal data. | Given a rating, then it is linked by case id only. |

## State machines
See ../../architecture/STATE_MACHINES.md for this module's machines. Transitions not listed are illegal.

## Out of scope for the current stage
Everything tagged with a later stage. Keep the interfaces compatible; do not build it.
