# API documentation

This index is **navigation-only** and does not define routes, schemas, error codes, or lifecycle policy. Authority and classification rules live in [`docs/process/authority.md`](../process/authority.md).

## Active API artifacts

| Artifact | Classification | Purpose |
|---|---|---|
| [API_GUIDELINES.md](API_GUIDELINES.md) | Current — canonical | REST conventions, camelCase JSON, pagination, idempotency, and RFC 9457 problem-details shape |
| [API_SURFACE.md](API_SURFACE.md) | Current — canonical | Endpoint surface inventory |
| [contracts/README.md](contracts/README.md) | Current — canonical | Sub-index of the route-contract specification files under `docs/api/contracts/` |
| [error-catalogue.yaml](error-catalogue.yaml) | Current — canonical | Canonical error-code catalogue (71 codes), HTTP statuses, and retryability |
| [ERROR_CODES.md](ERROR_CODES.md) | Current — canonical | Error-code semantics and client/server handling guide |
| `packages/errors` | Current — generated constants and the problem-details builder | Built from `error-catalogue.yaml` by `pnpm generate:errors` (task `T0-021`) |
| `packages/contracts` | Current — Zod v4 schemas and route descriptions | Stage 0 requests, responses and shared shapes carry their OpenAPI component names (task `T0-022`) |
| The OpenAPI document in `packages/contracts` and the generated client types in `packages/api-client` | Current — generated, never edited | Written by `pnpm generate:openapi` from the routes `apps/server` registers (task `T0-171`); they hold only the routes that are served |
