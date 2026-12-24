# ADR-0054: Plain Fastify 5 with an explicit composition root; domain code framework-free

Status: Accepted
Stage: 0
Date: 2026-12-24
Owner: Repository owner
Supersedes: ADR-0004; ADR-0001 (in part: "NestJS application"); ADR-0033 (in part: the decorator-flag sentence of Decision 1); ADR-0052 (in part: Decision 3)
Superseded by: None
RFC/Issue: S-001

## Context
ADR-0004 chose NestJS on the Fastify adapter, gated on spike S-001, and named plain Fastify with an explicit composition root as the fallback. S-001 (draft PR #80, reviewed at `f5bee11`, never merged; `spikes/s-001/REPORT.md`) built both arms on one shared sample module and measured them with the same limits, logger, image base and load, alternating five runs each at half of plain Fastify's maximum rate.

- Rule (3) of S-001 required arm A's median p95 and p99 to be within 20% of arm B's. p99 failed: 16.50 ms against 3.33 ms, an excess of 12.5 ms against a 7.24 ms run-to-run range. p95 was inconclusive (1.447 against 1.032 ms). Every NestJS run was slower than every plain Fastify run on p95, on mean latency and on typical-second p99. `node spikes/s-001/bench/judge.mjs` prints `adr0004 changes`.
- The size of the gap is less certain than its direction. Most of the p99 gap comes from a minority of slow seconds, probably garbage collection under the sample's in-memory store, which was not diagnosed. The defensible size is 1.36 times on mean latency (0.31 ms per request) and 1.40 times on p95 (0.41 ms), from the medians in `evidence/raw/*/summary.json`, and about 2 times on typical-second p99, the report's own reading.
- NestJS also cost: decorator flags and `reflect-metadata`, `rxjs`, four Biome exceptions in `apps/server`, an install-analytics postinstall arriving through `@nestjs/swagger`, 16% more CPU and 23% more peak memory, and a Zod bridge that does not support the current NestJS major (ADR-0005, superseded by ADR-0055).
- The founder delegated the decision to an independent reviewer on 2026-12-24 and accepts it by merging this ADR (`docs/testing/VERIFICATION_LOG.md`).

## Decision
1. **Framework.** `apps/server` runs on `fastify` 5, pinned exactly (S-001 tested 5.12.10), with no dependency-injection container package and no decorators. `experimentalDecorators` and `emitDecoratorMetadata` are allowed nowhere; G-006 enforces it once T0-167 lands.
2. **Modules.** Modules live in `apps/server/src/modules/<name>/{domain,infra,http}`, as in ADR-0001. Each module's `index.ts` exports one factory, `create<Name>Module(deps)`, which returns `{ facade, routes?, jobs? }`. `deps` is a typed object holding the facades of the modules it uses and the ports it needs (clock, ids, database and `TransactionContext`, event bus or job queue, logger). Modules reach each other only through a facade passed in, or through events (ADR-0038). Domain code imports no `fastify`, `kysely` or framework package. ADR-0053's architecture tests apply unchanged.
3. **Composition root.** Only `apps/server/src/composition-root.ts` calls the module factories, in dependency order, so a dependency cycle cannot be written. Configuration is parsed once (T0-015) and passed in; nothing else reads `process.env`.
4. **Entrypoints.** `src/main.ts` builds the root, registers each module's `routes` as an encapsulated plugin under `/api`, and registers at the root a trace-id hook, `setErrorHandler` and `setNotFoundHandler`. `src/worker.ts` builds the same root and runs only the jobs, with no listener.
5. **Lifecycle.** The root opens resources in order, and its `stop()`, attached to Fastify's `onClose`, closes them in reverse. On SIGTERM or SIGINT the process stops accepting, drains, closes, and exits non-zero if a timeout passes first.
6. **Request scope and tests.** Request-scoped values are passed as arguments, never held in module state. Tests call the factories with fakes and use `app.inject()`.

## Consequences
- What NestJS gave must now be written or chosen: wiring is about one line per module in the root; lifecycle and shutdown are about 30 lines of our own; `createApplicationContext` becomes `worker.ts`; guards, pipes and filters become Fastify hooks and handlers; health routes, configuration and scheduling come from our own routes, T0-015 and ADR-0038.
- NestJS's conventions are replaced by a written module template and the first module as its example (T0-030), plus the architecture tests. Consistency rests on those and on ADR-0053, which is still Proposed.
- Knip sees all wiring as plain imports, so ADR-0033's Knip consequence about NestJS dependency injection no longer applies.
- ADR-0001's "One deployable NestJS application" now reads "one deployable Node.js application on Fastify"; its other decisions stand. ADR-0033's decorator-flag allowance and ADR-0052 Decision 3, which existed only for NestJS, no longer apply.
- S-001's arm B is spike code: T0-030 rewrites the bootstrap with tests rather than copying it.
- Alternatives rejected: NestJS 12 (failed rule (3), and its Zod bridge does not support it); the NestJS 11 line (an older major, not measured); NestJS with `zod-nest` (one maintainer, very low use); a dependency-injection container on Fastify (hidden wiring, not measured).

## Revisit trigger
A Fastify major release (6.0.0-rc.0 was published on 2026-12-23, checked on npm on 2026-12-24), a measured latency or memory budget (T0-069, S-002) that plain Fastify misses, or module consistency failing in review despite the template and architecture tests.
