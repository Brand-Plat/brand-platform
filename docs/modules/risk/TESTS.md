# Risk and fraud — tests that must pass

Written before implementation. Categories follow ../../testing/TESTING_GUIDE.md.

| Type | What |
|---|---|
| property | Rule evaluation is deterministic and monotonic in weights; decisions are append-only |
| unit | Signal derivation functions; threshold boundaries |
| integration | Review hold prevents allocation until approval |
| replay | Rule versions replayed over stored decisions reproduce outcomes |

## Per-requirement tests
Every requirement ID in SPEC.md has at least one test named `RSK-NNN` in its title so the traceability check can find it.

| Requirement | Type | Test title |
|---|---|---|
| RSK-001 | property | `RSK-001: deterministic risk evaluator produces identical decision for identical signals` |
| RSK-002 | unit | `RSK-002: new account order above cap produces at least REVIEW` |
| RSK-003 | integration | `RSK-003: REVIEW decision holds order without allocating stock until approved` |
| RSK-004 | integration | `RSK-004: append-only risk decision stores rule ids and non-personal signal values` |
| RSK-005 | integration | `RSK-005: approving risk review item records GOOD label` |
| RSK-006 | integration | `RSK-006: dry-run rule mode reports predicted hits and false positives` |
| RSK-007 | integration | `RSK-007: repeated gift-code failures trigger account rate limit` |
| RSK-008 | unit | `RSK-008: high return rate triggers staff REVIEW without automatic statutory denial` |

## Invariants (property or database level)
- Every decision stores the rule ids and inputs that produced it (explainable)
- A rule change never alters past decisions
- Review outcomes become labels used to test rules

## Stage C to E test plan

Written before implementation. Every test title starts with the requirement id so `pnpm check:trace` finds it.

| Requirement | Type | Test title |
|---|---|---|
| RSK-010 | integration | `RSK-010: model scored on stored labelled decisions before activation` |
| RSK-010 | integration | `RSK-010: a worse model cannot be activated` |
| RSK-010 | property | `RSK-010: every decision still stores its reasons` |
