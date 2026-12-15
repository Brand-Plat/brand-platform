# ADR-0030: Naming conventions: camelCase JSON and code, snake_case database, kebab-case files and paths

Status: Accepted
Stage: 0
Date: 2026-12-03
Owner: Repository owner
Supersedes: None
Superseded by: None
RFC/Issue: None

## Context
ADR-0013 adopts published API guidelines for paths, pagination, problems and evolution. Every consumer of our API is our own TypeScript code: the Next.js storefront, the React back-office, the warehouse app and the Expo apps all use generated clients. snake_case JSON would force a mapping layer between the wire and the code, or snake_case variables in the TypeScript. The database has the opposite constraint: PostgreSQL folds unquoted identifiers to lowercase, so camelCase columns need double quotes in every raw SQL statement, Squawk lint, Metabase and Superset query. File and folder names, environment variables and Redis keys also need one rule, so conventions cannot drift between the first packages.

## Decision
One convention per layer, enforced by lint and CI gates (see NAMING_CONVENTIONS.md for the exact rules and where each is enforced).

| Layer | Convention | Example |
|---|---|---|
| PostgreSQL schemas, tables, columns, indexes, constraints, functions, triggers | `snake_case` | `payment_transactions.chapa_ref` |
| Kysely queries, results and generated database types | `camelCase`, translated automatically | `paymentTransaction.chapaRef` |
| TypeScript variables, functions, properties, BullMQ job payloads | `camelCase` | `orderLineId` |
| TypeScript types, interfaces, classes, enums, Zod schemas | `PascalCase` | `CreateOrderSchema` |
| JSON bodies, query parameters and path parameters, OpenAPI 3.1 contracts, event envelopes and payloads, log fields, JSON stored in `jsonb` columns | `camelCase` | `{ "orderId": "..." }` |
| API route paths | `kebab-case`, plural nouns, under the `/api` gateway prefix, no version segment | `/api/payment-webhooks` |
| Source files and folders | `kebab-case`, dotted role suffixes allowed | `payment-provider.service.ts` |
| Environment variables and constants | `SCREAMING_SNAKE_CASE` | `OPENBAO_ADDR` |
| Enum values, error codes, configuration keys | `UPPER_SNAKE_CASE` | `PENDING_APPROVAL` |
| Redis keys | colon-delimited lowercase `snake_case` segments | `rate_limit:user:123` |
| BullMQ queue and job names | `kebab-case` | `payment-verification` |

Rules that make this work:
1. **The database boundary is automatic.** `kysely-codegen` runs with `--camel-case` and the Kysely instance uses `CamelCasePlugin` with `maintainNestedObjectKeys: true`, so column names translate in both directions and the contents of `jsonb` columns are left exactly as written (camelCase, the same as the API and events).
2. **ADR-0028 names stay.** `productId`, `variantId` and `offerId` are the identifiers in code, JSON and events. The physical size and colour key columns appear only in schema documents and the repository layer that maps them.
3. **Values are not keys.** Event types (`order.approved`), permission keys (`orders.refund.request`), feature-flag keys, template keys (`order.shipped.no_tracking`) and analytics event names (`product_viewed`) are lowercase values and keep their own forms. The envelope's entity type is a lowercase snake_case label that matches the owning table (`order_line`).
4. **Acronyms are words.** `userId`, `parseUuid`, `htmlUrl`, never `userID` or `parseUUID`. This keeps the database translation reversible.
5. **No version segment.** ADR-0013's no-URL-versioning rule stands. The `/api` prefix is a gateway prefix only.
6. **Third parties keep their own shape.** Payloads we receive from providers (Chapa, delivery partners, the fiscal provider) are parsed at the edge by a schema and mapped to our names; their field names never travel further in.
7. **Headers** stay `Hyphenated-Pascal-Case` (`Idempotency-Key`, `Trace-Id`), as HTTP expects.
8. **Imported code keeps its file names until a mechanical rename.** The storefront built outside this repository keeps its current file names when T0-017 imports it into `apps/storefront`; T0-017 renames the files mechanically in a separate commit. New code under `apps/` and `packages/` follows the rules from its first commit.

## Consequences
- Route contracts, event schemas, the error catalogue (including `clientAction`), log fields and notification placeholders use camelCase.
- Gates now fail the build on drift: contract and event checks, a retired-spelling check over the documents, a database catalogue test, a file and folder name check, the lint rule sets for code, and a Spectral ruleset for the generated OpenAPI file.

## Revisit trigger
A consumer that cannot use generated TypeScript clients and needs snake_case; a change of lint tool (ADR-0031 chose Biome for the naming rules; the file, folder, document and database gates do not depend on it).
