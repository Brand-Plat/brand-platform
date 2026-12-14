# Fit — specification

## Purpose
Size and fit feedback from delivered orders, aggregated fit flags and a size suggestion. No body scanning and no image-based sizing.

## Source of knowledge and reference study
The common retail idea of a runs-small or runs-large flag; implemented independently.

## Ethiopia notes
Height is optional and stored as a whole number of centimetres on the feedback row only; it is personal data and follows erasure rules.

## Data, events, permissions
Tables: [C] fit.fit_feedback, fit_summaries.
Publishes: fit.summary_changed. Consumes: line.delivered, return.inspected, privacy.request_completed.
Permissions: (none: customer routes only). Configuration: FIT_MIN_SAMPLE. Errors: REVIEW_NOT_ELIGIBLE, CONFLICT_DUPLICATE, VALIDATION_FAILED.
Contracts: [stage-c.md](../../api/contracts/stage-c.md). Routes tagged with module `fit` in that file.

## Requirements
Requirement IDs are `FIT-NNN`. Stage tag shows when to implement. Acceptance criteria are Given/When/Then and become tests first.

| ID | Stage | Requirement | Acceptance |
|---|---|---|---|
| FIT-001 | [C] | A customer can record how a delivered size fitted (SMALL, TRUE_TO_SIZE, LARGE) with optional height; one entry per delivered order line. | Given a line not yet delivered, then REVIEW_NOT_ELIGIBLE; given a second entry for the same line, then CONFLICT_DUPLICATE. |
| FIT-002 | [C] | Per product and size, a summary of the share saying small, true to size and large is shown only when the sample is at least FIT_MIN_SAMPLE; returns with reason TOO_SMALL or TOO_LARGE count as feedback (RET-008). | Given 20 TOO_SMALL returns and FIT_MIN_SAMPLE 20, then the runs-small flag appears; given 19, then only the sample size is shown. |
| FIT-003 | [C] | A size suggestion uses the customer's own past fit feedback and the product summary; when data is insufficient it returns no suggestion and says so. | Given no history and a sample below the minimum, then the suggestion is null with basis NONE. |

## State machines
None beyond simple existence. Transitions not listed in a requirement are illegal.

## Out of scope for the current stage
Everything tagged with a later stage. Keep the interfaces compatible; do not build it. This module's first stage is C.
