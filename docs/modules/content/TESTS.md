# Content and pages — tests that must pass

Written before implementation. Categories follow ../../testing/TESTING_GUIDE.md.

| Type | What |
|---|---|
| unit | Slot resolution; local-to-UTC schedule conversion |
| property | Published versions never change; render is deterministic for a given version and catalogue state |
| integration | Publish, cache invalidation and preview expiry |
| contract | Block schemas versioned and backward compatible |

## Per-requirement tests
Every requirement ID in SPEC.md has at least one test named `CNT-NNN` in its title so the traceability check can find it.

| Requirement | Type | Test title |
|---|---|---|
| CNT-001 | integration | `CNT-001: editing a published page creates a new draft version without altering live version` |
| CNT-002 | unit | `CNT-002: unknown content block type is rejected with VALIDATION_FAILED` |
| CNT-003 | integration | `CNT-003: product and look rails omit hidden colours without error` |
| CNT-004 | integration | `CNT-004: scheduled publish converts Addis Ababa local time to UTC` |
| CNT-005 | contract | `CNT-005: expired preview token returns CONTENT_NOT_PUBLISHED` |
| CNT-006 | integration | `CNT-006: publishing emits content.published and invalidates slug cache` |
| CNT-007 | integration | `CNT-007: policy updates preserve historical version reference on older orders` |
| CNT-008 | unit | `CNT-008: hero image over PAGE_WEIGHT_BUDGET_KB emits warning without blocking` |
| CNT-009 | unit | `CNT-009: overlapping campaign slots resolve by highest priority then start time` |

## Invariants (property or database level)
- Published versions are immutable
- A page is served only from its latest published version
- Block payloads reference products by id, never by copied price

## Stage C to E test plan

Written before implementation. Every test title starts with the requirement id so `pnpm check:trace` finds it.

| Requirement | Type | Test title |
|---|---|---|
| CNT-011 | unit | `CNT-011: window must be inside every referenced promotion window` |
| CNT-011 | integration | `CNT-011: campaign goes live and ends on schedule in Africa/Addis_Ababa time` |
| CNT-011 | integration | `CNT-011: unpublishing a referenced look blocks the campaign going live` |
| CNT-012 | integration | `CNT-012: orders and net sales match the attribution tables` |
| CNT-012 | contract | `CNT-012: report has no customer identifiers` |
