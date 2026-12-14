# Identity, sessions and permissions

## Customer identity [0]
Identity is **phone number + trusted device**. The phone number alone is not trusted for sensitive actions because operators can recycle numbers and SIM swaps happen.

### Login flow
1. `POST /otp-challenges` with phone (normalised +251). Rate limits: per number (`OTP_MAX_SENDS_PER_NUMBER_PER_HOUR`, default 5), per IP (`..._PER_IP_...`, default 20), per device, daily cap, global spike alert. SMS costs money, so a send is refused before the gateway is called.
2. Code: six digits, 5-minute expiry, five attempts, stored as a keyed hash, never logged.
3. `POST /sessions` with challenge id, code, device descriptor. Success: lookup by `phone_hash`; create the customer if new; create or update the device; issue a session.
4. New device for an existing customer: login succeeds but marks the session `LIMITED` (no address change, no payout details, orders above the step-up threshold need a second OTP) until the device passes step-up (second OTP after a cooling period configured by `DEVICE_TRUST_COOLDOWN_HOURS`).
5. Web sessions use secure, HTTP-only, same-site cookies plus CSRF tokens; apps use a bearer token in the platform secure store. Session TTL `SESSION_TTL_DAYS`; revocation list checked on each request.

### Risk and recovery [0 basic, A full]
| Situation | Handling |
|---|---|
| Phone number change | OTP to the new number plus step-up on a trusted device; 24-hour cooling period; notification to the old number |
| Lost phone or SIM swap suspected | Staff-assisted recovery with identity checks, audited; sessions revoked; account locked for high-risk actions for a cooling period |
| Recycled number (new owner logs in) | Treated as a new device; no access to saved addresses until step-up; because history is tied to the account, support can detach a number on evidence |
| OTP abuse | Per-number and per-IP limits, progressive delays, challenge invalidation, alerts |
| Credential-stuffing style bots | Edge rate limits, challenge pages on repeated failures |

### What identity stores
`identity.customers` (pseudonymous id and status) and `identity_vault.profiles` (encrypted phone, optional name and email, per-customer data key). Orders, payments and the ledger carry only the customer id. See ../security/PRIVACY_AND_RETENTION.md.

## Staff identity [0]
Accounts in `identity.staff_users`; authenticator-app TOTP required (hardware keys supported later); no SMS-only second factor; sessions short (8 hours); back-office reachable only from `BACKOFFICE_ALLOWED_CIDRS` (VPN or fixed office addresses); separate admin and daily accounts; no shared accounts; every login and privileged action audited.

## Permissions [0]
- Model: roles → permissions (strings like `orders.refund.request`, `orders.refund.approve`, `inventory.adjust`, `inventory.writeoff.approve`, `catalogue.activate`, `creators.look.publish`, `finance.payout.approve`, `support.view_as`), staff-role assignments with optional scope (`{ "locationIds": [...] }`).
- Seed roles (editable data): OWNER, ADMIN, FINANCE, CATALOGUE_EDITOR, MERCHANDISER, CREATOR_MANAGER, WAREHOUSE_SUPERVISOR, PICKER_PACKER, RECEIVER_QC, SUPPORT_AGENT, SUPPORT_LEAD.
- Evaluation: a single `can(actor, permission, resource?)` function in the permissions module facade; controllers declare required permissions via metadata; domain commands re-check for sensitive operations.
- **Maker-checker** via `permissions.approvals`: the maker creates an approval carrying the payload and its hash; a different staff member with the approve permission decides; execution verifies the payload hash and runs idempotently. Required for: manual refunds, refunds above `REFUND_APPROVAL_THRESHOLD_MINOR`, stock write-offs, large adjustments (`STOCK_ADJUST_APPROVAL_QTY`), price changes below landed cost, role changes, payout batches [B], commission adjustments [B], privacy-erasure execution [A].
- Every grant change and every approval writes an audit row.

## Support "view as customer" [A]
Read-only by default; reason code and case id required; time-limited (default 15 minutes); the session shows a banner; every page view of personal data is logged; personal fields are masked unless the agent's role allows revealing, and each reveal is logged.

## Machine identities [0]
Service accounts for the worker and for provider webhooks do not use user sessions. Provider callbacks are authenticated by signature or lookup, never by IP allow-list alone. Secrets come from OpenBao with short-lived leases where supported.

## Fayda [B, creators and staff only]
`IdentityVerification` interface. Never stores the national ID number; stores the opaque identifier returned by the authentication. Not used for customers.

## Tests
OTP rate-limit enforcement; code expiry and attempt limits; new-device limited session; phone-change cooling period; session revocation; maker cannot approve own approval (database check and domain check); permission denial paths; view-as logging; staff MFA enforcement; no personal data in logs.
