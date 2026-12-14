# Saved items — tests that must pass

Written before implementation. Categories follow ../../testing/TESTING_GUIDE.md.

| Type | What |
|---|---|
| unit | Pure rules and boundaries named in the plan below |
| integration | Real PostgreSQL for uniqueness, limits and erasure |
| contract | Response payloads carry no personal data beyond what the requirement allows |

## Per-requirement tests
Every requirement ID in SPEC.md has at least one test named `SAV-NNN` in its title so the traceability check can find it.

| Requirement | Type | Test title |
|---|---|---|
| SAV-001 | integration | `SAV-001: saving twice keeps one row` |
| SAV-001 | integration | `SAV-001: list resolves live availability via the catalogue facade` |
| SAV-001 | unit | `SAV-001: offer id without variant id is rejected` |
| SAV-002 | integration | `SAV-002: merge counts merged and skipped` |
| SAV-002 | unit | `SAV-002: merge stops at the configured maximum` |
| SAV-003 | integration | `SAV-003: deleting a board keeps its items` |
| SAV-003 | unit | `SAV-003: board name length 1 to 60` |
| SAV-003 | unit | `SAV-003: board count limit enforced` |
| SAV-004 | integration | `SAV-004: revoked token returns not found` |
| SAV-004 | contract | `SAV-004: shared view has no owner identity` |
| SAV-004 | unit | `SAV-004: token has at least 128 bits of randomness` |
| SAV-005 | integration | `SAV-005: retired variant is listed as unavailable` |
| SAV-005 | integration | `SAV-005: user can remove it` |

## Invariants (property or database level)
- A saved item always has a variant id; an offer id alone is never stored
- At most one saved item per customer and variant
- A board belongs to one customer
