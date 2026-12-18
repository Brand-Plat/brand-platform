# ADR-0051: One product language, TypeScript; repository tooling in Python or JavaScript on Node

Status: Accepted
Stage: 0
Date: 2026-12-18
Owner: Repository owner
Supersedes: None
Superseded by: None
RFC/Issue: T0-070

## Context
ADR-0045 pins Node.js, pnpm and TypeScript for the product, and notes that Python tooling keeps its own `.python-version`. No document says which code may use which language, so a new service could add a second product runtime, with its own toolchain, supply-chain checks and skills to maintain. Repository tooling today is written in two languages: the documentation, task and ADR checks under `tools/` are Python, and the hygiene, naming, tsconfig, hook and factory tools under `tools/` are JavaScript modules (`.mjs`) run by Node, as are the `node --test` harnesses under `tests/`.

## Decision
1. **Product code** is TypeScript. Product code is the source code under `apps/` and `packages/` that a runtime executes, apart from the files item 4 exempts, and nothing else. Server code runs on Node; code that runs in the browser or in the mobile app (ADR-0020) runs in that client runtime.
2. **Repository tooling** is the source code under `tools/` and the test harnesses under `tests/`. It never ships to production. It is written in Python, at the version pinned in `.python-version`, or in JavaScript or TypeScript run by the same Node that product code uses.
3. **Versions are not restated here.** The Node.js, pnpm and TypeScript versions are those ADR-0045 pins; the Python version is the one in `.python-version`.
4. A further runtime language in either scope needs its own ADR. Shell scripts that start a tool or a suite (for example `tests/sql/run.sh`) are not a runtime language for this rule, and neither is SQL run by PostgreSQL (ADR-0006 migrations, the integrity functions and the `tests/sql` suite), nor a tool's configuration file in the form that tool reads (for example `postcss.config.mjs`), which is configuration, not product code. Documentation, stylesheets, markup, images, fonts and data files (for example JSON) are not a runtime language for this rule either, nor is a script in the form that a test tool adopted by an accepted ADR reads (for example k6 scripts and Maestro flows, ADR-0032).
5. **Enforcement.** Review enforces this decision until T0-137 adds a G-005 (`node tools/check-hygiene.mjs`) rule that rejects source files in another runtime language under `apps/` and `packages/`.

## Consequences
- Product code has one toolchain, one dependency graph and one set of quality gates.
- Python never becomes a product runtime: a Python package under `apps/` or `packages/` breaks this decision.
- Repository tooling does not reach customers or personal data, so its second language adds no production risk.

## Revisit trigger
A product need that TypeScript on Node cannot meet, measured and recorded; or a proposal to change the languages of repository tooling.
