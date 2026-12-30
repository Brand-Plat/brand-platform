# API contracts

These files define, field by field, the routes that [../API_SURFACE.md](../API_SURFACE.md) lists in its "Routes with full contracts" section. Rules for all APIs are in [../API_GUIDELINES.md](../API_GUIDELINES.md); this README adds only what the contract files rely on. If a contract file and a module SPEC disagree, the requirement row in the SPEC wins and the contract file is wrong; fix it in the same change.

| File | Covers |
|---|---|
| [media.md](media.md) | Upload, bulk upload, approval, product-colour media, signed downloads, orphan reports |
| [promotions.md](promotions.md) | Promotions, codes, usage, dry-run evaluation, cart code |
| [risk.md](risk.md) | Signals, rules, versions, dry runs, decisions, review queue, step-up |
| [notifications.md](notifications.md) | Templates, previews, delivery search, preferences, consents, wordings |
| [attribution-and-creator-payouts.md](attribution-and-creator-payouts.md) | Reports, creator codes, contracts, verification, commissions, statements, payouts, withholding |
| [stored-value.md](stored-value.md) | Gift-card cart lines, redemption, staff management, loyalty, corporate cards |
| [returns.md](returns.md) | Staff return queue, decisions and inspections |
| [stage-c.md](stage-c.md) | Reviews, saved items, boards, follows, feed, fit, recommendations, privacy consents |
| [core-customer.md](core-customer.md) | Customer and public routes of Stage 0 and A: sessions, profile, addresses, catalogue reads, cart, checkout, orders, payment status, returns, support, analytics intake |
| [core-staff-1.md](core-staff-1.md) | Staff sessions, staff users, roles, approvals, audit, config, privacy requests, catalogue, pricing, inventory |
| [core-staff-2.md](core-staff-2.md) | Purchasing, parcels, receiving, inspections, orders, refunds, reconciliation, ledger, invoicing |
| [core-ops.md](core-ops.md) | Creators, looks, pages, support cases, search, dashboards, warehouse, delivery, webhooks, health |
| [stage-d-and-e.md](stage-d-and-e.md) | Creator tiers, dashboards, look imports, campaigns, forecasts, archive, stock locations, transfers, sites |

## Field notation
- Names are `camelCase` (ADR-0030): properties, query parameters and path parameters. Enum values are `UPPER_SNAKE_CASE`; event types, permissions and configuration flags keep their own forms. A `Required: no` field may be omitted; unknown fields are rejected on requests and tolerated by clients on responses.
- `id` is a UUIDv7 string (ADR-0012). Product references follow ADR-0028: `productId`, `variantId`, `offerId`; a request never accepts a slug where an id is named.
- `money` is `{ "amountMinor": integer, "currency": "ETB" }`. In `packages/contracts` a request uses `requestMoney`, which refuses an unknown field, or `notNegativeRequestMoney`, `positiveRequestMoney` or `nonZeroRequestMoney` where the data schema of its stage ([Stage 0](../../architecture/DATA_SCHEMA.md), [Stage A](../../architecture/DATA_SCHEMA_STAGE_A.md), [Stages B to E](../../architecture/DATA_SCHEMA_STAGE_B_TO_E.md)) sets that bound; a response uses `money`, which drops it.
- An operation whose auth is `internal network only` carries no signature and is never public: the edge must refuse it, which S-007 builds (docs/security/THREAT_MODEL.md TM-036).
- `timestamp` is ISO 8601 UTC. `enum(...)` values are `UPPER_SNAKE_CASE`.
- `T|null` means the field is always present and may be null.
- `array<object>` rows list their keys in the Rules column; the generated OpenAPI file (`pnpm generate:openapi`) holds the full schema and must match these names.

