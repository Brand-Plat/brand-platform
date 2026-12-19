# Tests

This directory contains platform conformance tests that sit outside the application source tree.

- `money/` — Node.js known-answer and deterministic property tests for integer-santim money and VAT rules.
- `sql/` — PostgreSQL integrity tests built from the canonical Stage 0 schema.
- `naming/` — tests of `tools/lint-names.mjs` (ADR-0030).
- `hygiene/` — tests of `tools/check-hygiene.mjs` (ADR-0033).
- `tsconfig/` — tests of `tools/check-tsconfig.mjs` (ADR-0033).
- `hooks/` — tests of the git hooks in `.githooks/`; they need `git`, `python3` and `node` and build throw-away repositories.
- `test-stack/` — tests of the test stack (ADR-0032): coverage floors, Vitest projects, property settings, the server preset, what `pnpm test` runs, and the StrykerJS fixture proof (`stryker.test.mjs`, run only by `pnpm test:stryker-fixture`).

## Run

```bash
pnpm test                 # Vitest projects, every node suite here except the Stryker proof, and the Python tool tests
pnpm test:coverage        # Vitest with the coverage floors of tools/test/coverage-thresholds.mjs
pnpm test:stryker-fixture # StrykerJS on a fixture function
node --test tests/money/money.test.mjs
bash tests/sql/run.sh -h localhost -p 5432 -U postgres
```

The SQL runner creates and replaces the local `stage0_test` database. Never point it at a database containing data you need to retain.
