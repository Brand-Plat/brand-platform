# API guidelines

Base: Zalando's published RESTful API and event guidelines (adopted deliberately; they are public). Reference projects inform domain behaviour, not API style. Contracts live in `packages/contracts` (Zod v4); OpenAPI 3.1 is generated, committed and linted with Spectral in CI.

## Adopted from Zalando
The naming of JSON properties is the one place we deliberately differ from the Zalando text (it uses snake_case): [ADR-0030](../adr/0030-naming-conventions-camelcase-json-snake-case-database.md) adopts camelCase because every consumer is our own TypeScript client.
- API first; the OpenAPI document is the contract.
- JSON; objects at the top level (never bare arrays).
- Paths: kebab-case, plural resource names, no verbs, no trailing slash. Properties, query parameters and path parameters: camelCase (ADR-0030). Header names: Hyphenated-Pascal-Case. Every route sits under the `/api` gateway prefix; there is no version segment.
- Cursor-based pagination (`cursor`, `limit`; response `items` and `nextCursor`).
- Problem responses: RFC 9457 (`application/problem+json`).
- Compatible evolution only: add optional fields and new endpoints; never remove, rename or re-meaning a field, enum value or code. Clients must tolerate unknown fields and unknown enum values.
- **No URL versioning.** If a break is unavoidable, introduce a media-type version and record an ADR.
- Events: unique event id, type, timestamp, entity id, schema version; additive evolution; consumers are idempotent.

## Our rules and deliberate deviations
| Topic | Rule |
|---|---|
| Idempotency | Zalando treats `Idempotency-Key` as optional; we make it **required** on every state-changing `POST`, `PUT` and `PATCH` that is not naturally idempotent (excluding read-only `POST` queries/previews, provider/partner webhooks deduplicated by provider event id per `PAY-003`, and analytics intake deduplicated by event id; aligned with [SECURITY_COMPLIANCE.md](../security/SECURITY_COMPLIANCE.md)). Client-generated UUID; missing required key → `IDEMPOTENCY_KEY_REQUIRED`; server stores key + payload hash + response for 24 h; same key with a different payload → 409 `IDEMPOTENCY_KEY_REUSED` |
| Money | `{ "amountMinor": 450000, "currency": "ETB" }`; integers only |
| Dates and times | ISO 8601 strings in UTC (`2026-11-26T10:00:00Z`); local dates only as `YYYY-MM-DD` fields named `*LocalDate` |
| Enums | `UPPER_SNAKE_CASE` values |
| Identifiers | UUIDv7 strings; human numbers are separate fields |
| Phone | E.164 `+251[79]\d{8}` canonical form; accept 09, 07 and +251 on input |
| Pins | `{ "lat": 9.0, "lng": 38.7 }` inside Ethiopia's bounding box (lat 3–15, lng 33–48) |
| Client version | `App-Version` (semver `MAJOR.MINOR.PATCH`) and `App-Platform` (`ANDROID` or `IOS`) request headers on app calls; below the per-platform minimum (`APP_MIN_VERSION_ANDROID` / `APP_MIN_VERSION_IOS`) → 426 problem `APP_VERSION_UNSUPPORTED` (ADR-0034) |
| Tracing | Every response carries `Trace-Id`; problems include `traceId` |
| Auth | Cookies for web (same-origin, CSRF protected); bearer tokens for apps in secure storage |
| Rate limits | `RateLimit-*` headers; 429 problem `RATE_LIMIT_EXCEEDED` with retry hint |
| Validation errors | 422, `code: VALIDATION_FAILED`, `errors: [{ field, code, detail }]` |
| Page weight | Responses for list screens are paginated, compressed, and exclude unused fields; image URLs return sizes suited to the client |
| Personal data | Never in URLs or query strings; no PII in error `detail` |
| Webhooks in | Separate path prefix per provider; signature or lookup verification; no business logic in the handler beyond verification and enqueue |

## Problem details shape
```json
{
  "type": "urn:<brand>:problem:stock-insufficient",
  "title": "Stock insufficient",
  "status": 409,
  "code": "STOCK_INSUFFICIENT",
  "detail": "Size 42 is no longer available in the requested quantity.",
  "traceId": "a1b2c3...",
  "errors": [ { "field": "lines[0].quantity", "code": "STOCK_INSUFFICIENT", "detail": "Only 1 left" } ]
}
```
`problem` in `packages/errors` builds this body. `type` is a stable identifier (not necessarily dereferenceable). `type` and `title` are derived from the code, so both are the same for every occurrence. Clients branch on `code`, never on `detail`.

## Process
Contract change → update Zod schema → regenerate OpenAPI and clients → contract tests → Spectral lint → merge. Breaking-change detection (`pnpm generate:openapi`, G-019) runs in CI against the document at the merge base with `origin/main`, which stands in for the last released contract while there is no release.
