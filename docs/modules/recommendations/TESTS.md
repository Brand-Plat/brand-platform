# Recommendations — tests that must pass

Written before implementation. Categories follow ../../testing/TESTING_GUIDE.md.

| Type | What |
|---|---|
| unit | Pure rules and boundaries named in the plan below |
| integration | Real PostgreSQL for uniqueness, limits and erasure |
| contract | Response payloads carry no personal data beyond what the requirement allows |

## Per-requirement tests
Every requirement ID in SPEC.md has at least one test named `RCM-NNN` in its title so the traceability check can find it.

| Requirement | Type | Test title |
|---|---|---|
| RCM-001 | property | `RCM-001: output is deterministic for fixed inputs` |
| RCM-001 | integration | `RCM-001: inactive and unavailable products are excluded` |
| RCM-002 | integration | `RCM-002: no consent returns the fallback` |
| RCM-002 | integration | `RCM-002: withdrawal deletes the profile (IDN-013)` |
| RCM-003 | contract | `RCM-003: conformance suite for RecommendationSource` |
| RCM-003 | unit | `RCM-003: served list records the model version` |
| RCM-004 | unit | `RCM-004: hit-rate computation on a fixed fixture` |
| RCM-004 | integration | `RCM-004: worse candidate cannot be activated` |

## Invariants (property or database level)
- Only ACTIVE, available products are recommended
- Personal recommendations are never served without PERSONALISATION consent
