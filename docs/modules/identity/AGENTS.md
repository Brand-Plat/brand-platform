# Identity — module guide for agents

Read ../../STAGES.md first. Implement only requirements tagged with the current stage or earlier.

- Owns tables: identity.customers, devices, sessions, otp_challenges, staff_users, identity_vault.profiles, addresses, order_contacts, staff_profiles; [A] identity.privacy_requests, legal_holds; [C] identity.privacy_consents, consent_link_requests
- Publishes events: user.registered, login.flagged, device.bound, privacy.request_completed, consent.changed
- Consumes events: (none)
- May call (facades only): permissions (roles), notifications (OTP SMS), config
- Business rules: BR-SEC-002..004, BR-PRV-001, BR-PRV-002
- Errors used: AUTH_*, PRIVACY_REQUEST_ON_HOLD, RATE_LIMIT_EXCEEDED, APPROVAL_REQUIRED
- Permissions: support.view_as, support.pii.reveal, admin.staff, identity.consent.link
- Config keys: OTP_*, DEVICE_TRUST_COOLDOWN_HOURS, SESSION_TTL_DAYS, STAFF_SESSION_HOURS, STAFF_LOGIN_MAX_FAILURES, STAFF_LOGIN_LOCK_MINUTES, PRIVACY_PERSONALISATION_DELETE_HOURS

## Invariants
- No personal data outside the vault and encrypted fields
- OTP codes never logged
- Phone numbers normalised before hashing

## Layout
`apps/server/src/modules/identity/{domain,infra,http}` with a public `index.ts` facade. Domain code has no framework, database or cross-module imports (see ../../../AGENTS.md).

## Before coding
Read SPEC.md and TESTS.md here, ../../architecture/STATE_MACHINES.md, ../../architecture/DATA_SCHEMA.md (identity section), ../../ethiopia/README.md. Write the acceptance tests first.
