---
name: domain-primitives
description: Use when a function, facade, command or contract takes or returns money, a phone number, a quantity, an id, a code, a slug, a size label, an address field or another domain value; when parsing or validating input at an API, webhook, job, file import or scan boundary; when writing a regular expression for input; or when two parameters share a type.
---

# Domain primitives

Many security bugs are domain bugs: a negative quantity, an order id passed where a line id belongs, a 10 MB "phone number" fed to a regular expression. A domain primitive makes the invalid value impossible to hold. Once it exists, every function that receives one can trust it. Source: Deogun, Johnsson and Sawano, Secure by Design, chapters 4, 5 and 12.

## What a domain primitive is

A small, immutable type for one domain concept. It can only be created through a function that validates it, and it carries the operations that make sense for it. (R-SEC-001)

- `Money` (santim and currency, arithmetic through `packages/domain-et`), `Quantity` (a positive integer up to the hard ceiling), `PhoneNumber` (E.164 `+251[79]\d{8}`, accepting 09, 07 and +251 on input), `OfferId`, `OrderId`, `OrderLineId`, `DeliveryCode`, `Slug`, `SizeLabel`.
- Each kind of id is its own type. An `OrderId` is not assignable to an `OrderLineId`, even though both are UUIDv7 strings.
- It covers the whole concept. `Money` always carries its currency; a quantity knows its limits. It is never half of one.

In domain code (plain TypeScript, ADR-0054), write it as a class with a private constructor and a static `parse` that returns a result, or a branded type created only by its parse function. At the contract edge, Zod's `.brand()` gives the same compile-time protection. It does nothing at runtime, so the parse function is still what validates.

## Validate in order, at the edge

Check from cheapest to most expensive, and stop at the first failure. (R-SEC-002)

1. **Origin:** is this from a caller allowed to send it (authenticated session, signed webhook, known device)?
2. **Size:** is the length or byte size within the limit? Check this before any regular expression, so a crafted input cannot make it backtrack for seconds.
3. **Lexical content:** are the characters allowed? Allow-lists must accept Ethiopic script in free-text fields such as names, landmarks and notes ([ADDRESSING_ET.md](../../../docs/ethiopia/ADDRESSING_ET.md)).
4. **Syntax:** does it parse (E.164, UUID, ISO date)?
5. **Semantics:** does it make sense here (the offer exists, the order belongs to this customer)? This often needs the database, so it comes last.

Then convert to the domain primitive. Everything inside the boundary uses the primitive, never the raw string.

## Rules that follow

- **No swappable parameters.** `refund(orderId: string, lineId: string, amount: number, fee: number)` invites a silent swap. Use distinct primitive types, or one named command object. (R-SEC-003)
- **Fail fast, never repair.** Reject invalid input with `VALIDATION_FAILED`. Do not trim, truncate, clamp or guess, except for a normalisation the spec defines (phone `09…` to `+251…`). (R-SEC-004)
- **Don't repeat knowledge.** The rule for a valid phone number lives in `PhoneNumber` only, not again in a controller, a form and a job. Two pieces of code that merely look alike are not repetition. (Deogun ch. 12, on DRY)
- **Test it hard.** Normal, boundary, invalid and extreme input, including valid Ethiopic text (`security-tests`). (R-SEC-015)

## By stage

Your stage is the task's `stage`, never later than `CURRENT_STAGE` in docs/STAGES.md. Apply every row up to it. A later row only tells you what to keep compatible; build nothing from it.

| Stage | What applies |
|---|---|
| [0] | `Money`, `Quantity`, `PhoneNumber` and the id types for the walking skeleton. Validation order at the API (Zod in `packages/contracts`), at webhooks (signature first) and at the job boundary. Phone normalisation vectors from ADDRESSING_ET.md. |
| [A] | Addresses and pins (bounding box, area name), delivery codes, warehouse scan payloads from devices, return grades, search queries (size-limited before normalisation) and staff bulk imports. Each import row is validated in the same order, and a bad row is reported, never repaired. |
| [B] | Gift-card codes (hashed, shown once), store-credit amounts, payout details behind step-up, second-provider webhook payloads, and mobile app input. |
| [C] | Review text, fit feedback and follow targets: user-generated content, size-limited with Ethiopic allowed, and encoded on output. |
| [D] | Domain primitives become the types of service contracts. An extracted service validates again at its own edge; it does not trust the caller. |

## Project binding

- Input validated by Zod at the edge: [SECURITY_COMPLIANCE.md](../../../docs/security/SECURITY_COMPLIANCE.md) §4. Contracts: ADR-0055 and [contracts/README.md](../../../docs/api/contracts/README.md).
- Money rules and the only place VAT is computed: [DATA_CONVENTIONS.md](../../../docs/architecture/DATA_CONVENTIONS.md) and `packages/domain-et` (founder-owned). Quantity ceiling: ADR-0037.
- Phone format and normalisation, address fields: [ADDRESSING_ET.md](../../../docs/ethiopia/ADDRESSING_ET.md). Identifier types: ADR-0012 and ADR-0028.
- Domain code stays framework-free (ADR-0054): no Fastify, Kysely or other framework imports. Ask before relying on another library in `domain`.
- How values relate to tests: `testable-design` (value objects) and `unit-test-design`.
