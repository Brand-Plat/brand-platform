# Delivery — tests that must pass

Written before implementation. Categories follow ../../testing/TESTING_GUIDE.md.

| Type | What |
|---|---|
| unit | Code generation entropy and hashing; lockout |
| integration | Zone assignment edge cases |
| contract | Adapter tests with recorded partner responses when known |
| e2e | Delivery code flow |

## Per-requirement tests
Every requirement ID in SPEC.md has at least one test named `DEL-NNN` in its title so the traceability check can find it.

| Requirement | Type | Test title |
|---|---|---|
| DEL-001 | integration | `DEL-001: shipping an order line creates a HANDED_OVER delivery record` |
| DEL-002 | integration | `DEL-002: three wrong delivery confirmation codes lock confirmation` |
| DEL-003 | unit | `DEL-003: pin outside all zone polygons returns DELIVERY_PIN_OUT_OF_ZONE` |
| DEL-004 | integration | `DEL-004: manual handover and delivery events work when partner has no API` |
| DEL-005 | integration | `DEL-005: three failed delivery attempts trigger return-to-warehouse state` |
| DEL-006 | unit | `DEL-006: delivery promise skips Ethiopian public holidays` |
| DEL-007 | integration | `DEL-007: partner scorecard computes on-time, first-attempt, failed, and damage metrics` |

## Invariants (property or database level)
- Delivery code plaintext never stored or logged
- No cash handling anywhere
