# ADR-0031: Biome for format and lint; typescript-eslint type-checked rules on money and state code

Status: Accepted
Stage: 0
Date: 2026-12-03
Owner: Repository owner
Supersedes: None
Superseded by: None
RFC/Issue: None

## Context
Q-002 asked which lint and format tool the monorepo uses. The code that can lose money or corrupt order state (ledger, payments, stored value, checkout, orders, inventory, outbox and queue handlers, money arithmetic) depends on a few checks that need the TypeScript type checker: an un-awaited promise in a payment webhook or an outbox relay is a silent financial bug. Biome is one fast binary for formatting, import ordering, lint and the naming rules of ADR-0030. Its type-aware promise checks are newer and partial, so they are not relied on for the highest-risk code until a fixture comparison shows parity (evidence: tool documentation read while writing this ADR, not yet executed; T0-010 verifies it).

## Decision
1. **Biome** formats and lints every TypeScript, JavaScript, JSON and CSS file in the monorepo and carries the identifier and file-name rules of ADR-0030 (`tools/lint/biome.naming.json`). `biome ci` runs in CI and a git hook runs `biome check` on staged files. Prettier is not used.
2. **typescript-eslint** `strictTypeChecked` runs only on the strict zone, configured in `tools/lint/eslint.strict.mjs`. ESLint does no formatting and no naming checks; those belong to Biome.
3. **Strict zone:** `packages/domain-et`, `packages/fiscal`, `packages/db`, the modules `ledger`, `payments`, `stored-value`, `checkout`, `orders`, `inventory`, `invoicing`, `pricing` and `returns` under `apps/server/src/modules`, and the outbox relay and queue handlers. T0-010 fixes the exact globs. Adding a path to the zone needs no ADR; removing one does.
4. **Non-negotiable rules in the zone:** `no-floating-promises` (with `ignoreVoid: false`, so `void promise` is not an escape), `no-misused-promises`, `await-thenable`, `switch-exhaustiveness-check`, `no-unnecessary-condition`, and the unsafe-any family from `strictTypeChecked`. An `eslint-disable` comment in the zone needs a written reason and a reviewer.
5. **Boundaries** stay with `dependency-cruiser` (`pnpm test:arch`, T0-011). Neither Biome nor ESLint replaces it.
6. **The imported storefront** moves to Biome when T0-017 imports it into `apps/storefront`, and keeps no other formatter or linter.
7. **Speed budget:** the type-aware ESLint pass runs on the zone only and must stay under two minutes in CI. If it does not, split it per package with Turborepo caching before shrinking the zone.

## Consequences
- Two tools, with a clear split: Biome everywhere, ESLint only where a type-aware rule prevents a financial bug. No file is formatted or named by both.
- `tools/lint/eslint.strict.mjs` holds the strict-zone configuration.
- `eslint-config-next` and `eslint-config-expo` are not used. T0-010 checks that Biome's React, accessibility and Next.js rule groups cover the hook and accessibility rules the storefront relied on, and adds any that are missing.
- Biome and ESLint rule sets were written from documentation and have not been executed. T0-010 runs them against failing fixtures.

## Revisit trigger
Biome ships type-aware promise rules that catch every case in a fixture set (floating, misused, thenable) and pass for two minor releases: shrink the zone to the ledger and payment code or drop ESLint. Or CI lint time over two minutes after splitting: review the zone.
