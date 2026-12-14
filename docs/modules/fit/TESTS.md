# Fit — tests that must pass

Written before implementation. Categories follow ../../testing/TESTING_GUIDE.md.

| Type | What |
|---|---|
| unit | Pure rules and boundaries named in the plan below |
| integration | Real PostgreSQL for uniqueness, limits and erasure |
| contract | Response payloads carry no personal data beyond what the requirement allows |

## Per-requirement tests
Every requirement ID in SPEC.md has at least one test named `FIT-NNN` in its title so the traceability check can find it.

| Requirement | Type | Test title |
|---|---|---|
| FIT-001 | integration | `FIT-001: feedback before delivery is refused` |
| FIT-001 | integration | `FIT-001: second entry for a line is refused` |
| FIT-002 | unit | `FIT-002: threshold boundary at 19 and 20` |
| FIT-002 | integration | `FIT-002: return reasons feed the summary` |
| FIT-002 | contract | `FIT-002: below the minimum no percentages are returned` |
| FIT-003 | unit | `FIT-003: no data returns NONE` |
| FIT-003 | unit | `FIT-003: own history takes precedence over product feedback` |
| FIT-003 | property | `FIT-003: suggestion is always an existing size of the product` |

## Invariants (property or database level)
- One feedback row per delivered order line
- A summary is shown only above FIT_MIN_SAMPLE
