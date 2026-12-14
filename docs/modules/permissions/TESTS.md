# Permissions and audit — tests that must pass

Written before implementation. Categories follow ../../testing/TESTING_GUIDE.md.

| Type | What |
|---|---|
| unit | Permission evaluation |
| property | Maker never equals checker |
| integration | Approval execution idempotent; payload hash mismatch rejected |
| security | Denied paths audited |

## Per-requirement tests
Every requirement ID in SPEC.md has at least one test named `PRM-NNN` in its title so the traceability check can find it.

| Requirement | Type | Test title |
|---|---|---|
| PRM-001 | unit | `PRM-001: role with single permission allows only that action` |
| PRM-002 | security | `PRM-002: missing permission fails with AUTH_FORBIDDEN and writes audit row` |
| PRM-003 | security | `PRM-003: maker attempting to approve own request fails with APPROVAL_SELF_NOT_ALLOWED` |
| PRM-004 | integration | `PRM-004: privileged role change writes append-only audit row` |
| PRM-005 | security | `PRM-005: location-scoped role denies adjustments in other warehouses` |
| PRM-006 | security | `PRM-006: support view-as logs each personal field reveal` |
| PRM-007 | integration | `PRM-007: audit viewer filters rows by date range and actor` |

## Invariants (property or database level)
- Never grant permissions in code
- Audit rows are never updated or deleted
