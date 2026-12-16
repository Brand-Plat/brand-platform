---
name: sensitive-data
description: Use when a value that is personal data or a secret (phone number, name, address, pin, device id, OTP, token, password, payment reference, gift-card code, key) is logged, put in an error, event or trace, stored, returned or sent to another service, provider or job; or when adding a secret to configuration or an environment variable.
---

# Sensitive data

Personal data rarely leaks through the front door. It leaks through a log line that printed the whole request, an error that echoed the input, an event that carried the customer object, or a config file baked into an image. Design the types so that leaking takes effort. Source: Deogun, Johnsson and Sawano, Secure by Design, chapters 5, 9, 10, 12 and 13.

## Make leaking hard

- **Masking types.** Hold a phone number, address, OTP code, token or key in a type whose `toString`, `toJSON` and Node's inspect print a mask (`+2519••••••12`, `[secret]`). Read the raw value with an explicit method (`revealForSms()`), and use it in as few places as possible. (R-SEC-009)
- **Read-once secrets.** An OTP code, a session token in transit, a provider secret: the value can be read once, and a second read throws. That turns an accidental second use into a visible bug. (R-SEC-009)
- **Explicit log fields.** A log line, event or error is built from named fields: `{ orderId, intentId, status }`. Never pass `order`, `req.body`, a row or `err.cause` from a provider. A field added to the object later must not appear in the log by itself. (R-SEC-010)
- **Never log unchecked input.** Raw user input in a log can attack whoever reads it later: log injection, or an injection into the log viewer. Log the validated primitive or a length and hash. (R-SEC-010)

## Errors

- A client gets a catalogue code, a safe message and a trace id. Never the input it sent, a stack trace, SQL, provider responses or personal data. 5xx details stay in GlitchTip, scrubbed. (R-SEC-011)
- Expected business outcomes (`STOCK_INSUFFICIENT`, `PAYMENT_PENDING_CONFIRMATION`) are results the code returns. Technical failures are exceptions. Keeping them apart stops a business rejection from being logged as a crash with the whole context attached (`error-design`). (R-SEC-011)

## Configuration and secrets

- Every configuration value is parsed and validated at startup. A missing or invalid value stops the process with a message naming the key, never the value. (R-SEC-012)
- Secrets come from OpenBao at runtime. They are never in the repository, the image, a resource file or `.env.example`, which holds placeholders only. (R-SEC-012)
- Rotate, repave, repair: rotate secrets on a schedule and on suspicion (a key behind a stored lookup hash, such as the phone HMAC, needs a key version and re-hash plan first), rebuild hosts from images, and never fix a running host by hand. (R-SEC-013)

## Across boundaries

- Events, jobs, analytics and traces carry pseudonymous ids (`customer_ref`, `device_hash`), never direct identifiers (DATA_CONVENTIONS.md, EVENTS.md).
- Providers receive only what the call needs. The SMS provider gets the number and the message. Never put personal data in URLs or query strings.
- Data sent to another service carries only what the receiver needs; trace ids cross, personal data does not. (R-SEC-014)

## By stage

Your stage is the task's `stage`, never later than `CURRENT_STAGE` in docs/STAGES.md. Apply every row up to it. A later row only tells you what to keep compatible; build nothing from it.

| Stage | What applies |
|---|---|
| [0] | Identity vault and per-customer keys, pseudonymous ids in orders, payments, ledger, events and logs. OTP codes as keyed hashes, never logged. The central log scrubber with tests. Masking types for phone, address and tokens. Startup config validation. Secrets in OpenBao, and staging on synthetic data only. |
| [A] | Production begins. Retention jobs and the erasure workflow (erasure is key destruction plus purging plaintext copies from search, caches and exports). Support "view as customer" masks fields and logs every reveal. The public config endpoint returns only non-secret values (CFG-004). Rotation procedures and the secrets drill before launch (R-SEC-013). |
| [B] | Payout details behind step-up, gift-card codes hashed and shown once, Fayda identifiers for creators and staff only (opaque, Restricted). Mobile tokens in the platform secure store; push messages content-free. |
| [C] | Consent records gate analytics and recommendations. The columnar store and change data capture carry pseudonymous data only. |
| [D] | Extracted services exchange the minimum, classified (R-SEC-014). Tracing crosses services, personal data does not. |
| [E] | An optional offshore public tier holds public data only, with no personal data and no account endpoints (CFG-007), and needs counsel sign-off. |

## Project binding

- Classification, residency, logging and secrets rules: [SECURITY_COMPLIANCE.md](../../../docs/security/SECURITY_COMPLIANCE.md). Vault, keys, retention and erasure: [PRIVACY_AND_RETENTION.md](../../../docs/security/PRIVACY_AND_RETENTION.md). Both are founder-owned.
- Log fields and labels: [OBSERVABILITY.md](../../../docs/architecture/OBSERVABILITY.md) and ADR-0017. Column tags `PII:<class>`: [DATA_CONVENTIONS.md](../../../docs/architecture/DATA_CONVENTIONS.md).
- OTP, sessions and devices: [IDENTITY_AND_SESSIONS.md](../../../docs/architecture/IDENTITY_AND_SESSIONS.md). Secret custody: ADR-0008. Error masking: [ERROR_CODES.md](../../../docs/api/ERROR_CODES.md).
- Agents never use real customer data, never see production secrets, and never paste personal data into prompts or tools (SECURITY_COMPLIANCE.md §11, AGENTS.md).
