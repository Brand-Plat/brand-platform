# ADR-0045: Node.js 26, pnpm 12 and TypeScript 7, pinned in package.json devEngines

Status: Accepted
Stage: 0
Date: 2026-12-15
Owner: Repository owner
Supersedes: ADR-0003
Superseded by: None
RFC/Issue: T0-010

## Context
ADR-0003 chose TypeScript in strict mode on the current Node.js LTS, pnpm workspaces and Turborepo, with versions pinned in `.tool-versions`. The repository instead had a `.mise.toml` pinning Node.js 22, which is in maintenance until its end of life on 2027-04-30. Founder decision A5 delegates the choice of the Node.js LTS line and the pnpm major to T0-010.

Facts checked on 2026-12-15:
- Node.js release schedule (nodejs.org `index.json` and the nodejs/Release `schedule.json`): Node.js 26 has been Active LTS since 2026-10-28, maintenance from 2027-10-20, end of life 2029-04-30; its latest release is 26.15.0 (2026-12-07). Node.js 24 entered maintenance on 2026-10-20.
- npm registry: pnpm 12 is the current major (12.0.0 on 2026-08-26, 12.29.0 on 2026-12-10). TypeScript 7.0.2 (2026-07-08) is the latest TypeScript. Its package ships the native `tsc` and only unstable API entry points (`unstable/*`), not the TypeScript 6 compiler API that lint tools call.
- `typescript-eslint`, which the strict zone needs (ADR-0031), accepts `typescript >=4.8.4 <6.1.0` in every release up to 8.76.1-alpha.6, and its parser throws on TypeScript 7. Its experimental native backend needs a TypeScript 7.1 nightly. The TypeScript 7.0 announcement gives the supported way to run both: the `@typescript/typescript6` package, installed under the name `typescript`, re-exports the TypeScript 6.0 API for such tools, and TypeScript 7 installed under an alias provides `tsc`.
- Tools that read the root `package.json` `devEngines` field: pnpm (`devEngines.runtime` and `devEngines.packageManager`, with `onFail: download`), Turborepo 2.11 (`devEngines.packageManager`), `actions/setup-node` from 6.3.0 (`devEngines.runtime` via `node-version-file: package.json`) and `pnpm/action-setup` 6 (`devEngines.packageManager`). Turborepo also needs a package-manager declaration in that file, so a separate version file would have to repeat the pnpm version.

## Decision
1. **Language and runtime:** TypeScript in strict mode (flag set in ADR-0033) on Node.js 26, the current LTS line, pinned to an exact release.
2. **TypeScript 7 checks the code.** `@typescript/native` (`npm:typescript@7.0.2`) provides `tsc`, which every package's `typecheck` script and the type-check gate run. `typescript` is `npm:@typescript/typescript6`, which re-exports the TypeScript 6.0 API, and nothing but tools that need that API reads it: `typescript-eslint` for the strict zone and `tools/check-test-quality.mjs`. When `typescript-eslint` supports the TypeScript 7 API, the alias goes and `typescript` becomes TypeScript 7.
3. **pnpm 12 workspaces** and **Turborepo** for task caching.
4. **One version file:** the root `package.json` `devEngines` field pins Node.js (`devEngines.runtime`) and pnpm (`devEngines.packageManager`) to exact versions, both with `onFail: download`. pnpm switches to the pinned pnpm and downloads the pinned Node.js, recording its checksum in `pnpm-lock.yaml`; CI reads the same field through `actions/setup-node` and `pnpm/action-setup`. No `.tool-versions`, `.mise.toml` or `.nvmrc` exists; `tools/check-hygiene.mjs` fails if either pin is not exact, if another version file or a `packageManager` field appears, or if a workflow or image pins a different version. `minimumReleaseAge` in `pnpm-workspace.yaml` holds every installed version, the Node.js runtime included, to at least three days old. Python tooling keeps its own `.python-version`.
5. **Initial pins:** Node.js 26.15.0, pnpm 12.29.0, TypeScript 7.0.2 for `tsc`, and `@typescript/typescript6` 6.0.2 (bringing TypeScript 6.0.3) for the API. Upgrades follow the update policy in TECH_STACK.md: one at a time, on a schedule, with the full suite.

## Consequences
- A developer needs only pnpm 12 installed; it fetches the pinned pnpm and Node.js for this repository. `npm` and `npx` refuse to run inside the repository on any other Node.js version, because they also read `devEngines.runtime`.
- Node.js 26 stays supported until 2029-04-30, past every planned stage of the first two years.
- Type checking uses TypeScript 7's native compiler. The strict-zone lint still builds its type information with TypeScript 6.0. TypeScript states that code which compiles cleanly on 6.0 with `stableTypeOrdering` compiles the same on 7.0, so the shared base sets `stableTypeOrdering` (required by `tools/check-tsconfig.mjs`), and `tests/scaffold/gates.test.mjs` runs both compilers on the same fixtures and requires the same result.
- Only the root `package.json` may declare a TypeScript package (`tools/check-hygiene.mjs`): a workspace package's own `node_modules/.bin` comes first, so a TypeScript there would replace the pinned `tsc` for that package.
- `typescript-eslint` declares `@typescript/native` as an optional peer for its experimental native backend, wanting a 7.1 nightly. pnpm links our 7.0.2 into that slot and reports the range as unmet; the backend loads only when switched on, which this repository does not do.

## Revisit trigger
`typescript-eslint` supports the TypeScript 7 API (then drop the alias); Node.js 26 enters maintenance (2027-10-20); a tool in the chain stops reading `devEngines`.
