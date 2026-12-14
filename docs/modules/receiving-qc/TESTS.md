# Receiving and quality control — tests that must pass

Written before implementation. Categories follow ../../testing/TESTING_GUIDE.md.

| Type | What |
|---|---|
| property | Quantities conserved across accept/reject/hold/rework; decision function monotonic in defect count |
| unit | Sampling plan lookup by lot size band; measurement tolerance comparison |
| integration | Receipt to acceptance to inventory movement in one flow with PostgreSQL |
| replay | Offline inspection entries replayed in a different order |

## Per-requirement tests
Every requirement ID in SPEC.md has at least one test named `QC-NNN` in its title so the traceability check can find it.

| Requirement | Type | Test title |
|---|---|---|
| QC-001 | integration | `QC-001: receipt discrepancy records delta and offers purchase claim` |
| QC-002 | integration | `QC-002: receiving units creates IN_QC batch and increments inQc without changing available` |
| QC-003 | unit | `QC-003: sampling plan reveals required sample size without exposing accept/reject numbers` |
| QC-004 | unit | `QC-004: measurement outside chart tolerance records measurement defect` |
| QC-005 | unit | `QC-005: major defects above accept number propose REJECTED batch decision` |
| QC-006 | integration | `QC-006: accepting batch increments available and satisfies activation gate` |
| QC-007 | integration | `QC-007: concession batch places units in bGrade with product disclosure` |
| QC-008 | unit | `QC-008: closing open nonconformance without note fails with VALIDATION_FAILED` |
| QC-009 | replay | `QC-009: duplicate offline inspection sync is idempotent by client id` |
| QC-010 | integration | `QC-010: colour activation without accepted batch returns QC_BATCH_NOT_ACCEPTED` |

## Invariants (property or database level)
- Stock enters IN_QC on receipt and leaves only through an inspection decision
- Accepted quantity + rejected + held + rework = received quantity
- Concessions above the threshold need a second person
