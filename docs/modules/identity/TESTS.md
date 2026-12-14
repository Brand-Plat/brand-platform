# Identity — tests that must pass

Written before implementation. Categories follow ../../testing/TESTING_GUIDE.md.

| Type | What |
|---|---|
| unit | Phone normalisation vectors; code hashing |
| integration | Vault encryption round trip; crypto-shred |
| security | Rate limits; session revocation; new-device restrictions; no personal data in logs |
| replay | Duplicate OTP submit |

## Per-requirement tests
Every requirement ID in SPEC.md has at least one test named `IDN-NNN` in its title so the traceability check can find it.

| Requirement | Type | Test title |
|---|---|---|
| IDN-001 | integration | `IDN-001: valid OTP code issues session and consumes challenge` |
| IDN-002 | integration | `IDN-002: sixth OTP send in an hour is refused with AUTH_OTP_RATE_LIMITED before gateway` |
| IDN-003 | security | `IDN-003: erased customer key prevents vault decryption while preserving ledger rows` |
| IDN-004 | security | `IDN-004: new device LIMITED session blocks address change until step-up` |
| IDN-005 | security | `IDN-005: revoked session token is rejected with AUTH_TOKEN_REVOKED` |
| IDN-006 | integration | `IDN-006: phone number change starts 24-hour cooling period on risky actions` |
| IDN-007 | integration | `IDN-007: legal hold blocks privacy erasure with PRIVACY_REQUEST_ON_HOLD` |
| IDN-008 | security | `IDN-008: staff login from non-allowed network is denied` |
| IDN-009 | integration | `IDN-009: SIM-swap recovery revokes sessions and starts cooling period` |
| IDN-014 | security | `IDN-014: staff login requires password plus authenticator code and locks after five failures` |

## Invariants (property or database level)
- No personal data outside the vault and encrypted fields
- OTP codes never logged
- Phone numbers normalised before hashing

## Stage C to E test plan

Written before implementation. Every test title starts with the requirement id so `pnpm check:trace` finds it.

| Requirement | Type | Test title |
|---|---|---|
| IDN-011 | integration | `IDN-011: grant then withdraw keeps both rows and reports withdrawn` |
| IDN-011 | unit | `IDN-011: default state for a new customer is not granted` |
| IDN-011 | contract | `IDN-011: PUT /me/privacy-consents/{purpose} rejects an unknown purpose with VALIDATION_FAILED` |
| IDN-012 | integration | `IDN-012: link exists only after approval is granted` |
| IDN-012 | unit | `IDN-012: missing request reference is rejected` |
| IDN-012 | integration | `IDN-012: approver equal to requester is refused with APPROVAL_SELF_NOT_ALLOWED` |
| IDN-013 | integration | `IDN-013: withdrawal deletes the recommendation profile within the configured hours` |
| IDN-013 | integration | `IDN-013: erasure removes saved items, boards, follows and fit feedback` |
| IDN-013 | integration | `IDN-013: erasure keeps reviews but removes the author link and display name` |
| IDN-013 | property | `IDN-013: no table in the erasure list keeps a customer id after completion` |
