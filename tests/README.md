# Tests

This directory contains platform conformance tests that sit outside the application source tree.

- `money/` — Node.js known-answer and deterministic property tests for integer-santim money and VAT rules.
- `sql/` — PostgreSQL integrity tests built from the canonical Stage 0 schema.
- `naming/` — tests of `tools/lint-names.mjs` (ADR-0030).
- `hygiene/` — tests of `tools/check-hygiene.mjs` (ADR-0033).
- `tsconfig/` — tests of `tools/check-tsconfig.mjs` (ADR-0033).
- `hooks/` — tests of the git hooks in `.githooks/`; they need `git`, `python3` and `node` and build throw-away repositories.

## Run

```bash
node --test tests/money/money.test.mjs
node --test "tests/**/*.test.mjs"
bash tests/sql/run.sh -h localhost -p 5432 -U postgres
```

The SQL runner creates and replaces the local `stage0_test` database. Never point it at a database containing data you need to retain.
