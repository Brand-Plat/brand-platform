# Analytics events — tests that must pass

Written before implementation. Categories follow ../../testing/TESTING_GUIDE.md.

| Type | What |
|---|---|
| property | Schema validation rejects any property not on the allow-list |
| unit | Anonymous id rotation; envelope validation |
| failure | Slow database does not slow the request |
| integration | Partition creation and retention drop |

## Per-requirement tests
Every requirement ID in SPEC.md has at least one test named `ANL-NNN` in its title so the traceability check can find it.

| Requirement | Type | Test title |
|---|---|---|
| ANL-001 | integration | `ANL-001: client and server events share and persist the same envelope` |
| ANL-002 | unit | `ANL-002: unknown event names or non-allow-listed properties such as email are rejected` |
| ANL-003 | failure | `ANL-003: slow database does not block storefront intake requests` |
| ANL-004 | unit | `ANL-004: anonymous visit id rotates daily without IP or user derivation` |
| ANL-005 | integration | `ANL-005: funnel revenue comes from server-side order events` |
| ANL-006 | integration | `ANL-006: monthly partitions are created ahead and expired partitions dropped` |
| ANL-007 | integration | `ANL-007: dashboard views return within query budget` |

## Invariants (property or database level)
- No event contains personal data, raw IPs, payment identifiers or free-text user input
- Events are append-only
- The BI role reads only a replica or restricted views, never identity_vault

## Stage C to E test plan

Written before implementation. Every test title starts with the requirement id so `pnpm check:trace` finds it.

| Requirement | Type | Test title |
|---|---|---|
| ANL-009 | integration | `ANL-009: drop is refused until the manifest and checksum exist` |
| ANL-009 | integration | `ANL-009: restore of a corrupted archive fails` |
| ANL-009 | integration | `ANL-009: restored data expires after the configured days` |
| ANL-009 | unit | `ANL-009: tables not marked archivable are never archived` |
