# Dependency register

Stage: `[0]`. One row per runtime dependency declared under `apps/` or `packages/`, as TECH_STACK.md "Dependency policy" item 7 requires. `tools/check-hygiene.mjs` compares this table with every `package.json` under those folders: a runtime dependency with no row, or a row with no declaring package, fails the check. Development tools (Tier 2) and operations tools (Tier 3) are not listed here; they are listed in TECH_STACK.md and their licences are checked by the licence scan.

Row format: `| package | tier | licence | maintainers and last release | why not our own code | task | status |`. Status is `approved` or `review`. A package marked `review` may not be declared in a package under `packages/` or in `apps/server`.

<!-- register:start -->
| Package | Tier | Licence | Maintainers and last release | Why not our own code | Task | Status |
|---|---|---|---|---|---|---|
<!-- register:end -->

No package is registered yet because the monorepo scaffold (T0-010) does not exist. The first rows are added by T0-010 and T0-017.

## Imported storefront (to settle in T0-017)
T0-017 adds a row above for every runtime dependency of the imported storefront. The earlier prototype raised the questions below; any of these packages the imported storefront still declares is settled first. Licence facts here are recalled, not verified; T0-017 verifies them.

| Package | Question to settle |
|---|---|
| `gsap`, `@gsap/react` | Is the licence one of the allowed licences (MIT, BSD, Apache-2.0, ISC, MPL-2.0)? GSAP has its own licence text, not one of those. If it is not allowed, replace it with `motion` or CSS animation, or record an explicit exception by ADR. |
| `next-cloudinary` | Removed 2026-12-06 under ADR-0044. Images are served by `next/image` from the application origin; nothing calls an offshore image service. |
| `lenis`, `motion`, `next`, `react`, `react-dom` | Verify licence and maintainer health, then register. |

## Root devDependencies (testing and E2E)
None yet. T0-010 adds the root development tools (for example the E2E runner and the accessibility engine) with a row each here, in the same format as the register.
