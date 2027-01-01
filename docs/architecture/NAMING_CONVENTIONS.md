# Naming conventions

The decision and the layer table are in [ADR-0030](../adr/0030-naming-conventions-camelcase-json-snake-case-database.md). This document holds the detailed rules and says where each one is enforced. If this document and the ADR disagree, the ADR wins and this file is fixed.

## Identifiers in detail
- **Words, not acronyms.** `userId`, `parseUuid`, `htmlUrl`, `tinMasked`. Consecutive capitals are rejected (`strictCase` in Biome). This keeps `camelCase` to `snake_case` translation reversible.
- **Suffixes carry the type.** `*At` timestamp (`placedAt`), `*On` calendar date without time (`orderedOn`), `*LocalDate` local Addis Ababa date (`fromLocalDate`), `*Minor` integer santim (`unitPriceForeignMinor`), `*Bps` basis points, `*Id` a UUIDv7, `*No` a human number (`orderNo`), `*Ref` an opaque reference, `*Count` an integer count. In the database the same words are `placed_at`, `ordered_on`, `from_local_date`, `unit_price_foreign_minor`, `rate_bps`, `order_id`, `order_no`, `provider_ref`, `item_count`.
- **Money in JSON** is the object `{ "amountMinor": 345000, "currency": "ETB" }`. In the database it is a `bigint` column named `*_minor` with a `currency` column where the table is multi-currency.
- **Booleans** read as a fact: `isDefault`, `limited`, `dryRun`. Do not prefix with `not` or `no`.
- **Product identifiers** are `productId`, `variantId`, `offerId` (ADR-0028). The physical size and colour key columns exist only in the schema documents and the repository layer.
- **Requirement text** names fields the way the API does (`helpfulCount`). Storage sections, `Tables:` lines, DDL and SQL name columns the way the database does (`helpful_count`).

