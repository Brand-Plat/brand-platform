# Notifications — specification

## Purpose
Send transactional and (consented) marketing messages by SMS, email and push through a provider seam, with templates, a delivery log, preferences, consents and quiet hours.

## Source of knowledge and reference study
Medusa notification module (provider abstraction) as design inspiration only.

## Ethiopia notes
SMS is the primary channel (OTP and order updates) through local gateways behind the `NotificationProvider` seam; gateway names, sender-ID registration and delivery reports are open items (X-items). Email reach is lower; push arrives with the mobile apps at Stage B. Message bodies contain no payment identifiers. Marketing needs consent under Proclamation 1321/2024 (docs/ethiopia/DATA_PROTECTION_ET.md).

## Data, events, permissions
Tables: notifications.templates, delivery_log, preferences, consents.
Publishes: notification.sent, notification.failed. Consumes: user.registered, order.approved, line.shipped, delivery.status_changed, delivery.failed, refund.succeeded, case.resolved, invoice.registered.
Permissions: notifications.template.edit, notifications.log.view. Configuration: SMS_PRIMARY_GATEWAY, OTP_MAX_SENDS_PER_NUMBER_PER_HOUR, NOTIFY_QUIET_HOURS_LOCAL. Errors: RATE_LIMIT_EXCEEDED, RESOURCE_NOT_FOUND, STATE_INVALID_TRANSITION, VALIDATION_INVALID_PHONE_ET.
Business rules: BR-PRV-001 (../../product/BUSINESS_RULES.md).
Contracts: [notifications.md](../../api/contracts/notifications.md). Routes tagged with module `notifications` in those files.
Message text: [TEMPLATES.md](TEMPLATES.md) is the catalogue of every template wording, placeholder and consent wording; seed `notifications.templates` from it.

## Requirements
Requirement IDs are `NTF-NNN`. Stage tag shows when to implement. Acceptance criteria are Given/When/Then and become tests first. First drafts: refine at the start of the stage that implements them.

| ID | Stage | Requirement | Acceptance |
|---|---|---|---|
| NTF-001 | [A] | Templates are versioned, typed (TRANSACTIONAL, SECURITY, MARKETING) and validated: placeholders must exist in the event payload. | Given a template referencing {orderNo}, when validated against a payload without it at publish time, then validation fails. |
| NTF-002 | [A] | Sending is event-driven and idempotent by (event id, template, channel); duplicates are suppressed. | Given an order.approved event, when delivered twice for the same template and channel, then one SMS is sent. |
| NTF-003 | [A] | The destination is read from the vault at send time and never stored in the log; the log keeps a keyed hash for support lookups. | Given a sent notification, when the notification log row is inspected, then no phone number appears. |
| NTF-004 | [A] | Provider failover: on gateway failure or timeout the secondary gateway is tried once; outcomes are logged with provider and error class. | Given a configured secondary gateway, when the primary gateway fails, then the secondary is used and logged. |
| NTF-005 | [A] | Delivery states QUEUED, SENT, DELIVERED, FAILED, SUPPRESSED are tracked from provider delivery reports where available, otherwise SENT. | Given a sent notification, when a provider delivery report arrives, then the state updates exactly once. |
| NTF-006 | [A] | Quiet hours (NOTIFY_QUIET_HOURS_LOCAL, East Africa Time) defer TRANSACTIONAL non-urgent and all MARKETING messages; SECURITY messages are exempt. | Given quiet hours in Africa/Addis_Ababa, when a shipment update arrives at 23:30 local, then it is deferred and sent at the end of quiet hours. |
| NTF-007 | [A] | Preferences per channel and category; consents recorded with timestamp, wording version and channel; withdrawal takes effect immediately. | Given a customer who withdraws marketing consent, when a marketing message is queued after withdrawal, then no marketing message is sent. |
| NTF-008 | [A] | Per-recipient and global rate limits protect against abuse and cost spikes; OTP limits come from the identity configuration. | Given a recipient at the rate limit, when another send is attempted, then further sends are SUPPRESSED and counted. |
| NTF-009 | [A] | Message length and encoding are computed (GSM-7 versus Unicode segments); templates warn when Ethiopic text would multiply segments. | Given a template containing Ethiopic characters, when length and encoding are computed, then the Unicode segment count is shown. |
| NTF-010 | [B] | Push notifications through the mobile apps with token management; invalid tokens are removed after provider feedback. | Given an invalid token response, then the token is deleted. |
| NTF-011 | [B] | Email channel with SPF, DKIM and DMARC checks documented in the runbook before enabling. | Given the checks fail, then the channel flag stays off. |

## State machines
See ../../architecture/STATE_MACHINES.md for this module's machines. Transitions not listed are illegal.

## Out of scope for the current stage
Everything tagged with a later stage. Keep the interfaces compatible; do not build it.
