# Social — tests that must pass

Written before implementation. Categories follow ../../testing/TESTING_GUIDE.md.

| Type | What |
|---|---|
| unit | Pure rules and boundaries named in the plan below |
| integration | Real PostgreSQL for uniqueness, limits and erasure |
| contract | Response payloads carry no personal data beyond what the requirement allows |

## Per-requirement tests
Every requirement ID in SPEC.md has at least one test named `SOC-NNN` in its title so the traceability check can find it.

| Requirement | Type | Test title |
|---|---|---|
| SOC-001 | integration | `SOC-001: follow is idempotent` |
| SOC-001 | integration | `SOC-001: suspended creator cannot be followed` |
| SOC-002 | integration | `SOC-002: hidden look is omitted` |
| SOC-002 | property | `SOC-002: feed order is stable across pages` |
| SOC-002 | integration | `SOC-002: empty feed returns an empty list` |
| SOC-003 | contract | `SOC-003: creator payloads contain no follower identity` |
| SOC-003 | integration | `SOC-003: erasure removes follows and updates counts` |

## Invariants (property or database level)
- A follow row is unique per customer and creator
- Creators see follower counts only, never follower identities
