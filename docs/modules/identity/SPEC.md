# Identity — specification

## Purpose
Customer and staff identity: phone OTP, devices, sessions, vault with per-customer keys, privacy requests.

## Source of knowledge and reference study
Saleor (authentication concepts); original vault and crypto-shredding design.

## Ethiopia notes
Phone-number identity with SIM-swap and recycled-number handling; +251 normalisation; Fayda not used for customers; personal data stays in Ethiopia.

## Data, events, permissions
Tables: identity.customers, devices, sessions, otp_challenges, staff_users, identity_vault.profiles, addresses, order_contacts, staff_profiles; [A] identity.privacy_requests, legal_holds; [C] identity.privacy_consents, consent_link_requests.
Publishes: user.registered, login.flagged, device.bound, privacy.request_completed; [C] consent.changed. Consumes: (none).
Permissions: support.view_as, support.pii.reveal, admin.staff, identity.consent.link. Configuration: OTP_*, DEVICE_TRUST_COOLDOWN_HOURS, SESSION_TTL_DAYS, STAFF_SESSION_HOURS, STAFF_LOGIN_MAX_FAILURES, STAFF_LOGIN_LOCK_MINUTES, PRIVACY_PERSONALISATION_DELETE_HOURS. Errors: AUTH_*, PRIVACY_REQUEST_ON_HOLD, RATE_LIMIT_EXCEEDED, APPROVAL_REQUIRED.
Business rules: BR-SEC-002..004, BR-PRV-001, BR-PRV-002 (../../product/BUSINESS_RULES.md).
Contracts: [stage-c.md](../../api/contracts/stage-c.md). Routes tagged with module `identity` in those files.

## Requirements
Requirement IDs are `IDN-NNN`. Stage tag shows when to implement. Acceptance criteria are Given/When/Then and become tests first.

| ID | Stage | Requirement | Acceptance |
|---|---|---|---|
| IDN-001 | [0] | OTP challenge and session issuance per IDENTITY_AND_SESSIONS.md. | Given an active OTP challenge, when a valid code is submitted, then a session is issued and the challenge is consumed. |
| IDN-002 | [0] | OTP sends are rate-limited per number, device and network with daily caps and alerts; a send is refused before the gateway is called. | Given five OTP requests in an hour, when the sixth request arrives, then AUTH_OTP_RATE_LIMITED and no SMS cost. |
| IDN-003 | [0] | Customers and vault profiles store identity fields encrypted with a per-customer key; lookup by keyed hash of the phone. | Given an encrypted customer profile and ledger rows, when the customer key is erased, then decryption fails and ledger rows remain. |
| IDN-004 | [0] | New devices get a LIMITED session until step-up. | Given a new device, when changing an address, then AUTH_DEVICE_VERIFICATION_REQUIRED. |
| IDN-005 | [0] | Sessions can be revoked; revocation is checked on every request; privileged actions are audited. | Given a revoked session token, when a protected endpoint is called, then AUTH_TOKEN_REVOKED. |
| IDN-006 | [A] | Address book in the vault; phone change with cooling period and old-number notification. | Given a verified customer account, when the phone number is changed, then a 24-hour cooling period applies to risky actions. |
| IDN-007 | [A] | Privacy requests: access export, erasure via key destruction, legal holds. | Given a customer under a legal hold, when privacy erasure is requested, then PRIVACY_REQUEST_ON_HOLD. |
| IDN-008 | [A] | Staff accounts with authenticator-app MFA and back-office network restriction. | Given a staff user, when login is attempted from a non-allowed network, then access is denied. |
| IDN-009 | [A] | Recovery flows for lost phones and suspected SIM swaps with staff-assisted verification, audited. | Given a staff-assisted recovery request, when recovery completes, then sessions are revoked and a cooling period starts. |
| IDN-014 | [0] | Staff sign in with work email and password (argon2id) and then an authenticator-app code; no session exists before both pass; five consecutive failures lock the account for STAFF_LOGIN_LOCK_MINUTES; sessions last STAFF_SESSION_HOURS; invitations let a new staff member set a password and enrol the authenticator once. Network restriction and recovery are IDN-008 and IDN-009 at Stage A. | Given a staff account, when a correct password and a wrong authenticator code are submitted, then no session is issued; given an unlocked staff account, when five wrong passwords are submitted, then the account is locked and a correct password still fails until the lock ends. |
| IDN-010 | [B] | IdentityVerification seam for creators and staff (Fayda); never stores the national ID number. | Given a verification result, then only the opaque identifier is stored. |
| IDN-011 | [C] | Privacy consents ANALYTICS and PERSONALISATION are stored per customer with purpose, wording version, grant time and withdrawal time; the default is not granted and marketing consents stay in notifications (NTF-007). | Given a new customer, then both purposes read as not granted; given a grant then a withdrawal, then both entries remain and the current state is withdrawn. |
| IDN-012 | [C] | Consent-linking tooling lets staff link a pre-sign-in anonymous visit token (stored only as a hash) to an account when the customer asked for it in writing; it needs approval, writes an audit entry and is never done automatically. | Given no written-request reference, then VALIDATION_FAILED; given an undecided approval, then no link exists; given the approval granted, then the link and an audit entry exist. |
| IDN-013 | [C] | Withdrawing PERSONALISATION consent deletes derived personalisation data within PRIVACY_PERSONALISATION_DELETE_HOURS; a privacy erasure (IDN-007) also removes saved items, boards, follows and fit feedback and anonymises reviews. | Given a withdrawal, when the deletion job has run, then no recommendation profile row remains for the customer; given an erasure, then the customer's reviews remain without any author link. |

## State machines
See ../../architecture/STATE_MACHINES.md for this module's machines. Transitions not listed are illegal.

## Out of scope for the current stage
Everything tagged with a later stage. Keep the interfaces compatible; do not build it.
