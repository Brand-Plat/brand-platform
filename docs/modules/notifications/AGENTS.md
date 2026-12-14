# Notifications — module guide for agents

Read ../../STAGES.md first. Implement only requirements tagged with the current stage or earlier. This module's first stage is A; do not create code, tables or flags for it while the current stage is earlier.

- Owns tables: notifications.templates, delivery_log, preferences, consents
- Publishes events: notification.sent, notification.failed
- Consumes events: user.registered, order.approved, line.shipped, delivery.status_changed, delivery.failed, refund.succeeded, case.resolved, invoice.registered
- May call (facades only): NotificationProvider seam, identity (vault lookup of the destination at send time), config
- Business rules: BR-PRV-001
- Errors used: RATE_LIMIT_EXCEEDED, RESOURCE_NOT_FOUND, STATE_INVALID_TRANSITION, VALIDATION_INVALID_PHONE_ET
- Permissions: notifications.template.edit, notifications.log.view
- Config keys: SMS_PRIMARY_GATEWAY, OTP_MAX_SENDS_PER_NUMBER_PER_HOUR, NOTIFY_QUIET_HOURS_LOCAL

## Invariants
- The delivery log stores a destination hash, never the phone number or address
- Marketing messages are never sent without a current consent
- OTP and security messages ignore quiet hours but obey rate limits

## Layout
`apps/server/src/modules/notifications/{domain,infra,http}` with a public `index.ts` facade. Domain code has no framework, database or cross-module imports (see ../../../AGENTS.md).

## Before coding
Read SPEC.md and TESTS.md here, ../../architecture/STATE_MACHINES.md, ../../architecture/DATA_SCHEMA_STAGE_A.md, ../../ethiopia/README.md. Write the acceptance tests first, and keep any migration aligned with the Stage A DDL in DATA_SCHEMA_STAGE_A.md (the SQL tests in tests/sql must still pass).
