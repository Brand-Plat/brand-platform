# Returns and exchanges — specification

## Purpose
Return eligibility by policy, requests, pickup, receipt, inspection grades, stock disposition, refund triggers, exchange-first.

## Source of knowledge and reference study
Medusa and Saleor (returns); return reason codes as commonly published by fashion retailers.

## Ethiopia notes
Statutory 7-day floor and refund timing; prepaid refunds to the original method; wallet refunds may be manual; local practice is stricter than law so policy is a business choice.

## Data, events, permissions
Tables: returns.return_cases, return_lines, return_inspections.
Publishes: return.requested, return.received, return.inspected. Consumes: line.delivered.
Permissions: returns.manage, returns.inspect. Configuration: RETURN_WINDOW_DAYS, RETURN_SHIPPING_POLICY, RETURN_EXCLUDED_CATEGORIES, REFUND_TRIGGER_MODE. Errors: RETURN_WINDOW_CLOSED, RETURN_NOT_ELIGIBLE, RESOURCE_NOT_FOUND, STATE_INVALID_TRANSITION.
Business rules: BR-RET-001..008, BR-RFD-004, BR-RFD-005 (../../product/BUSINESS_RULES.md).
Contracts: [returns.md](../../api/contracts/returns.md). Routes tagged with module `returns` in those files.

## Requirements
Requirement IDs are `RET-NNN`. Stage tag shows when to implement. Acceptance criteria are Given/When/Then and become tests first.

| ID | Stage | Requirement | Acceptance |
|---|---|---|---|
| RET-001 | [A] | Eligibility engine evaluates window, category exclusions, condition rules and statutory floor. | Given an excluded category with a 7-day return window, when a return is requested on day 8, then RETURN_NOT_ELIGIBLE. |
| RET-002 | [A] | Request flow with reason codes (BR-RET-007), photos for defects, pickup booking via the delivery adapter. | Given a return request with reason DEFECTIVE, when submitted without a photo, then VALIDATION_FAILED. |
| RET-003 | [A] | Receipt scan, inspection and grade A–D drive stock disposition and refund amount. | Given a returned item, when inspected as grade D, then a write-off approval is created and the refund proceeds per policy. |
| RET-004 | [A] | Refund trigger is risk-based; credit note is created for the refunded lines. | Given a trusted customer return, when receipt is scanned, then refund is triggered on receipt. |
| RET-005 | [A] | Size problems offer an exchange before a refund. | Given stock in the next size, when a return is requested with reason TOO_SMALL, then an exchange is offered first. |
| RET-006 | [A] | Evidence capture and abuse flags (serial returners, mismatches). | Given `RETURN_ABUSE_FLAG_COUNT` 3 and `RETURN_ABUSE_WINDOW_DAYS` 30 and a customer with two recent returns, when a third return occurs within the window, then the case is flagged for review. |
| RET-007 | [B] | Exchange orders with price difference settlement. | Given a more expensive size, then the difference is collected before dispatch. |
| RET-008 | [C] | Return reasons and grades feed fit flags and look ranking. | Given 20 TOO_SMALL returns for a colour, then a size-runs-small flag appears. |

## State machines
See ../../architecture/STATE_MACHINES.md for this module's machines. Transitions not listed are illegal.

## Out of scope for the current stage
Everything tagged with a later stage. Keep the interfaces compatible; do not build it.
