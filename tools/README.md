# Tools

Repository-local documentation and planning utilities.

| Tool | Purpose |
|---|---|
| `check_docs.py` | Validates document authority coverage against `docs/process/authority.md`, relative links and anchors, forbidden capability terms, error codes, requirement identifiers, config keys, the ADR index, stated counts and stage, that named tools exist, retired paths, and LF line endings. |
| `tasks/` | The backlog tools: `load.py` (schema and shared loader), `check.py` (the backlog's rules), `render.py` (builds the task index and current status views, never committed), `next.py` (prints exactly one next task). Tests: `tasks/test_tasks.py`. |
| `check_adr_immutable.py` | Fails when the Context, Decision or Consequences section of an accepted ADR changed against a base ref (`--base origin/main`). |
| `icm_walk_test.py` | Checks that every path in `docs/process/context-routing-manifest.yaml` exists and reports each bundle's size against the context budget. |
| `trace_seed.py` | Regenerates the requirement-to-task traceability seed from module specifications and task files. |
| `capacity.py` | Calculates the documented order, traffic, database, and media capacity model. |
| `check_contracts.py` | Checks every API contract file against API_SURFACE: routes, operation ids, camelCase path parameters and fields, permissions, idempotency. |
| `check_events.py` | Checks that every published event has a schema in EVENT_SCHEMAS and that payload and line-shape fields are camelCase and not named for personal data. |
| `check_roles.py` | Checks the role and permission matrix against the seed SQL. |
| `check_naming.py` | Enforces ADR-0030: camelCase contract and event fields, no retired snake_case spellings, kebab-case documentation file names. |
| `test_document_gates.py` | Tests `check_contracts.py`, `check_events.py` and `check_roles.py`: each passes on a copy of our documents and fails on each planted mistake. |
| `test_naming.py` | Tests the naming gates with positive and negative fixtures. |
| `check_commit.py` | Commit and pull-request format gate ("no ID, no change"): subject format, `Task:` and `Req:` trailers, task IDs that exist, branch name, a pull request's base of main and each commit naming its branch's task (FD-010). Used by `.githooks/commit-msg` and CI; tests are `test_check_commit.py`. |
| `check-hygiene.mjs` | Hygiene gate with no dependencies: task-ID `TODO` markers, commented-out code, suppression comments, undeclared imports, exact dependency versions, the dependency register, runtime-pin drift; tests are `tests/hygiene/check-hygiene.test.mjs`. |
| `generate-errors.mjs` | `pnpm generate:errors`: writes the constants and types of `packages/errors` from `docs/api/error-catalogue.yaml`, and fails on a duplicate, removed or changed-meaning code against the merge base with `origin/main` (G-018); tests are `tests/errors/generate-errors.test.mjs`. |
| `openapi/` | `generate.mjs` is `pnpm generate:openapi`: writes the OpenAPI document of the routes `apps/server` registers and the client types of `packages/api-client`, and fails on a change that breaks a client against the merge base with `origin/main` (G-019). `compare.mjs` decides what breaks one; it reports every change it does not know. Tests: `tests/openapi/`. |
| `check-tsconfig.mjs` | Checks that every workspace `tsconfig` reaches `packages/config-ts/base.json` and does not weaken the required flag set (ADR-0033); tests are `tests/tsconfig/check-tsconfig.test.mjs`. |
| `check_gates.py` | Validates `docs/testing/gates/` (fields, task owners, commands, test-infrastructure coverage) and writes `docs/testing/QUALITY_GATES.md` with `--write`; tests are `test_check_gates.py`. |
| `catalogue.py`, `catalogue.mjs` | The one reader of the gate and rule folders and the decision files (FD-010): one entry per file, named by its id. |
| `build_views.py` | Builds the five views (QUALITY_GATES.md, rule-register.md, TASKS.md, current-status.md, TRACEABILITY.md), which are git-ignored; the session-start hook and G-080 run it; tests are `test_build_views.py`. |
| `factory/` | The software factory's runtime (`pnpm factory run\|wait\|stop\|approve\|revise\|pending\|doctor`, factory/decisions/), its validator, `pnpm factory:metrics` (cost, returns and founder stops per run, and the revert rate of main), `pnpm factory:sample` (a few pull requests merged lately, picked at random to read closely), `pnpm factory:watch` (a read-only page on 127.0.0.1 that shows each run's stage, a live feed of its agents' tool calls and messages, its pull request and the metrics, and a desktop notification when a run waits for the founder), `pnpm run gate <id>`, which runs any catalogue gate that needs only a checkout with the right Python, and `pnpm run factory:try`, which runs the JavaScript on its standard input in a Node that can read this checkout and do nothing else. Tests: `tests/factory/`. |
| `.githooks/` | Plain-script git hooks (`commit-msg`, `pre-commit`, `pre-push`), enabled with `git config core.hooksPath .githooks`; tests are `tests/hooks/hooks.test.mjs` and `tests/hooks/pre-push.test.mjs`. |
| `test/` | The test stack (ADR-0032): `coverage-thresholds.mjs` holds the coverage floors by area, built from the strict zone in `lint/eslint.strict.mjs`, and read by the root `vitest.config.mjs`. `run-tests.mjs` is `pnpm test`: it removes the variables git exports to a hook (`GIT_DIR` and its kin) and the configuration `git -c` passes on, so no test fixture can write into the calling repository or inherit a credential helper, then runs Vitest, the node suites and the Python tool tests. `pnpm test -- <filter>` runs only Vitest with the filter, which may also be the folder name of a package or an app, and fails when no test file matches. `run-int.mjs` is `pnpm test:int` and `run-contract.mjs` is `pnpm test:contract`; each runs Vitest with its own config (`vitest.int.config.mjs`, `vitest.contract.config.mjs`), and `run-filtered.mjs` holds their shared rule: file filters only, no Vitest option and no location of one test (`<file>:<line>`). `run-python-tests.mjs` runs every `tools/**/test_*.py` for `pnpm test`, with this checkout's `.venv`, the main checkout's, or a Python with PyYAML on the PATH. Tests: `tests/test-stack/`. |
| `ci-timings.mjs` | `pnpm ci:timings`: how long CI makes a change wait (p50 and p95, by job and slowest step) against the time budget of factory/decisions/FD-015.md. Nightly runs it and keeps one `ci-health` issue; tests are `tests/ci-timings/ci-timings.test.mjs`. |
| `lint-names.mjs` | Checks source file, folder and migration names against ADR-0030; its tests are `tests/naming/lint-names.test.mjs`. The Biome, ESLint and Spectral rule sets are in `tools/lint/`. |

Run them from the repository root after installing the pinned checker dependency:

```bash
python3 -m pip install -r tools/requirements.txt
python3 -I tools/check_docs.py
python3 -I tools/trace_seed.py
python3 -I tools/capacity.py
python3 -I tools/check_contracts.py
python3 -I tools/check_events.py
python3 -I tools/check_roles.py
python3 -I tools/check_naming.py
python3 -I tools/test_naming.py
node tools/lint-names.mjs
node --test tests/naming/lint-names.test.mjs
python3 -I tools/check_gates.py
python3 -I tools/test_check_gates.py
python3 -I tools/test_check_commit.py
node tools/check-hygiene.mjs
node tools/check-tsconfig.mjs
node --test "tests/**/*.test.mjs"
```

`trace_seed.py` builds `docs/product/TRACEABILITY.md`, a view that is never committed (factory/decisions/FD-010.md).
