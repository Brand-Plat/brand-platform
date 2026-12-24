# ADR-0033: Code-quality gates for agent-written code: strict TypeScript flags, Knip, jscpd, complexity limits and hygiene checks

Status: Accepted (decorator-flag allowance superseded by ADR-0054)
Stage: 0
Date: 2026-12-04
Owner: Repository owner
Supersedes: None
Superseded by: ADR-0054 (in part)
RFC/Issue: None

## Context
AGENTS.md and DEFINITION_OF_DONE.md already say: no dead code, no commented-out code, no TODO without a task ID, no unused dependency, no invented APIs. Those are rules a reviewer must remember; agent-written code needs them enforced by tools, because the typical failures are unused exports left behind, duplicated blocks instead of reuse, imports of packages that were never declared, deeply nested functions, and weakened compiler settings. Evidence: tool documentation read on 2026-12-04, not executed; T0-010 and T0-026 run each gate against fixtures.

## Decision
1. **TypeScript flag set**, required in the shared base `packages/config-ts/base.json` and not weakened by any extending file: `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noImplicitOverride`, `noImplicitReturns`, `noFallthroughCasesInSwitch`, `noUnusedLocals`, `noUnusedParameters`, `verbatimModuleSyntax`, `isolatedModules`, `forceConsistentCasingInFileNames`, `noUncheckedSideEffectImports`, `allowUnreachableCode: false`, `allowUnusedLabels: false`. `experimentalDecorators` and `emitDecoratorMetadata` are allowed only in `apps/server`, where NestJS needs them. `tools/check-tsconfig.mjs` enforces this.
2. **Unused code:** Knip finds unused files, unused exports, unused and unlisted dependencies across the workspaces (verified: it covers all four and understands pnpm workspaces). It runs in `pull request` and fails on any finding. Entry points per workspace (for NestJS, module and bootstrap files) are configured in T0-010; false positives are fixed in `knip.json` with a reason, never by an ignore comment in source.
3. **Duplication:** jscpd with a repository threshold of 3 per cent, minimum 5 lines and 50 tokens, import lines ignored, tests, generated code and migrations excluded. The strict zone has a threshold of 1 per cent. T0-010 runs both the Node (v4) and Rust (v5) engines on the repository and keeps one; both read `.jscpd.json` (verified).
4. **Complexity:** Biome `noExcessiveCognitiveComplexity` as an error, maximum 15 (its documented default) in general code and 10 in the strict zone (verified: option `maxAllowedComplexity`, default 15, not enabled by default). A function-length rule from Biome's complexity group is enabled in T0-010 once its option names are confirmed against the pinned version.
5. **Hygiene checks** (`tools/check-hygiene.mjs`, no dependencies): a `TODO`, `FIXME`, `HACK` or `XXX` must be written `TODO(T0-041): …` with an ID that exists in the task files; commented-out code is rejected by a heuristic (a comment line that parses as a statement); `@ts-ignore` is banned and `@ts-expect-error` needs a reason; an `eslint-disable` in the strict zone needs a reason; source imports must be declared in the nearest `package.json`; every runtime dependency under `apps/` and `packages/` has a row in the dependency register (ADR-0042); no direct dependency from a git URL or tarball.
6. **Tests of the gates:** each gate has a failing fixture and a passing fixture; the gate catalogue (docs/testing/QUALITY_GATES.md) fails if a gate has none.
7. **Not adopted:** SonarQube (hosted or self-hosted server for one developer), CodeClimate and similar services that receive source, and any tool that sends source or metrics offshore.

## Consequences
- The most common agent shortcuts fail mechanically, before review.
- Heuristic checks (commented-out code, duplication) have false positives. The remedy is to fix the code or the configuration with a reason, not to disable the gate.
- Knip needs entry-point configuration for NestJS dependency injection; until T0-010 proves it, the gate may be advisory for one release candidate and then blocking.

## Revisit trigger
Knip or jscpd false-positive rate makes pull requests wait without finding real problems for a month: tune, then review the tool. Biome ships a commented-code or unused-export rule that matches these: drop the duplicate.
