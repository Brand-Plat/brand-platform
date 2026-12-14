# Reviews — specification

## Purpose
Verified-purchase product reviews with moderation, helpful votes and reports. Reviews are about products, not creators or looks.

## Source of knowledge and reference study
Common retail ratings and Bazaarvoice-style moderation flows for behaviour; implemented independently.

## Ethiopia notes
Customers write in English or Amharic; text is stored as UTF-8 and never machine-translated. Photos follow media rules (MED-001 to MED-009). Reviews are consumer-facing statements: counsel decides whether paid or incentivised reviews are allowed (OPEN_QUESTIONS); this module does not offer incentives.

## Data, events, permissions
Tables: [C] reviews.reviews, review_votes, review_reports, review_decisions.
Publishes: review.published, review.rejected. Consumes: line.delivered, privacy.request_completed.
Permissions: reviews.moderate. Configuration: REVIEW_EDIT_WINDOW_DAYS. Errors: REVIEW_NOT_ELIGIBLE, CONFLICT_DUPLICATE, STATE_INVALID_TRANSITION, VALIDATION_FAILED.
Contracts: [stage-c.md](../../api/contracts/stage-c.md). Routes tagged with module `reviews` in that file.

## Requirements
Requirement IDs are `REV-NNN`. Stage tag shows when to implement. Acceptance criteria are Given/When/Then and become tests first.

| ID | Stage | Requirement | Acceptance |
|---|---|---|---|
| REV-001 | [C] | A review needs a delivered order line of the same customer for a variant of the product, a rating from 1 to 5 and optional text up to 2000 characters; one review per customer per product. | Given no delivered line, then REVIEW_NOT_ELIGIBLE; given a second review for the same product, then CONFLICT_DUPLICATE. |
| REV-002 | [C] | Public reads return only PUBLISHED reviews with average, count and distribution computed from them; the display name is the first name and initial or a fixed fallback, never a phone number. | Given 3 published reviews of 5, 4, 4 and 1 pending review of 1, then count is 3 and average is 4.33. |
| REV-003 | [C] | A new or edited review enters PENDING_MODERATION; the author may edit within REVIEW_EDIT_WINDOW_DAYS; a withdrawn review is removed from aggregates immediately. | Given an edit on day 8 with a 7-day window, then STATE_INVALID_TRANSITION; given a withdrawal, then the average excludes it at once. |
| REV-004 | [C] | A customer can mark a published review helpful once and not their own review; repeating the call changes nothing. | Given two identical vote calls, then helpfulCount rises by 1; given the author voting, then VALIDATION_FAILED. |
| REV-005 | [C] | Customers can report a review; reported reviews join the moderation queue; a moderator decides PUBLISH or REJECT with a reason; decisions are audited and append-only; the author is notified of a rejection. | Given a report on a published review, then it is queued with reportCount 1; given REJECT without a reason, then VALIDATION_FAILED. |
| REV-006 | [C] | Moderation rejects text containing a phone number, an address or an email; review photos use media upload and approval; on erasure (IDN-013) a review is anonymised, not deleted, and aggregates are unchanged. | Given a review containing a phone number, then it cannot be published; given an erasure, then the review stays with no author link and the average is unchanged. |

## State machines
Local to this module until a numbered machine is added to ../../architecture/STATE_MACHINES.md in the same change as the first migration. Transitions not listed are illegal.

`PENDING_MODERATION → PUBLISHED | REJECTED; PUBLISHED → PENDING_MODERATION (edit) | REJECTED (report decision) | WITHDRAWN; REJECTED → PENDING_MODERATION (edit within window); WITHDRAWN is final.`

## Out of scope for the current stage
Everything tagged with a later stage. Keep the interfaces compatible; do not build it. This module's first stage is C.
