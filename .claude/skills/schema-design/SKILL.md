---
name: schema-design
description: Use when designing or changing a table, column, key, constraint, JSONB column, status list, hierarchy, tag or attribute model, partitioned table, or file or media reference; when writing a migration's DDL; or when choosing how to store money, quantities, rates, numbers, passwords or values staff manage.
---

# Schema design

A schema outlives every line of code that touches it. A wrong shape is paid for in every query, migration and bug report afterwards. Most bad shapes come from a handful of recurring shortcuts, each with a known better design. Source: Karwin, SQL Antipatterns, chapters 2 to 12, 20 and 22.

The project has already decided some of what the book debates. Where they differ, follow the project:
- money is `bigint` santim, not `NUMERIC`;
- statuses are `text` with a `CHECK` constraint;
- media lives in the object store, not in BLOBs;
- module schemas never reference each other by foreign key.

## Shortcuts and what to do instead

| Shortcut (book name) | Looks like | Do instead | Rule |
|---|---|---|---|
| Jaywalking, multicolumn attributes | `tag_ids text` = `'a,b,c'`; `uuid[]` of ids; `image1`, `image2`, `image3` | A dependent table (`product_tags`) or an intersection table with a composite key. Arrays are fine in derived search documents only. | R-SQL-001 |
| Keyless entry | References without `REFERENCES`; rules only in TypeScript | Foreign keys, `UNIQUE`, `NOT NULL` and `CHECK` inside the module schema. Across schemas, a plain id checked by the owning facade and reconciled. | R-SQL-002 |
| Entity-attribute-value | One `attributes` table holding an entity reference, a name and a `value text` | Columns for attributes you filter, sort or validate. Display-only attributes go in JSONB validated by a Zod schema on write. | R-SQL-003 |
| Polymorphic association | `owner_type` + `owner_id` pointing at different tables | One nullable reference column per parent, each with its own constraint and a `CHECK` that exactly one is set; or a table per relationship. Exception: append-only log and envelope tables (`core.outbox`, `core.audit_log`, `inventory.stock_movements`) record what a row was about without a foreign key; where the set of types is closed, a `CHECK` lists it. | R-SQL-003 |
| Naive tree | Fixed chains of self-joins on `categories.parent_id` to show a breadcrumb | Keep `categories.parent_id`, read with `WITH RECURSIVE`, forbid cycles on write. A path maintained by the owner is fine for search. | R-SQL-004 |
| 31 flavours | A `CHECK (colour IN (...))` staff want to extend | Rows in a table staff manage. A `CHECK` list is only for states the state machine knows. | R-SQL-005 |
| Metadata tribbles | `orders_2026`, `prices_kids`, `notes_2`, `notes_3` | A column, or declarative partitioning on the documented key. | R-SQL-006 |
| Pseudokey neat-freak | Renumbering ids, filling gaps, invoice number = id | Gaps are normal. A gap-free number is its own series, assigned in the issuing transaction. | R-SQL-007 |
| Rounding errors | `real`, `double precision`, `::float` on money or stock | `bigint` santim through `packages/domain-et`; rates as integer basis points. | R-SQL-008 |
| Readable passwords | A password column, or a password in a log or reset email | argon2id hashes only; recovery by one-time token. | R-SQL-009 |
| Phantom files | A row pointing at an object nobody cleans up | One owning row per object, with reconciliation of orphans both ways. | R-SQL-010 |

## Before you write the DDL

1. Ask which module owns the table and which tables it may reference by foreign key: only its own.
2. Ask which rule the database can hold, and write it as a constraint, not as a comment.
3. Ask which queries will read it. Shape the table for them, and plan their indexes (`query-design`).
4. Check the conventions: UUIDv7 keys, `_minor` money with `currency`, `timestamptz` UTC, a `PII:` comment on every column, and partitioning for high-volume tables.
5. Decide whether the change is expand, migrate or contract, and write the migration header (MIGRATIONS.md).

When a JSONB column holds data you will query, ask whether it should be columns. Signs it should: you filter or sort on it, a constraint depends on it, or it holds money.

## By stage

Your stage is the task's `stage`, never later than `CURRENT_STAGE` in docs/STAGES.md. Apply every row up to it. A later row only tells you what to keep compatible; build nothing from it.

| Stage | What applies |
|---|---|
| [0] | The Stage 0 DDL in DATA_SCHEMA.md becomes real migrations. Categories are a tree on `categories.parent_id`, read recursively. Price snapshots and totals are JSONB, written once and validated. Statuses are `CHECK` lists. Money is `bigint`, rates are `_bps`. Staff passwords are argon2id (IDN-014). `tests/sql` checks naming and integrity. |
| [A] | The Stage A tables in DATA_SCHEMA_STAGE_A.md. Media goes through the object store, keeping originals, with orphan reconciliation in both directions (R-SQL-010). Warehouse, returns, purchasing and search tables. Search documents may hold arrays and paths because they are derived. |
| [B] | Attribute definitions per category (CAT-011) are the classic entity-attribute-value trap. Model required, filterable attributes as typed data validated against the definition, not as a generic name-and-value table, and compare two designs first (`design-it-twice`). Stored value, promotions depth and payouts add money tables with the same rules. |
| [C] | Follows, saved items, boards, votes and reviews are intersection tables with composite keys and constraints. Fit and review summaries are derived tables (`derived-data`). |
| [D] | An extracted service takes its schema with it. Cross-schema references were already plain ids, so nothing changes in the data. |
| [E] | Archival detaches old partitions instead of deleting rows. Fiscal and ledger retention rules decide what may leave the primary. |

## Project binding

- Conventions (keys, money, time, PII tags, one schema per module, constraints over code, partitioning): [DATA_CONVENTIONS.md](../../../docs/architecture/DATA_CONVENTIONS.md). The tables: [DATA_SCHEMA.md](../../../docs/architecture/DATA_SCHEMA.md), [DATA_SCHEMA_STAGE_A.md](../../../docs/architecture/DATA_SCHEMA_STAGE_A.md), [DATA_SCHEMA_STAGE_B_TO_E.md](../../../docs/architecture/DATA_SCHEMA_STAGE_B_TO_E.md).
- Migration rules, headers and the expand/contract gate: [MIGRATIONS.md](../../../docs/architecture/MIGRATIONS.md), which also says applied migrations are never edited. Migrations are a founder-owned path.
- Hard ceilings in DDL beside configurable limits, for example the cart quantity ceiling: ADR-0037. Gap-free fiscal numbering: ADR-0012 and ADR-0022.
- Media buckets, originals and provenance: [MEDIA.md](../../../docs/architecture/MEDIA.md). Identity and passwords: the `identity` module spec, a founder-owned path.
- Naming of tables and columns: [NAMING_CONVENTIONS.md](../../../docs/architecture/NAMING_CONVENTIONS.md), checked by `tests/sql/naming.test.sql`.
