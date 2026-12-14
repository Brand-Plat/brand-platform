# Notifications — tests that must pass

Written before implementation. Categories follow ../../testing/TESTING_GUIDE.md.

| Type | What |
|---|---|
| property | Idempotent sends: any number of duplicates yields one send per (event, template, channel) |
| unit | Quiet-hours window across midnight; GSM-7 segment counting |
| failure | Primary gateway down; delayed delivery reports; duplicate reports |
| contract | Provider adapter conformance suite run against each gateway sandbox |

## Per-requirement tests
Every requirement ID in SPEC.md has at least one test named `NTF-NNN` in its title so the traceability check can find it.

| Requirement | Type | Test title |
|---|---|---|
| NTF-001 | unit | `NTF-001: template referencing missing payload placeholder fails publish validation` |
| NTF-002 | replay | `NTF-002: duplicate order.approved event suppresses duplicate SMS` |
| NTF-003 | security | `NTF-003: notification log stores keyed hash and never stores phone number` |
| NTF-004 | failure | `NTF-004: primary SMS gateway failure triggers single secondary failover` |
| NTF-005 | replay | `NTF-005: delivery report updates notification state idempotently` |
| NTF-006 | integration | `NTF-006: quiet hours defer non-urgent transactional SMS until quiet hours end` |
| NTF-007 | integration | `NTF-007: marketing consent withdrawal immediately suppresses marketing sends` |
| NTF-008 | integration | `NTF-008: rate limit suppresses further sends and increments counter` |
| NTF-009 | unit | `NTF-009: Ethiopic template text computes Unicode segment count and warns` |

## Invariants (property or database level)
- The delivery log stores a destination hash, never the phone number or address
- Marketing messages are never sent without a current consent
- OTP and security messages ignore quiet hours but obey rate limits
