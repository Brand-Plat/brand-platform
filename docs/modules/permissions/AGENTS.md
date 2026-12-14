# Permissions and audit — module guide for agents

Read ../../STAGES.md first. Implement only requirements tagged with the current stage or earlier.

- Owns tables: permissions.roles, permissions, role_permissions, staff_roles, approvals; core.audit_log
- Publishes events: approval.requested, approval.decided, approval.executed
- Consumes events: (none)
- May call (facades only): identity (staff ids)
- Business rules: BR-SEC-001, BR-SEC-005
- Errors used: AUTH_FORBIDDEN, APPROVAL_REQUIRED, APPROVAL_SELF_NOT_ALLOWED
- Permissions: admin.roles, audit.view
- Config keys: (none)

## Invariants
- Never grant permissions in code
- Audit rows are never updated or deleted

## Layout
`apps/server/src/modules/permissions/{domain,infra,http}` with a public `index.ts` facade. Domain code has no framework, database or cross-module imports (see ../../../AGENTS.md).

## Before coding
Read SPEC.md and TESTS.md here, ../../architecture/STATE_MACHINES.md, ../../architecture/DATA_SCHEMA.md (permissions section), ../../ethiopia/README.md. Write the acceptance tests first.
