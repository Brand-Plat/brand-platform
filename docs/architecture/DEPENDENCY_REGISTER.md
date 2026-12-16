# Dependency register

Stage: `[0]`. One row per runtime dependency declared under `apps/` or `packages/`, as TECH_STACK.md "Dependency policy" item 7 requires. `tools/check-hygiene.mjs` compares this table with every `package.json` under those folders: a runtime dependency with no row, or a row with no declaring package, fails the check. Development tools (Tier 2) and operations tools (Tier 3) are not listed here; they are listed in TECH_STACK.md and their licences are checked by the licence scan.

Row format: `| package | tier | licence | maintainers and last release | why not our own code | task | status |`. Status is `approved` or `review`. A package marked `review` may not be declared in a package under `packages/` or in `apps/server`.

<!-- register:start -->
| Package | Tier | Licence | Maintainers and last release | Why not our own code | Task | Status |
|---|---|---|---|---|---|---|
<!-- register:end -->

No runtime dependency exists yet: the workspace has only `packages/config-ts`, which has none. T0-017 adds the storefront's rows.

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
| `yaml` 2.9.1 | dev | ISC | one maintainer (eemeli), no dependencies; 2026-09-11 | Parses the factory's YAML and rejects duplicate keys, which the Open Factory Spec requires and PyYAML does not (factory/DECISIONS.md); one maintainer accepted by the founder, 2026-12-16 | T0-094 | approved |
