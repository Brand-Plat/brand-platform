---
name: error-design
description: Use when adding or changing an error, exception, thrown value, Result type, error code, try/catch, fallback or default value, validation branch or special-case path, or when deciding whether a failure should be handled, hidden, retried or reported to the caller.
---

# Error design

Every error path is code that runs rarely, is tested least and is where most serious failures hide. The fewest places that must handle an error, the better. That never means hiding a failure someone needs to see. Source: Ousterhout chapter 10.

## Work through it in this order

1. **Define it out of existence.** Is there a meaning under which this case is normal? Releasing a reservation that was already released succeeds and does nothing. Removing an item that is not in the bag leaves the bag as it is. A page past the end returns an empty page. A range is clamped to what exists. The caller then has nothing to handle. (R-DESIGN-007) These are patterns, not rules: the module's SPEC.md decides the semantics. If it is silent, add an open question rather than choosing.
2. **Mask it low down.** If the module can recover fully, recover inside it, for example a retry of an idempotent read. Do it only when the caller loses nothing by not knowing.
3. **Aggregate.** Let errors propagate to one boundary that does something useful with them. That boundary is the HTTP handler, the job runner or the webhook consumer: it maps them to catalogue codes. Do not catch, log and re-wrap the same error in every function on the way. (R-DESIGN-009)
4. **Fail fast on bugs.** A broken invariant, an impossible state or missing config at startup is a programming error. Throw, stop, and let monitoring see it; do not invent a recovery path.
5. **Only then add an explicit error,** and make it the caller's to handle.

## Never hide these

Masking is wrong when the information is needed outside the module. (R-DESIGN-008) In this shop that is always the case for:

- Payment outcomes: failed, pending, unknown. An unknown state is reconciled, never assumed. There is no cash-on-delivery fallback anywhere.
- Ledger postings, stored value, refunds and fiscal registration.
- Stock: a reservation that cannot be met is `STOCK_*`, never a silent partial.
- Delivery status and any call to an outside provider whose effect you cannot see.
- Anything the customer must act on, and anything a reconciliation job must find.

A `catch {}` with an empty body, a `?? 0` on money, or a fallback that reports success the system cannot confirm is a defect in these areas.

## Errors that cross the API

- A code in the error catalogue is a contract: a shipped code never changes meaning and is never reused; add a new one.
- Defining away an internal case is design. Removing or redefining a published code is a breaking change and needs an ADR.
- Pending outcomes (`PAYMENT_PENDING_CONFIRMATION` and the rest) are states, returned as 202 with `stateCode`, not errors.
- Error messages, logs and problem details never carry personal data.

## Red flags

An empty catch · A boolean or `null` return that callers must remember to check · The same try/catch in many callers · An error type for a case the caller cannot do anything about · A fallback that hides money, stock or fiscal state.

## By stage

Your stage is the task's `stage`, never later than `CURRENT_STAGE` in docs/STAGES.md. Apply every row up to it. A later row only tells you what to keep compatible; build nothing from it.

| Stage | What applies |
|---|---|
| [0] | Catalogue codes, pending states and the payment unknown state. |
| [A] | Live adapters map each provider's failures to catalogue codes inside the adapter. Degradation modes (search, Redis, fiscal or courier down) are designed behaviours, not errors. |
| [B] | An open circuit routes to the second provider or offers retry or another method, never cash. Automated refunds keep `MANUAL_REQUIRED` explicit. Old apps receive `APP_VERSION_UNSUPPORTED`. |
| [C] | New modules add codes under their own prefix (for example `REVIEW`). Consent refusals are explicit outcomes, never silent drops. |

## Project binding

- Catalogue rules and pending states: [ERROR_CODES.md](../../../docs/api/ERROR_CODES.md). The codes themselves are in [error-catalogue.yaml](../../../docs/api/error-catalogue.yaml), which is founder-owned. To add a code, follow [adding-an-api-operation-or-error.md](../../../docs/guides/adding-an-api-operation-or-error.md).
- Problem responses (RFC 9457) and status mapping: [API_GUIDELINES.md](../../../docs/api/API_GUIDELINES.md).
- Every external effect is idempotent and reconcilable, which is what makes "define it out of existence" safe for repeats: [ARCHITECTURE.md](../../../docs/architecture/ARCHITECTURE.md) "Principles". Retries, sagas and compensation: [CONSISTENCY_AND_SAGAS.md](../../../docs/architecture/CONSISTENCY_AND_SAGAS.md). Payment states: [PAYMENTS_AND_LEDGER.md](../../../docs/architecture/PAYMENTS_AND_LEDGER.md).
- Illegal state transitions are refused and tested, never ignored: [STATE_MACHINES.md](../../../docs/architecture/STATE_MACHINES.md).
- Payment, ledger, tax, stored value and fiscal changes need a human before you continue (AGENTS.md).
- Test every error path you keep with `unit-test-design`; one you defined away needs a test of the normal result.
