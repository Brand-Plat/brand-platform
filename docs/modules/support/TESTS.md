# Support — tests that must pass

Written before implementation. Categories follow ../../testing/TESTING_GUIDE.md.

| Type | What |
|---|---|
| unit | SLA clock with holidays; masking functions |
| integration | Reveal and view-as create audit rows; macros create approvals |
| property | Notes are never updated or deleted |
| failure | Concurrent case assignment |

## Per-requirement tests
Every requirement ID in SPEC.md has at least one test named `SUP-NNN` in its title so the traceability check can find it.

| Requirement | Type | Test title |
|---|---|---|
| SUP-001 | integration | `SUP-001: case opened from failed delivery links to order and delivery` |
| SUP-002 | integration | `SUP-002: payment.unknown beyond hold opens support case once` |
| SUP-003 | security | `SUP-003: support phone lookup masks phone until support.pii.reveal is used` |
| SUP-004 | security | `SUP-004: view-as session without mandatory reason is refused` |
| SUP-005 | integration | `SUP-005: refund support macro creates maker-checker approval rather than direct refund` |
| SUP-006 | integration | `SUP-006: editing case note creates new append-only note linked to original` |
| SUP-007 | unit | `SUP-007: SLA clock defers start to next working day on Ethiopian public holiday` |
| SUP-008 | integration | `SUP-008: active legal hold disables support erasure macro` |
| SUP-009 | security | `SUP-009: case search excludes masked personal data fields` |

## Invariants (property or database level)
- Every personal-data reveal and every view-as session is audited with a reason
- Notes never store payment identifiers or full ID numbers
- View-as sessions are read-only and time-limited
