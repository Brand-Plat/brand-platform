# Recommendations — specification

## Purpose
Related products and personal recommendations behind a RecommendationSource interface; personal results require consent and fall back to non-personal lists.

## Source of knowledge and reference study
Public descriptions of item-to-item co-view recommenders; implemented independently.

## Ethiopia notes
Recommendation profiles are personal data, stored onshore, deleted on consent withdrawal (IDN-013). Small catalogue size means simple rules beat models early.

## Data, events, permissions
Tables: [C] recommendations.recommendation_models, co_view_counts, recommendation_profiles.
Publishes: (none). Consumes: catalogue.changed, stock.changed, order.placed, privacy.request_completed, consent.changed.
Permissions: (none: customer routes only). Configuration: PRIVACY_PERSONALISATION_DELETE_HOURS. Errors: VALIDATION_FAILED.
Contracts: [stage-c.md](../../api/contracts/stage-c.md). Routes tagged with module `recommendations` in that file.

## Requirements
Requirement IDs are `RCM-NNN`. Stage tag shows when to implement. Acceptance criteria are Given/When/Then and become tests first.

| ID | Stage | Requirement | Acceptance |
|---|---|---|---|
| RCM-001 | [C] | Related products are computed deterministically from category, brand, price band and co-view counts; unavailable or inactive products are excluded. | Given the same inputs, then the same ordered list; given an out-of-stock product, then it is not returned. |
| RCM-002 | [C] | Personal recommendations are served only with PERSONALISATION consent; without it the non-personal list for the placement is returned and the response says personalised is false. | Given a customer who withdrew consent, when recommendations are requested, then personalised is false and the list is the non-personal one. |
| RCM-003 | [C] | Sources implement one RecommendationSource interface with a model version; swapping a source needs no change in callers; the active version is recorded with every served list for analytics. | Given two sources behind the interface, then both pass the same contract tests. |
| RCM-004 | [C] | A new model version is activated only after an offline evaluation on held-out data shows it is not worse than the current non-personal baseline on hit rate. | Given a candidate with a lower hit rate than the baseline, when activation is requested, then it is refused. |

## State machines
None beyond simple existence. Transitions not listed in a requirement are illegal.

## Out of scope for the current stage
Everything tagged with a later stage. Keep the interfaces compatible; do not build it. This module's first stage is C.
