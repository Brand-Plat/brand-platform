# ADR-0053: Architecture tests read the import graph with the TypeScript compiler

Status: Proposed
Stage: 0
Date: 2026-12-20
Owner: Repository owner
Supersedes: None
Superseded by: None
RFC/Issue: T0-011

## Context
ADR-0031 Decision 5 leaves module and layer boundaries to dependency-cruiser (`pnpm test:arch`, T0-011). Before adding it, `docs/security/SUPPLY_CHAIN.md` and AGENTS.md require a maintainer-health check, and a dependency with a single maintainer needs the founder's decision. dependency-cruiser is healthy (MIT, released 2026-12-08), but one person wrote almost all of it. The rules T0-011 needs are listed in `docs/testing/TEST_INFRASTRUCTURE.md`:
- domain purity;
- no deep cross-module imports;
- no upward imports;
- no frontend imports of server code;
- no module that ARCHITECTURE.md does not list.

Each of these is a question about one file's import specifiers and its folder. The founder added one more rule: VAT is computed only in `packages/domain-et`. The TypeScript compiler, already a workspace dependency, answers all of these in about 170 lines.

## Decision
1. `pnpm test:arch` runs `tools/test-arch.mjs`. It parses every source file under `apps/` and `packages/` with the TypeScript compiler API and checks the six rules above, `vat-outside` included.
2. No new dependency is added for architecture tests. If the rules grow past what an import list and a folder can answer, such as cycles or transitive reachability, a new ADR decides between dependency-cruiser and extending the script.
3. `tests/fixtures/arch/violations/` holds one fixture per rule, and each fixture fails with exactly that rule. `tests/fixtures/arch/ok/` passes (G-015).
4. On acceptance, ADR-0031 Decision 5 is superseded only in its choice of tool: boundaries still belong to neither Biome nor ESLint.

## Consequences
- The boundary rules have no supply-chain cost, and they run wherever node and the workspace's TypeScript run.
- The script is ours to maintain. Its fixtures and tests (`tests/arch/test-arch.test.mjs`) are what keep it right.
- AGENTS.md no longer states the boundary rules as prose: the gate enforces them.

## Revisit trigger
A boundary rule that needs the whole import graph (cycles, layers reached transitively), or the script growing past about 400 lines.
