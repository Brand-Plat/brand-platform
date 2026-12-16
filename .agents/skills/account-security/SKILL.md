---
name: account-security
description: Use when writing or changing OTP challenges, sign-in, sessions, device trust, step-up, phone change, account recovery, staff sign-in or TOTP, permission checks, ownership checks on customer data, "view as customer", session or reset tokens, OTP or recovery codes, password or lookup hashes, or any other cryptography; or when writing a security confirmation, approval screen or security notice.
---

# Account security

Accounts sit where people meet the system, so threats gather there: guessed codes, swapped SIMs, recycled numbers, phished staff, and recovery flows weaker than the front door. Our identity model is phone plus trusted device for customers, and password plus TOTP from allowed networks for staff. Source: Shostack, Threat Modeling: Designing for Security, chapters 13 to 16.

## Don't reveal who has an account

`POST /otp-challenges`, staff sign-in and recovery answer the same way, in about the same time, whether or not the phone number or email exists. A new customer is created only after a correct code. Rate limits apply per number, IP and device before the SMS gateway is called. (R-THREAT-007)

## The account lifecycle is the attack surface

- **Recovery is as strong as sign-in.** (R-THREAT-008)
  - Phone change: OTP to the new number, step-up on a trusted device, a 24-hour cooling period, and a notice to the old number.
  - Staff-assisted recovery: identity checks, an audit entry, sessions revoked, high-risk actions locked for a cooling period.
  - Staff TOTP reset: IDENTITY_AND_SESSIONS.md does not yet define it. Don't invent one; add an open question proposing that a second admin performs it, with an audit entry.
- **Trust lives on the server.** Every sensitive action checks the session's trust there. A `LIMITED` session (new device) cannot change addresses or payout details, and orders above the step-up threshold need a second OTP. Staff actions check permission, network and session age. (R-THREAT-009)
- **Revoke on change.** Revoke sessions when a sign-in factor, device trust or role changes, and when an account is disabled. Revocation takes effect on the next request. (R-THREAT-009)
- **Recycled numbers are expected.** A new owner of a number is a new device: they get no access to saved addresses until step-up.

## Object-level authorisation

The owner always comes from the session, never from the path, the body or a query parameter. Filter by it in the query itself, not after loading. Another customer's order and a missing order get the same 404 (ADR-0013 problem details), so ids can't be probed. Staff reads go through `can(actor, permission, resource)` and mask personal fields unless the role allows reveal. Each reveal is logged. (R-THREAT-010)

## Cryptography: vetted primitives only

(R-THREAT-011)

| Need | Use | Never |
|---|---|---|
| OTP codes, tokens, gift-card codes, ids | The platform CSPRNG (`node:crypto` `randomInt`, `randomBytes`, `randomUUID`; UUIDv7 per ADR-0012) | `Math.random`, timestamps, counters |
| Staff passwords | argon2id (IDN-014) | fast hashes, encryption |
| OTP codes and lookup hashes (`phone_hash`) | keyed HMAC with a key from OpenBao. A lookup key can't simply be rotated: every stored hash would stop matching, so rotation needs a key version and a re-hash plan (not yet in the key inventory, PRIVACY_AND_RETENTION.md; raise an open question before relying on it) | plain SHA-256 of a guessable value |
| Comparing secrets | `crypto.timingSafeEqual` on equal-length buffers | `===` |
| Encrypting personal data | the identity vault's per-customer keys (KeyManager) | a new scheme, a hand-rolled cipher mode |

Ask before adding a cryptographic library.

## Make the secure choice the easy one

(R-THREAT-012)
- **Staff confirmations show the exact effect.** "Refund ETB 4,500.00 to order 2026-000123 (wallet)", not "Are you sure?". An approval screen shows the payload being approved, the same payload whose hash the approval carries.
- **Security notices are specific.** "A new phone signed in to your account. If this wasn't you, …" says what happened and what to do.
- **Warnings are rare.** A warning shown on every action trains people to click through it. If something is always risky, block it or require step-up instead.

## By stage

Your stage is the task's `stage`, never later than `CURRENT_STAGE` in docs/STAGES.md. Apply every row up to it. A later row only tells you what to keep compatible; build nothing from it.

| Stage | What applies |
|---|---|
| [0] | OTP challenges and sessions, device trust and `LIMITED` sessions, staff password plus TOTP with lockout, the permissions facade and maker-checker, ownership filters on every customer route, CSPRNG and HMAC use, and specific approval screens. |
| [A] | Phone change and full recovery flows, "view as customer" (read-only, time-limited, reason code, every reveal logged), warehouse device sessions with remote revocation, staff network allow-lists in production, and customer security notices over SMS. |
| [B] | Mobile tokens in the platform secure store, gift-card code entropy and attempt limits (TM-027), payout-detail changes behind step-up and a cooling period, Fayda for creators and staff only (opaque identifier, never the national ID), and hardware keys for staff if adopted. |
| [C] | Linking an anonymous visit token to an account needs approval and the customer's written request (IDN-012). Reviews are tied to verified purchases, with abuse limits. |
| [D] | Service-to-service identity uses machine credentials with short-lived leases, never user sessions. |

## Project binding

- Identity model, sessions, recovery, permissions, "view as customer" and machine identities: [IDENTITY_AND_SESSIONS.md](../../../docs/architecture/IDENTITY_AND_SESSIONS.md). The `identity` and `permissions` module specs are founder-owned; auth changes need a human (AGENTS.md).
- Threat rows TM-006 to TM-011, TM-027, TM-032 and TM-033: [THREAT_MODEL.md](../../../docs/security/THREAT_MODEL.md). Their tests: [SECURITY_TESTING.md](../../../docs/security/SECURITY_TESTING.md) §3.
- Keys and the vault: [PRIVACY_AND_RETENTION.md](../../../docs/security/PRIVACY_AND_RETENTION.md) and ADR-0008. OTP and session configuration: [CONFIG_CATALOGUE.md](../../../docs/product/CONFIG_CATALOGUE.md).
- Holding secrets and codes in code: `sensitive-data`. Validating identifiers: `domain-primitives`.
