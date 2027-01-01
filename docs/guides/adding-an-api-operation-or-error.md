# How to add an API operation or error

- **Status:** Current
- **Stage:** `[0]`
- **Owner:** Repository owner
- **Effective date:** 2026-12-04
- **Last reviewed:** 2026-12-04
- **Next review:** 2027-03-04
- **Parent tasks:** `T0-012`, `T0-021`, `T0-022`, `T0-030`, `T0-171`, `T0-173`

This guide explains how to add a new REST API operation or error code while keeping route contracts, error catalogues, naming rules, and permissions synchronized.

## Contents

- [Prerequisites](#prerequisites)
- [Steps](#steps)
- [Verification](#verification)
- [Rollback and fix guidance](#rollback-and-fix-guidance)
- [Canonical sources](#canonical-sources)

## Prerequisites

- An approved task ID in [`docs/product/TASKS.md`](../product/TASKS.md) and requirement ID in the owning module's `SPEC.md`.
- Read [`docs/api/API_GUIDELINES.md`](../api/API_GUIDELINES.md) (camelCase JSON, RFC 9457 `application/problem+json`, `Idempotency-Key` on state-changing writes, no URL versioning) and [`docs/api/ERROR_CODES.md`](../api/ERROR_CODES.md).

## Steps

### Adding or updating an API operation

1. **Follow REST and naming conventions:**
   - Use kebab-case plural paths under `/api` (no trailing slash, no verbs, no URL version segment).
   - Use `camelCase` for all JSON properties, query parameters, and path parameters ([`docs/architecture/NAMING_CONVENTIONS.md`](../architecture/NAMING_CONVENTIONS.md)).
   - Require `Idempotency-Key` on non-idempotent state-changing `POST`, `PUT`, and `PATCH` routes.
2. **Update the API surface and route contract docs:**
   - Add the route, `operationId`, method, permission (from [`docs/architecture/ROLE_PERMISSION_MATRIX.md`](../architecture/ROLE_PERMISSION_MATRIX.md)), and stage tag to [`docs/api/API_SURFACE.md`](../api/API_SURFACE.md).
   - Add the request, response, and error contract details to the owning file under [`docs/api/contracts/README.md`](../api/contracts/README.md). Once the route is registered, `pnpm test:contract` reads only these blocks in its entry, with an empty line between them: the Stage line; `**Query parameters**`, `**Request body**` and `**Response body**`, each followed by its table; the `**Errors:**` line; `**Example request**` and `**Example response**`, each followed by a fence; and sentences that begin with a word. It compares only the codes of the Errors line, not one that a sentence names.
   - The reason of a free-form field does not begin with a name in backticks and a comma: that is how the sentence of a nested field begins.
3. **Update Zod contracts and OpenAPI (`T0-022`, `T0-171`):**
   - Describe the route in `packages/contracts/src/operations/` with `operation({ ... })`, which names a Stage 0 request and response from the operation id; name a new shared shape with `named`. Once a module serves the route, run `pnpm generate:openapi` and commit the OpenAPI document and the client types. `pnpm test:contract` then compares the route with its field tables; if the route is held back in `apps/server/test/contract/field-tables.contract.test.ts`, settle its contract or schema first and remove it from that list.

### Adding an error code or pending state

1. **Edit `docs/api/error-catalogue.yaml`:**
   - Add a new `SCREAMING_SNAKE_CASE` code with a valid domain prefix from [`docs/api/ERROR_CODES.md`](../api/ERROR_CODES.md).
   - Specify `status` (`400`–`599`, or `202` with `kind: pending`), `retryable`, `clientAction`, and `stage`.
   - Never reuse or change the meaning of an existing shipped error code. Never include personal data in `detail`.
2. **Update module references:**
   - List any new error code in the owning module's `AGENTS.md` (`- Errors used:`) and `SPEC.md`.
3. **Regenerate the error constants:**
   - Run `pnpm generate:errors` and commit `packages/errors/src/generated/catalogue.ts` with the catalogue.
   - Update the problem count or the list of pending states in `packages/errors/src/problem.test.ts`.

## Verification

Run the implemented contract, naming, role, and documentation checks:

```bash
python3 -I tools/check_contracts.py
python3 -I tools/check_roles.py
python3 -I tools/check_naming.py
python3 -I tools/check_docs.py
pnpm generate:errors    # needs origin/main fetched; fails when a shipped code is duplicated, removed or changes its status or kind
pnpm generate:openapi   # needs origin/main fetched; fails when a change breaks a client
pnpm exec spectral lint packages/contracts/openapi/openapi.json --ruleset tools/lint/spectral.naming.yaml
pnpm test:contract      # fails when a registered route differs from its contract entry, or has no API_SURFACE.md row (the other cells of the row are not compared)
```

## Rollback and fix guidance

- **Shipped code or breaking contract change:** Do not mutate or delete a shipped field, enum value, or error code. Add a new code or optional field instead; breaking API changes require an ADR and media-type versioning ([`docs/api/API_GUIDELINES.md`](../api/API_GUIDELINES.md)).
- **`check_contracts.py` reports `operationId` or permission mismatch:** Reconcile [`docs/api/API_SURFACE.md`](../api/API_SURFACE.md), the route contract file under `docs/api/contracts/`, and [`docs/architecture/ROLE_PERMISSION_MATRIX.md`](../architecture/ROLE_PERMISSION_MATRIX.md).
- **`check_docs.py` reports 202 status conflict:** Ensure HTTP `202` pending-state entries set `kind: pending` in [`docs/api/error-catalogue.yaml`](../api/error-catalogue.yaml).

## Canonical sources

- [`docs/api/API_GUIDELINES.md`](../api/API_GUIDELINES.md)
- [`docs/api/API_SURFACE.md`](../api/API_SURFACE.md)
- [`docs/api/contracts/README.md`](../api/contracts/README.md)
- [`docs/api/error-catalogue.yaml`](../api/error-catalogue.yaml)
- [`docs/api/ERROR_CODES.md`](../api/ERROR_CODES.md)
