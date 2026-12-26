# Error catalogue rules

Source of truth: `error-catalogue.yaml` in this folder. `pnpm generate:errors` produces the constants and TypeScript enums of `packages/errors`. The enums are constant objects with union types, not the `enum` keyword, which Node.js 26 cannot run when it loads TypeScript directly ([Node.js documentation](https://nodejs.org/docs/latest-v26.x/api/typescript.html)). The command fails when a code is listed twice or removed, or when its status or kind differs from the catalogue at the merge base with `main`.

1. A shipped code never changes meaning and is never reused. Add a new code instead; old app versions persist for months.
2. Codes are `SCREAMING_SNAKE_CASE` with a domain prefix.
3. Every entry states HTTP status, whether retrying can help, and the client action.
4. 5xx details are masked in production; the full error goes to GlitchTip with the same `traceId`.
5. **There is no cash-on-delivery fallback anywhere.** Payment failures offer retry or another wallet.

Prefixes: AUTH, VALIDATION, CART, STOCK, PROMO, CHECKOUT, PAYMENT, ORDER, RETURN, REFUND, DELIVERY, STORED_VALUE, FISCAL, PRIVACY, APPROVAL, RISK, RATE_LIMIT, APP_VERSION, IDEMPOTENCY, CONTENT, CREATOR, SYSTEM, RESOURCE, CONFLICT, REVIEW.


## Pending states (kind: pending)
Six catalogue entries (`PAYMENT_PENDING_CONFIRMATION`, `PAYMENT_UNKNOWN_STATE`, `REFUND_PENDING_APPROVAL`, `FISCAL_REGISTRATION_PENDING`, `APPROVAL_REQUIRED`, `RISK_REVIEW_REQUIRED`) describe an accepted request whose outcome is not final. They return HTTP 202 with `application/json` and a `stateCode` field holding the catalogue code, never `application/problem+json`, and are not counted in error-rate SLIs. Clients treat them as a normal waiting state. `pnpm generate:errors` emits them as response types, not as problem types. Added after the check in tools/check_docs.py found the 202 status conflicted with the rule that 4xx/5xx are the only problem responses.
