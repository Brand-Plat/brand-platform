# Permissions and audit — specification

## Purpose
Roles and permissions as data, can() facade, maker-checker approvals, audit log, scoped access, view-as.

## Source of knowledge and reference study
Saleor (permission groups); Casbin, Cerbos, OpenFGA concepts (study only).

## Ethiopia notes
None specific; audit supports regulator and tax inquiries.

## Data, events, permissions
Tables: permissions.roles, permissions, role_permissions, staff_roles, approvals; core.audit_log.
Publishes: approval.requested, approval.decided, approval.executed. Consumes: (none).
Permissions: admin.roles, audit.view. Configuration: (none). Errors: AUTH_FORBIDDEN, APPROVAL_REQUIRED, APPROVAL_SELF_NOT_ALLOWED.
Business rules: BR-SEC-001 (../../product/BUSINESS_RULES.md).

## Requirements
Requirement IDs are `PRM-NNN`. Stage tag shows when to implement. Acceptance criteria are Given/When/Then and become tests first.

| ID | Stage | Requirement | Acceptance |
|---|---|---|---|
| PRM-001 | [0] | Roles, permissions and role-permission links are data; seed roles listed in IDENTITY_AND_SESSIONS.md. | Given a new role with one permission, when actions are checked, then only that action is allowed. |
| PRM-002 | [0] | A can(actor, permission, resource?) facade and controller metadata enforce permissions; domain commands re-check sensitive operations. | Given an actor without the required permission, when a guarded command runs, then AUTH_FORBIDDEN and an audit row is written. |
| PRM-003 | [0] | Maker-checker approvals with payload hash and idempotent execution; a maker can never decide their own approval (database and domain check). | Given a pending maker-checker approval, when the same user attempts to decide it, then APPROVAL_SELF_NOT_ALLOWED. |
| PRM-004 | [0] | Audit log append-only with before and after values, reason and request id for privileged actions. | Given a staff role assignment, when a role change occurs, then an append-only audit row exists. |
| PRM-005 | [A] | Optional per-location scope on role assignments. | Given a role scoped to warehouse A, when an adjustment is attempted in warehouse B, then it is denied. |
| PRM-006 | [A] | Support view-as with reason, expiry, banner, and per-reveal logging. | Given an active support view-as session, when a personal field is revealed, then each reveal is logged. |
| PRM-007 | [A] | Audit viewer with filters. | Given audit log entries, when queried with a date range and actor filter, then matching rows are listed. |

## State machines
See ../../architecture/STATE_MACHINES.md for this module's machines. Transitions not listed are illegal.

## Out of scope for the current stage
Everything tagged with a later stage. Keep the interfaces compatible; do not build it.
