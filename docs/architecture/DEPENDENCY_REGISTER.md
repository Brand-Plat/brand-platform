# Dependency register

Stage: `[0]`. One row per runtime dependency declared under `apps/` or `packages/`, as TECH_STACK.md "Dependency policy" item 7 requires. `tools/check-hygiene.mjs` compares this table with every `package.json` under those folders: a runtime dependency with no row, or a row with no declaring package, fails the check. Development tools (Tier 2) and operations tools (Tier 3) are not listed here; they are listed in TECH_STACK.md and their licences are checked by the licence scan.

Row format: `| package | tier | licence | maintainers and last release | why not our own code | task | status |`. Status is `approved` or `review`. A package marked `review` may not be declared in a package under `packages/` or in `apps/server`.

<!-- register:start -->
| Package | Tier | Licence | Maintainers and last release | Why not our own code | Task | Status |
|---|---|---|---|---|---|---|
| `fast-check` | dev (declared by `@repo/test-support`, which only tests import) | MIT | one npm maintainer (ndubien); 4.11.0 of 2026-11-21 | Property-based tests with shrinking and replayable seeds (ADR-0032 Decision 5); one maintainer accepted by the founder as a dev-only dependency, 2026-12-19 (VERIFICATION_LOG.md). Fallback: the properties keep plain seeded loops, as `tests/money/money.test.mjs` does. 5.0.1 was younger than three days at install | T0-027 | approved |
| `unplugin-swc` | dev (declared by `@repo/test-support`) | MIT | two npm maintainers (egoist, hannoeru); 2.0.0 of 2026-09-21 | Compiles the server's tests with SWC so decorator metadata is emitted (ADR-0032 Decision 1, NestJS SWC recipe) | T0-027 | approved |
| `@swc/core` | dev (declared by `@repo/test-support`, the peer `unplugin-swc` needs) | Apache-2.0 | one npm maintainer (kdy1); 1.16.31 of 2026-12-15 | The SWC compiler `unplugin-swc` runs; one maintainer accepted by the founder as a dev-only dependency, 2026-12-19 (VERIFICATION_LOG.md). Its postinstall is refused in `allowBuilds` (pnpm-workspace.yaml gives the reason); the native binary comes from its optional dependencies | T0-027 | approved |
| `zod` | runtime (S-001 sample module and both arms) | MIT | one npm maintainer (colinhacks); 4.6.7 of 2026-10-12 | The Zod v4 contract source (ADR-0005); founder decision 2026-12-20, S-001 spike branch only | S-001 | approved |
| `@nestjs/core` | runtime (S-001 arm A, `apps/server`) | MIT | NestJS project, one npm publisher (nestjscore); 12.7.2 of 2026-12-16 | Arm A's framework (ADR-0004); founder decision 2026-12-20, S-001 spike branch only | S-001 | approved |
| `@nestjs/common` | runtime (S-001 arm A) | MIT | NestJS project, one npm publisher (nestjscore); 12.7.2 of 2026-12-16 | Arm A's decorators and pipes (ADR-0004); founder decision 2026-12-20, S-001 spike branch only | S-001 | approved |
| `@nestjs/platform-fastify` | runtime (S-001 arm A) | MIT | NestJS project, two npm maintainers; 12.7.2 of 2026-12-16 | Arm A's HTTP adapter (ADR-0004); founder decision 2026-12-20, S-001 spike branch only | S-001 | approved |
| `@nestjs/swagger` | runtime (S-001 arm A) | MIT | NestJS project, two npm maintainers; 12.1.3 of 2026-11-26 | Arm A's OpenAPI document (ADR-0005); founder decision 2026-12-20, S-001 spike branch only | S-001 | approved |
| `nestjs-zod` | runtime (S-001 arm A) | MIT | one npm maintainer (benlorantfy); 5.6.0 of 2026-11-08; declares `@nestjs/common` ^10 or ^11 only | The ADR-0005 bridge under test; installed on NestJS 12 with its unmet peers kept (founder decision 2026-12-20, S-001 spike branch only) | S-001 | approved |
| `reflect-metadata` | runtime (S-001 arm A) | Apache-2.0 | one npm maintainer (rbuckton); 0.2.2 of 2024-03-29 | The decorator metadata NestJS reads; founder decision 2026-12-20, S-001 spike branch only | S-001 | approved |
| `rxjs` | runtime (S-001 arm A) | Apache-2.0 | three npm maintainers; 7.8.2 of 2025-02-22 | A peer NestJS requires; founder decision 2026-12-20, S-001 spike branch only | S-001 | approved |
| `fastify` | runtime (S-001 arm B) | MIT | Fastify project, five npm maintainers; 5.12.10 of 2026-12-15 | Arm B's framework (the ADR-0004 fallback); founder decision 2026-12-20, S-001 spike branch only | S-001 | approved |
| `@fastify/swagger` | runtime (S-001 arm B) | MIT | Fastify project, two npm maintainers; 9.10.0 of 2026-12-10 | Arm B's OpenAPI document; founder decision 2026-12-20, S-001 spike branch only | S-001 | approved |
| `fastify-type-provider-zod` | runtime (S-001 arm B) | MIT | two npm maintainers (kibertoad, turkerd); 7.0.0 of 2026-06-24 | Arm B's Zod validation and serialization, the plain-Fastify alternative ADR-0005 names; founder decision 2026-12-20, S-001 spike branch only | S-001 | approved |
<!-- register:end -->

The test-support package's dependencies are the only rows on `main`: it is a development package that only tests import. T0-017 adds the storefront's rows. The rows with task S-001 exist only on the never-merged S-001 spike branch (founder decision 2026-12-20); T0-022 and T0-030 approve the real server dependencies. The spike's dev-only `openapi-typescript` 7.13.0 and `openapi-fetch` 0.17.0 (two and three npm maintainers) are recorded in `spikes/s-001/evidence/versions.json`.

## Imported storefront (to settle in T0-017)
T0-017 adds a row above for every runtime dependency of the imported storefront. The earlier prototype raised the questions below; any of these packages the imported storefront still declares is settled first. Licence facts here are recalled, not verified; T0-017 verifies them.

| Package | Question to settle |
|---|---|
| `gsap`, `@gsap/react` | Is the licence one of the allowed licences (MIT, BSD, Apache-2.0, ISC, MPL-2.0)? GSAP has its own licence text, not one of those. If it is not allowed, replace it with `motion` or CSS animation, or record an explicit exception by ADR. |
| `next-cloudinary` | Removed 2026-12-06 under ADR-0044. Images are served by `next/image` from the application origin; nothing calls an offshore image service. |
| `lenis`, `motion`, `next`, `react`, `react-dom` | Verify licence and maintainer health, then register. |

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
