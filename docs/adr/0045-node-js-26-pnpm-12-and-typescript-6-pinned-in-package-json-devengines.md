# ADR-0045: Node.js 26, pnpm 12 and TypeScript 6, pinned in package.json devEngines

Status: Proposed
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
- npm registry: pnpm 12 is the current major (12.0.0 on 2026-08-26, 12.29.0 on 2026-12-10). TypeScript 7.0 is the latest TypeScript, but `typescript-eslint` 8.75.0, which the strict zone needs (ADR-0031), accepts `typescript >=4.8.4 <6.1.0`; TypeScript 6.0.3 is the newest version inside that range.
- Tools that read the root `package.json` `devEngines` field: pnpm (`devEngines.runtime` and `devEngines.packageManager`, with `onFail: download`), Turborepo 2.11 (`devEngines.packageManager`), `actions/setup-node` from 6.3.0 (`devEngines.runtime` via `node-version-file: package.json`) and `pnpm/action-setup` 6 (`devEngines.packageManager`). Turborepo also needs a package-manager declaration in that file, so a separate version file would have to repeat the pnpm version.

## Decision
1. **Language and runtime:** TypeScript in strict mode (flag set in ADR-0033) on Node.js 26, the current LTS line, pinned to an exact release.
2. **TypeScript 6.0**, pinned to an exact release, until `typescript-eslint` supports TypeScript 7; then a new ADR moves to it.
3. **pnpm 12 workspaces** and **Turborepo** for task caching.
4. **One version file:** the root `package.json` `devEngines` field pins Node.js (`devEngines.runtime`) and pnpm (`devEngines.packageManager`) to exact versions, both with `onFail: download`. pnpm switches to the pinned pnpm and downloads the pinned Node.js, recording its checksum in `pnpm-lock.yaml`; CI reads the same field through `actions/setup-node` and `pnpm/action-setup`. No `.tool-versions`, `.mise.toml` or `.nvmrc` exists; `tools/check-hygiene.mjs` fails if either pin is not exact, if another version file or a `packageManager` field appears, or if a workflow or image pins a different version. `minimumReleaseAge` in `pnpm-workspace.yaml` holds every installed version, the Node.js runtime included, to at least three days old. Python tooling keeps its own `.python-version`.
5. **Initial pins:** Node.js 26.15.0, pnpm 12.29.0, TypeScript 6.0.3. Upgrades follow the update policy in TECH_STACK.md: one at a time, on a schedule, with the full suite.

## Consequences
- A developer needs only pnpm 12 installed; it fetches the pinned pnpm and Node.js for this repository. `npm` and `npx` refuse to run inside the repository on any other Node.js version, because they also read `devEngines.runtime`.
- Node.js 26 stays supported until 2029-04-30, past every planned stage of the first two years.
- TypeScript 7's faster native compiler is not used until the type-aware lint supports it.

## Revisit trigger
`typescript-eslint` supports TypeScript 7; Node.js 26 enters maintenance (2027-10-20); a tool in the chain stops reading `devEngines`.
