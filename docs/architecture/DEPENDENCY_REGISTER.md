# Dependency register

Stage: `[0]`. One row per runtime dependency declared under `apps/` or `packages/`, as TECH_STACK.md "Dependency policy" item 7 requires. `tools/check-hygiene.mjs` compares this table with every `package.json` under those folders: a runtime dependency with no row, or a row with no declaring package, fails the check. Development tools (Tier 2) and operations tools (Tier 3) are not listed here; they are listed in TECH_STACK.md and their licences are checked by the licence scan.

Row format: `| package | tier | licence | maintainers and last release | why not our own code | task | status |`. Status is `approved` or `review`. A package marked `review` may not be declared in a package under `packages/` or in `apps/server`.

<!-- register:start -->
| Package | Tier | Licence | Maintainers and last release | Why not our own code | Task | Status |
|---|---|---|---|---|---|---|
| `fast-check` | dev (declared by `@repo/test-support`, which only tests import) | MIT | one npm maintainer (ndubien); 4.11.0 of 2026-11-21 | Property-based tests with shrinking and replayable seeds (ADR-0032 Decision 5); one maintainer accepted by the founder as a dev-only dependency, 2026-12-19 (VERIFICATION_LOG.md). Fallback: the properties keep plain seeded loops, as `tests/money/money.test.mjs` does. 5.0.1 was younger than three days at install | T0-027 | approved |
| `unplugin-swc` | dev (declared by `@repo/test-support`) | MIT | two npm maintainers (egoist, hannoeru); 2.0.0 of 2026-09-21 | Compiles the server's tests with SWC so decorator metadata is emitted (ADR-0032 Decision 1, NestJS SWC recipe) | T0-027 | approved |
| `@swc/core` | dev (declared by `@repo/test-support`, the peer `unplugin-swc` needs) | Apache-2.0 | one npm maintainer (kdy1); 1.16.31 of 2026-12-15 | The SWC compiler `unplugin-swc` runs; one maintainer accepted by the founder as a dev-only dependency, 2026-12-19 (VERIFICATION_LOG.md). Its postinstall is refused in `allowBuilds` (pnpm-workspace.yaml gives the reason); the native binary comes from its optional dependencies | T0-027 | approved |
| `zod` | runtime (declared by `@repo/server` and `@repo/contracts`) | MIT | one npm maintainer (colinhacks), no dependencies and no install script; 4.6.7 of 2026-10-12, 6,148,944 bytes unpacked (npm `dist.unpackedSize`) | Validates the environment at boot (T0-015) and is the contract source (ADR-0055), which accepts the one maintainer. Fallback: the pinned MIT 4.x line, which can be forked | T0-015 | approved |
| `next` | runtime (declared by `@repo/storefront`) | MIT | four npm maintainers (Vercel); 16.4.6 of 2026-11-09 | The storefront's framework; checked against the ADR-0050 criteria on 2026-12-27 (VERIFICATION_LOG.md), and not ratified until the founder accepts that ADR. Approved by the founder, 2026-12-26 (VERIFICATION_LOG.md) | T0-017 | approved |
| `react` | runtime (declared by `@repo/storefront`; a peer of `@repo/api-client`) | MIT | two npm maintainers (Meta); 19.2.8 of 2026-07-21 | The storefront's screens. Approved by the founder, 2026-12-26 (VERIFICATION_LOG.md) | T0-017 | approved |
| `react-dom` | runtime (declared by `@repo/storefront`) | MIT | two npm maintainers (Meta); 19.2.8 of 2026-07-21 | Renders React in the browser. Approved by the founder, 2026-12-26 (VERIFICATION_LOG.md) | T0-017 | approved |
| `hls.js` | runtime (declared by `@repo/storefront`) | Apache-2.0 | four npm maintainers; 1.6.15 of 2025-11-18 | Plays streamed video where the browser cannot. Approved by the founder, 2026-12-26 (VERIFICATION_LOG.md) | T0-017 | approved |
| `server-only` | runtime (declared by `@repo/storefront`) | MIT | one npm maintainer (sebmarkbage), no dependencies; 0.0.1 of 2022-09-03 | Fails the build when server code reaches the browser. One maintainer accepted by the founder, 2026-12-26 (VERIFICATION_LOG.md) | T0-017 | approved |
| `pino` | runtime (declared by `@repo/telemetry`) | MIT | four npm maintainers, no install script; 10.4.0 of 2026-10-02, 705,711 bytes unpacked | Formats JSON log lines, which our own bounded writer puts on standard output; `fastify` (ADR-0054) depends on it too. Five packages it brings have one maintainer: `atomic-sleep`, `on-exit-leak-free`, `quick-format-unescaped`, `safe-stable-stringify`, `split2`. Approved by the founder, 2026-12-28 (VERIFICATION_LOG.md) | T0-024 | approved |
| `@opentelemetry/api` | runtime (declared by `@repo/telemetry`) | Apache-2.0 | six npm maintainers (OpenTelemetry), no install script; 1.10.0 of 2026-10-20, 622,898 bytes unpacked | The stable tracing interface (ADR-0017). The 3.2.0 packages below refuse 1.11.0, so all five move together. Approved by the founder, 2026-12-28 (VERIFICATION_LOG.md) | T0-024 | approved |
| `@opentelemetry/sdk-trace` | runtime (declared by `@repo/telemetry`) | Apache-2.0 | six npm maintainers (OpenTelemetry), no install script; 3.2.0 of 2026-12-16, 436,120 bytes unpacked | Creates spans and batches them in a queue that drops when full. Approved by the founder, 2026-12-28 (VERIFICATION_LOG.md) | T0-024 | approved |
| `@opentelemetry/context-async-hooks` | runtime (declared by `@repo/telemetry`) | Apache-2.0 | six npm maintainers (OpenTelemetry), no install script; 3.2.0 of 2026-12-16, 69,685 bytes unpacked | Carries the active span across `await`. Approved by the founder, 2026-12-28 (VERIFICATION_LOG.md) | T0-024 | approved |
| `@opentelemetry/core` | runtime (declared by `@repo/telemetry`) | Apache-2.0 | six npm maintainers (OpenTelemetry), no install script; 3.2.0 of 2026-12-16, 391,555 bytes unpacked | Parses `traceparent` and defines the export result the trace SDK expects. Approved by the founder, 2026-12-28 (VERIFICATION_LOG.md) | T0-024 | approved |
| `@opentelemetry/resources` | runtime (declared by `@repo/telemetry`) | Apache-2.0 | six npm maintainers (OpenTelemetry), no install script; 3.2.0 of 2026-12-16, 235,987 bytes unpacked | Attaches the service, environment and release id to every span. Approved by the founder, 2026-12-28 (VERIFICATION_LOG.md) | T0-024 | approved |
<!-- register:end -->

