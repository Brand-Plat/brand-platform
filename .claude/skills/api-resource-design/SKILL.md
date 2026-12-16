---
name: api-resource-design
description: Use when adding or changing an API route, path, resource, request or response field, PATCH body, status-changing action, sub-resource, relationship between resources, or polymorphic resource in packages/contracts or docs/api/contracts; or when naming a field, choosing between a boolean and an enum, or deciding what an absent field means.
---

# API resource design

The API outlives the code behind it. Old Android and iOS apps call it for months, and a shipped field or code can never change meaning. Get the resources right first: what the nouns are, how they relate, and what each method does. Source: Geewax, API Design Patterns, chapters 3 to 9 and 12 to 16.

Our guidelines win. API_GUIDELINES.md (Zalando base, camelCase JSON per ADR-0030) and the contract files decide wherever the book differs: UUIDv7 ids, not the book's Base32 ids; no URL versions; no `:verb` for state changes.

## Names and references

- Resources are nouns from the glossary: `product-colours`, `offers`, `checkout-sessions`, `payment-intents`. Paths are plural kebab-case, fields camelCase, and enum values `UPPER_SNAKE_CASE`. (R-API-001)
- A reference ends in `Id` and holds only the id (`variantId`, `paymentIntentId`). A copy of another resource's data is a snapshot, named and documented as one, like an order line's price or the order's contact snapshot. (R-API-001)
- Don't invent synonyms. A "variant" is a colour and an "offer" is a size (ADR-0028); the name in the API matches the glossary and the database.

## Standard methods mean the same thing everywhere

| Method | Means | Never |
|---|---|---|
| `GET` | Read; safe and repeatable | Changes state or records a view as a side effect (analytics goes through `POST /events`) |
| list `GET` | `items` and `nextCursor` | Returns a bare array |
| `POST` on a collection | Create, return the resource | Silently returns an existing one without saying so |
| `PATCH` | Change only the fields sent | Carry out an action with money, stock or approval effects |
| `DELETE` | Remove the resource, when the contract allows it | Remove a business record (`api-operations`) |

(R-API-002)

**PATCH semantics** (contracts/README.md rule 7). An absent field is unchanged. `null` clears a field only where its type is nullable (`email: string|null`). Arrays are replaced whole and never addressed by index. The request schema holds only fields the caller may change: no `status`, no prices, no owner (`entity-integrity`). (R-API-003)

## Actions are nouns

An action with its own rules, or with effects on money, stock or approvals, becomes a sub-resource the client creates. (R-API-004)
- `POST /orders/{id}/cancellations`, `POST /approvals/{id}/decisions`, `POST /payment-intents/{id}/actions`, `POST /me/phone-changes`.
- It returns the result, or 202 with a pending `stateCode` such as `APPROVAL_REQUIRED` (ERROR_CODES.md).
- Never `PATCH /orders/{id} {status: "CANCELLED"}`: cancelling releases stock and refunds money, so it is `POST /orders/{id}/cancellations`.
- A simple status may change through `PATCH` where the contract says so (a support case's status, disabling a staff user, retiring a size), but the change still goes through the entity's state machine, and an illegal one is refused with `STATE_INVALID_TRANSITION` (contracts/README.md rule 7).
- `:verb` paths exist only for read-only bulk lookups (`POST /offers:resolve`). Don't add a new one that changes state.

## Data types and defaults

- Every optional field states what its absence means. (R-API-005)
- Use a boolean only if a third state can never exist. `isPaid` breaks the day a payment is `UNKNOWN`; `paymentStatus` as an enum doesn't. (R-API-005)
- Nothing like `0`, `""` or `1970-01-01` means "not set". Use absence or `null`. Money is `{ amountMinor, currency }`, times are ISO 8601 UTC, and local dates are `*LocalDate`.

## Relationships

(R-API-006)
- **Singleton sub-resource** for a one-to-one part with its own access rules or change rate: `/me`, `/carts/current`, `/orders/{id}/payment-status`. It is read and updated, never created or deleted.
- **Association resource** for a many-to-many relation with its own data: follows, items saved to a board. It has its own id and its own list.
- **By id across modules.** A response from `orders` carries `paymentIntentId`, not the payment intent embedded, unless the contract defines a read model.

## Polymorphism

Use it only when clients list several kinds together, for example if the feed ever mixed looks and products (today `GET /me/feed` returns looks only, so it is not polymorphic). The kind is an enum, clients tolerate an unknown kind by skipping or showing a fallback, and each kind's fields are optional and documented. (R-API-007)

## By stage

Your stage is the task's `stage`, never later than `CURRENT_STAGE` in docs/STAGES.md. Apply every row up to it. A later row only tells you what to keep compatible; build nothing from it.

| Stage | What applies |
|---|---|
| [0] | Sessions, catalogue reads, carts, checkout sessions, orders, cancellations, payment status, refunds, approvals and their decisions. Every new route follows the naming, method and action rules. Contracts live in `packages/contracts` and OpenAPI is generated and linted with Spectral. |
| [A] | `/me` and addresses (PATCH semantics), creators, looks, returns, support cases, staff catalogue edits as commands, and warehouse scans. The storefront and back office are the first clients. |
| [B] | Mobile apps make every shipped field permanent in practice: design fields as if they can never be removed. Gift cards and store credit as resources with actions (redemptions), payout batches with decisions. |
| [C] | Reviews, votes, follows, boards and the feed. Associations are their own resources. If the feed later mixes kinds, it becomes polymorphic under the rule above. |
| [D] | Creator tiers, campaigns and look imports. An extracted service keeps its module's routes and shapes unchanged. |
| [E] | Stock locations, transfers and sites: new resources, not new meanings on existing fields. |

## Project binding

- Rules and deviations: [API_GUIDELINES.md](../../../docs/api/API_GUIDELINES.md). Route inventory: [API_SURFACE.md](../../../docs/api/API_SURFACE.md). Field-level contracts and shared rules: [contracts/README.md](../../../docs/api/contracts/README.md). A module SPEC wins over a contract file.
- Names: [NAMING_CONVENTIONS.md](../../../docs/architecture/NAMING_CONVENTIONS.md), [GLOSSARY.md](../../../docs/product/GLOSSARY.md), ADR-0028 and ADR-0030. Ids: ADR-0012. Error and pending codes: [ERROR_CODES.md](../../../docs/api/ERROR_CODES.md).
- Changing a shipped field or enum: `schema-evolution`. Two designs for a new contract: `design-it-twice`. Operations on collections: `api-operations`.