## Values are not keys
| Value kind | Form | Example |
|---|---|---|
| Enum values | `UPPER_SNAKE_CASE` | `PENDING_APPROVAL` |
| Error codes and `stateCode` values | `UPPER_SNAKE_CASE` | `STOCK_INSUFFICIENT` |
| Configuration keys and environment variables | `SCREAMING_SNAKE_CASE` | `RETURN_WINDOW_DAYS` |
| Domain event types | lowercase, dotted | `order.approved`, `landed_cost.finalised` |
| Event envelope entity type | lowercase `snake_case`, the owning table | `order_line` |
| Permission keys | lowercase, dotted | `orders.refund.request` |
| Feature-flag keys | lowercase, dotted | `catalogue.kids_enabled` |
| Notification template keys | lowercase, dotted | `order.shipped.no_tracking` |
| Analytics event names (values; their properties are camelCase) | lowercase `snake_case` | `product_viewed` |
| Redis keys | colon-delimited lowercase `snake_case` segments `<module>:<purpose>:<id>`, matching `^[a-z][a-z0-9_]*(:[a-z0-9_-]+)+$` | `rate_limit:user:123` |
| Queue and job names | `kebab-case` (confirm the chosen library's allowed characters in T0-033) | `payment-verification` |
| HTTP headers | `Hyphenated-Pascal-Case` | `Idempotency-Key` |

## Files and folders
| What | Rule | Example |
|---|---|---|
| Source files (`.ts`, `.tsx`, `.js`, `.mjs`) | kebab-case; dotted role suffixes are kebab-case too | `payment-provider.service.ts`, `order-card.tsx`, `create-order.schema.ts` |
| Folders and package names | kebab-case | `domain-et`, `order-lines` |
| Route trees (`apps/*/app/**`) | framework names allowed: `[orderId]`, `(tabs)`, `_layout`, `+not-found` | `app/(shop)/orders/[orderId]/page.tsx` |
| Test files | the file they test plus `.spec` or `.test` | `payment-provider.service.spec.ts` |
| Migrations | `<14-digit UTC timestamp>_<snake_case>.sql` | `20261203120000_create_order_items.sql` |
| Python tools | snake_case | `check_naming.py` |
| SQL files in `docs/architecture/sql` and `tests/sql` | snake_case | `stage_a_to_e_integrity.sql` |
| Documents (new and changed active files) | lowercase `kebab-case` (`^[a-z0-9]+(-[a-z0-9]+)*\.(md\|yaml\|json)$`); directories under `docs/` are lowercase `kebab-case` | `current-status.md`, `authority.md` |
| Documents (structural & numbered exceptions) | `README.md` indexes; `docs/modules/<module>/{AGENTS,SPEC,TESTS}.md`; catalogue entries in `docs/testing/gates/` and `docs/process/rules/`, each named by its id, such as `G-061.yaml` (factory/decisions/FD-010.md); `docs/adr/NNNN-<kebab-slug>.md`; `docs/architecture/sql/*.sql`; `docs/process/templates/*.template` | `README.md`, `SPEC.md`, `0034-...md` |
| Documents (legacy set) | Existing `UPPER_SNAKE.md` files keep their names; accepted ADRs, module directories and stable contract filenames are never mass-renamed | `NAMING_CONVENTIONS.md`, `ORIGINAL_BRIEF.md` |
| React components | the file is kebab-case; the exported component is PascalCase | `order-card.tsx` exports `OrderCard` |

The imported storefront keeps its file names when task T0-017 moves it into `apps/storefront`; T0-017 renames them in a separate mechanical commit; `tools/lint-names.mjs` checks only `apps/`, `packages/`, `services/` and `infra/`.

## Database identifiers
- Schemas, tables, columns, indexes, constraints, functions, triggers and enum types match `^[a-z][a-z0-9]*(_[a-z0-9]+)*$` and are shorter than 63 bytes. A name at the limit has probably been truncated by PostgreSQL and can collide, so give long constraints an explicit short name (`uq_inspection_measurements_sample_key`).
- Tables are plural, columns singular (DATA_CONVENTIONS.md).
- Kysely boundary: run `kysely-codegen --camel-case`; create the Kysely instance with `new CamelCasePlugin({ maintainNestedObjectKeys: true })`. The option keeps keys inside `jsonb` values untouched, so JSON stored in the database is camelCase like the wire format. Confirm the option name against the installed version in T0-023.
- Raw SQL, Metabase and Superset use the snake_case names directly.

## Where each rule is enforced
| Rule | Gate | Runs |
|---|---|---|
| Contract and event field names, JSON examples, path parameters | `tools/check_contracts.py`, `tools/check_events.py`, `tools/check_naming.py` | `python3 -I tools/...` locally and in CI |
| No retired snake_case spelling of a contract field in documents; error catalogue keys; document, tool and SQL file names; `.env.example` variable names | `tools/check_naming.py`, tested by `tools/test_naming.py` | CI docs job |
| Database identifiers | `tests/sql/naming.test.sql` against the loaded schema, with a negative control | `tests/sql/run.sh` |
| Source file, folder and migration names | `tools/lint-names.mjs`, tested by `tests/naming/lint-names.test.mjs` | CI lint job (T0-010, T0-012) |
| Identifiers in TypeScript (variables, types, properties, enums, constants) | `tools/lint/biome.naming.json` (extend it from the root `biome.json`; ADR-0031) | CI lint job and git hook |
| Generated OpenAPI file | `tools/lint/spectral.naming.yaml` | CI workspace job (G-020) |
| Redis key shape | a single `redisKey()` builder in `packages/` that asserts the pattern above; unit-tested | unit tests |

The Biome and strict ESLint rule sets are proven by `tests/scaffold/gates.test.mjs` (T0-010): a PascalCase file name, `userID` and a snake_case property each fail, and CI runs the test on every pull request. The Spectral rule set is proven the same way by `tests/openapi/spectral.test.mjs` (T0-171): a snake_case property fails and the same document in camelCase passes.

## Adding a new case
Change ADR-0030 first, then this document, then the gate that enforces it, then the code. A case that no gate enforces does not count as a convention.