The rows marked `dev` belong to the test-support package, a development package that only tests import. The storefront's rows were added by T0-017.

## Imported storefront
Every runtime dependency of the storefront T0-017 imports has a row above; its licence was read from the installed package's `package.json` and its maintainers and release date from the npm registry (2026-12-26). The packages the earlier prototype raised questions about (`gsap`, `@gsap/react`, `next-cloudinary`, `lenis`, `motion`) are not declared. `next` brings in `sharp`, whose prebuilt libraries include LGPL-3.0 code, and `caniuse-lite` (CC-BY-4.0); neither licence is on the allowed list, so T0-019's licence scan needs a decision on them.

## Root devDependencies
Repository tools declared in the root `package.json`, in the register's format. Licences are read from each installed package's own `package.json` (2026-12-15); every version is at least three days old at install (SUPPLY_CHAIN.md section 2). Later tasks add the E2E runner and the accessibility engine here.

| Package | Tier | Licence | Maintainers and last release | Why not our own code | Task | Status |
|---|---|---|---|---|---|---|
| `@biomejs/biome` 2.6.10 | dev | MIT OR Apache-2.0 | Biome project; 2026-12-03 | Formatter and linter with the naming rules (ADR-0031) | T0-010 | approved |
| `@types/node` 26.6.12 | dev | MIT | DefinitelyTyped; 2026-12-10 | Node.js type definitions for the pinned major | T0-010 | approved |
| `eslint` 10.17.0 | dev | MIT | ESLint project; 2026-12-11 | Runs the type-aware strict-zone rules (ADR-0031) | T0-010 | approved |
| `jscpd` 5.4.3 | dev | MIT | jscpd project; 2026-11-08 | Duplication gate (ADR-0033); v5 kept over v4 after both found the same clones in `tools/` and `tests/` | T0-010 | approved |
| `knip` 6.55.0 | dev | ISC | Knip project; 2026-12-09 | Unused files, exports and dependencies (ADR-0033) | T0-010 | approved |
| `turbo` 2.11.14 | dev | MIT | Vercel; 2026-12-06 | Workspace task runner and cache (ADR-0045) | T0-010 | approved |
| `@typescript/native` (`npm:typescript@7.0.2`) | dev | Apache-2.0 | Microsoft; 2026-07-08 | The TypeScript 7 compiler: provides `tsc` for every type check (ADR-0045) | T0-010 | approved |
| `typescript` (`npm:@typescript/typescript6@6.0.2`, bringing `typescript` 6.0.3) | dev | Apache-2.0 | Microsoft; 2026-07-06 | The TypeScript 6.0 API for `typescript-eslint` and `tools/check-test-quality.mjs`, which TypeScript 7.0 does not ship (ADR-0045) | T0-010 | approved |
| `ajv` 8.20.0 | dev | MIT | ajv-validator organisation, two npm maintainers; 2026-04-24 | Validates the factory files against the Open Factory Spec's JSON Schema 2020-12 schemas (factory/DECISIONS.md) | T0-094 | approved |
| `typescript-eslint` 8.75.0 | dev | MIT | typescript-eslint project; 2026-12-07 | Type-aware rules for the strict zone (ADR-0031) | T0-010 | approved |
| `vitest` 5.1.2 (also a devDependency of `@repo/test-support`) | dev | MIT | Vitest project, five npm maintainers; 2026-11-25 | The test runner for every package and app (ADR-0032 Decision 1) | T0-027 | approved |
| `@vitest/coverage-v8` 5.1.2 | dev | MIT | Vitest project, five npm maintainers; 2026-11-25 | Coverage floors by area (ADR-0032 Decision 7) | T0-027 | approved |
| `@stryker-mutator/core` 10.1.1 | dev | Apache-2.0 | Stryker project, three npm maintainers; 2026-10-23 | Mutation testing (ADR-0032 Decision 6); 10.2.0 was younger than three days at install | T0-027 | approved |
| `@stryker-mutator/vitest-runner` 10.1.1 | dev | Apache-2.0 | Stryker project, three npm maintainers; 2026-10-23 | Runs Stryker's mutants through Vitest (ADR-0032 Decision 6) | T0-027 | approved |
| `yaml` 2.9.1 | dev | ISC | one maintainer (eemeli), no dependencies; 2026-09-11 | Parses the factory's YAML and rejects duplicate keys, which the Open Factory Spec requires and PyYAML does not (factory/DECISIONS.md); one maintainer accepted by the founder, 2026-12-16 | T0-094 | approved |
