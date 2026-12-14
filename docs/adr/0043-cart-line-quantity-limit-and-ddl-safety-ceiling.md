# ADR-0043: Cart line quantity limit and DDL safety ceiling

Status: Accepted
Stage: 0
Date: 2026-12-04
Owner: Repository owner
Supersedes: None
Superseded by: None
RFC/Issue: DA-007

## Context
`CONFIG_CATALOGUE.md`, `BUSINESS_RULES.md` (`BR-CHK-001`), `docs/modules/checkout/SPEC.md` (`CHK-002`), and `docs/api/contracts/core-customer.md` define the per-line cart quantity maximum via runtime configuration `CART_MAX_QTY_PER_LINE` (default `10`). Meanwhile, `docs/architecture/DATA_SCHEMA.md` defined `checkout.cart_lines.qty int NOT NULL CHECK (qty BETWEEN 1 AND 10)`, hardcoding `10` in the DDL. Raising `CART_MAX_QTY_PER_LINE` above `10` at runtime would cause an unhandled database check-constraint failure instead of honoring the configured limit.

## Decision
1. **Configurable limit with a separate hard safety ceiling:** `CART_MAX_QTY_PER_LINE` remains a runtime configuration key in `core.config_values` with default `10` and an allowed configuration range of `1..20`.
2. **Hard DDL safety ceiling:** `checkout.cart_lines.qty` enforces `CHECK (qty BETWEEN 1 AND 20)` in PostgreSQL DDL as a hard database safety ceiling (`CART_MAX_QTY_HARD_CEILING = 20`).
3. **Configuration validation:** Updating `CART_MAX_QTY_PER_LINE` outside `1..20` is rejected at configuration write time (`CFG-002`) with `VALIDATION_FAILED`. Configuration can never silently weaken or bypass the database invariant.
4. **Request validation:** Cart line writes (`CHK-001`, `CHK-002`, `PUT /carts/current/lines/{offerId}`) validate `1 <= quantity <= CART_MAX_QTY_PER_LINE` (with `0` removing the line on `PUT`) and return `VALIDATION_FAILED` when exceeded.
5. **Migration impact:** No applied migration exists yet (Stage 0); `DATA_SCHEMA.md` is updated to `CHECK (qty BETWEEN 1 AND 20)` so initial Stage 0 migrations (`T0-023`, `T0-042`) encode the hard safety ceiling `20`.

## Consequences
- `CART_MAX_QTY_PER_LINE` can be tuned between `1` and `20` without a schema migration, while the database still guarantees a bounded positive integer (`1..20`).

## Revisit trigger
A product decision to support cart line quantities above `20` (requires an expand/contract migration per `MIGRATIONS.md` to raise the DDL safety ceiling).