## Rules shared by every route
1. **Idempotency.** A route marked `Idempotency-Key required` rejects a missing key with `IDEMPOTENCY_KEY_REQUIRED`. Routes that only read, the bulk `:resolve` lookups, the provider and partner webhooks (deduplicated by provider event id, PAY-003) and the analytics intake (deduplicated by event id) carry no key. Routes that only read (including `POST` searches, previews and evaluations that change nothing and write no audit row beyond access logs) carry no key. A `PUT` or `DELETE` that is naturally idempotent may omit it; where the table says required, the key is still required.
2. **Pagination.** List routes take `cursor` and `limit` and return `items` and `nextCursor`. `limit` is a positive integer; one default and one maximum apply to every list route, defined once in `packages/contracts`, and a larger value is rejected with `VALIDATION_FAILED`. The default is 20 and the maximum is 100 (decided, OPEN_QUESTIONS Q-009); a route may state a smaller maximum where rows are large. Paths under `/staff/...` exist only where a customer route has the same noun (`/staff/orders`, `/staff/support-cases`); the permission, not the prefix, protects them.
3. **Errors.** Failures are RFC 9457 problems whose `code` is in [../error-catalogue.yaml](../error-catalogue.yaml). A route lists only the codes specific to it; `AUTH_FORBIDDEN`, `RATE_LIMIT_EXCEEDED`, `IDEMPOTENCY_KEY_REUSED`, `APP_VERSION_UNSUPPORTED` and `SYSTEM_INTERNAL_ERROR` can occur on any route.
4. **Approvals.** A route that returns `stateCode: APPROVAL_REQUIRED` with HTTP 202 created an approval (PRM-003). A second person with the matching approval permission decides it through `POST /approvals/{id}/decisions`; the same person can never decide their own request (`APPROVAL_SELF_NOT_ALLOWED`). The action runs when the approval is granted, idempotently.
5. **Audit.** Every staff route that changes data writes an audit entry (PRM-004). Routes that reveal personal data log the reveal.
6. **Personal data.** No route accepts or returns a phone number, address or national ID in a URL or query string. Responses to staff mask personal fields unless the route's permission says otherwise.
7. **Partial updates.** A `PATCH` changes only the fields it sends. An absent field is unchanged; `null` clears a field only where its type is `T|null`, and is rejected with `VALIDATION_FAILED` elsewhere. An array field is replaced whole, never merged or addressed by position. The request schema lists only the fields that caller may change. A `PATCH` that changes `status` goes through the entity's state machine (../../architecture/STATE_MACHINES.md), and an illegal transition is refused with `STATE_INVALID_TRANSITION` or the module's own transition code. An action with its own rules or effects on money, stock or approvals is a sub-resource the client creates (`/cancellations`, `/decisions`, `/actions`), never a `PATCH`.
8. **Stage.** A route is built in the stage shown. Stage C to E routes are specified here so that Stage 0 to B designs do not block them; they are not built earlier.

## New permissions introduced by these contracts
Permissions already named in module specs are reused wherever they fit (`media.upload`, `media.approve`, `promotions.manage`, `promotions.approve`, `risk.rules.edit`, `risk.review`, `notifications.template.edit`, `notifications.log.view`, `returns.manage`, `returns.inspect`, `creators.manage`, `finance.view`, `finance.payout.approve`, `content.edit`, `inventory.adjust`, `purchasing.manage`, `warehouse.admin`, `attribution.view`, `storedvalue.view`, `storedvalue.adjust`, `storedvalue.void`). The following do not exist elsewhere and are declared in the `Permissions:` line of the owning module's SPEC:

`finance.rules.edit` (attribution), `reviews.moderate` (reviews), `identity.consent.link` (identity), `archive.view` and `archive.restore` (analytics-events), `resilience.view` and `resilience.switchover` (config).

Approvals: a request that returns `APPROVAL_REQUIRED` is decided by a different staff user. The deciding permission is the one the owning module's SPEC names as its approve permission (`promotions.approve`, `finance.payout.approve`, `inventory.writeoff.approve`); where a module names none, the decider is any other staff user who holds the route's own permission. The approval record stores the payload hash, so the executed action is exactly the one requested.

## Error codes added with these contracts
`RESOURCE_NOT_FOUND` (404), `CONFLICT_DUPLICATE` (409), `RISK_DRY_RUN_REQUIRED` (409), `REVIEW_NOT_ELIGIBLE` (422). All other codes already existed.

## Implementing tasks
| Contract file | Tasks |
|---|---|
| media.md | TA-002 (upload, derivatives, approval, downloads), TB-018 (orphan reports) |
| promotions.md | TA-011 (administration, codes, evaluation), TB-006 (segments, limits) |
| risk.md | TA-023 |
| notifications.md | TA-013 |
| attribution-and-creator-payouts.md | TA-020 (contracts), TA-021 (reports, codes), TB-002 (commissions, statements, payouts, withholding), TB-003 (verification) |
| stored-value.md | TB-001, TB-020 (staff management), TE-004 (loyalty), TE-005 (corporate cards) |
| returns.md | TA-016 |
| stage-c.md | TC-001 to TC-006, TE-007 |
| core-customer.md | T0-034 (sessions, OTP), T0-040 and TA-001 (catalogue reads), T0-042 (cart, checkout), T0-043 (payment status), T0-044 (orders), TA-016 (returns), TA-022 (support), TA-024 (analytics intake) |
| core-staff-1.md | T0-034 and TA-025 (staff sessions, privacy), T0-035 (roles, approvals, audit), T0-036 (flags, config), T0-040 and TA-001 (catalogue), TA-009 (pricing), T0-041 and TA-005 (inventory) |
| core-staff-2.md | TA-003 (purchasing), TA-004 (receiving and QC), T0-044 and TA-015 (orders), T0-043, T0-048 and TA-012 (payments, refunds), T0-045 and TA-017 (ledger), T0-046 and TA-018 (invoicing) |
| core-ops.md | TA-020 (creators, looks), TA-019 (content), TA-022 (support), TA-008 (search), TA-024 (dashboards), TA-006 and TA-007 (warehouse), TA-014 (delivery), T0-043 and TA-012 (webhooks) |
| stage-d-and-e.md | TD-001 to TD-005, TE-001 to TE-003, TE-006 |

A route whose requirement is in a task's requirement list is built by that task; the route's contract is part of that task's acceptance, and its contract test (`pnpm test:contract`) compares the generated OpenAPI file with the field tables here.
