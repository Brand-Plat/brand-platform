# Reviews — tests that must pass

Written before implementation. Categories follow ../../testing/TESTING_GUIDE.md.

| Type | What |
|---|---|
| unit | Pure rules and boundaries named in the plan below |
| integration | Real PostgreSQL for uniqueness, limits and erasure |
| contract | Response payloads carry no personal data beyond what the requirement allows |

## Per-requirement tests
Every requirement ID in SPEC.md has at least one test named `REV-NNN` in its title so the traceability check can find it.

| Requirement | Type | Test title |
|---|---|---|
| REV-001 | integration | `REV-001: review without a delivered line is refused` |
| REV-001 | integration | `REV-001: second review for the same product is refused` |
| REV-001 | unit | `REV-001: rating outside 1 to 5 is VALIDATION_FAILED` |
| REV-002 | unit | `REV-002: aggregate ignores non-published reviews` |
| REV-002 | contract | `REV-002: review payload has no phone number or contact name` |
| REV-002 | integration | `REV-002: distribution sums to count` |
| REV-003 | integration | `REV-003: edit after the window is refused` |
| REV-003 | integration | `REV-003: edit returns the review to moderation` |
| REV-003 | integration | `REV-003: withdrawal updates aggregates` |
| REV-004 | integration | `REV-004: vote is idempotent` |
| REV-004 | unit | `REV-004: author cannot vote on own review` |
| REV-005 | integration | `REV-005: report queues the review` |
| REV-005 | integration | `REV-005: decision without reason is refused` |
| REV-005 | integration | `REV-005: decision writes an audit row and a notification` |
| REV-006 | unit | `REV-006: phone number and email patterns are detected` |
| REV-006 | integration | `REV-006: erasure anonymises and keeps aggregates` |
| REV-006 | integration | `REV-006: photo cannot be published before media approval` |

## Invariants (property or database level)
- A review exists only for a delivered order line of the same customer
- Published aggregates are computed from PUBLISHED reviews only
- No review shows a phone number, address or contact name
