# S-001 report: NestJS on Fastify (arm A) against plain Fastify (arm B)

Spike date 2026-12-20. Branch `feat/s-001-server-stack-spike-nestjs-on-fastify-aga`, a draft that is never merged
(factory/DECISIONS.md, FD-001 item 11). The plan is the approved S-001 plan; the founder's decisions of 2026-12-18,
2026-12-19 and 2026-12-20 are applied as recorded in the run record.

## Decision asked of the founder

Under rule (4), **ADR-0004 changes and ADR-0005 changes**:

- **ADR-0004 (NestJS on Fastify):** no functional pass criterion counts against arm A (AC-8 is inconclusive because
  both arms fail it for an unknown route), but arm A **fails the relative benchmark rule (3)**. Its median p99 is
  16.50 ms against arm B's 3.33 ms, which is 4.96 times arm B's. That is 12.51 ms above the 20% allowance, and the larger run-to-run range is 7.24 ms, so p99 fails. Its median p95 is inconclusive (below).
  The worse outcome wins, so arm A fails rule (3).
- **ADR-0005 (the nestjs-zod bridge):** the nestjs-zod check failed. nestjs-zod 5.6.0 does not declare support for
  NestJS 12. ADR-0005 would change on that alone, and arm A also fails rule (3).

`node spikes/s-001/bench/judge.mjs` prints this verdict from `evidence/results.json`.

**Next step (docs/adr/README.md, lifecycle step 4):** a successor ADR supersedes ADR-0004, and a successor ADR
supersedes ADR-0005. ADR-0004 and ADR-0005 are not edited on this branch. You write the successors in your later
documentation pull request. Two choices are open for them:

1. whether the server stack becomes arm B, plain Fastify with an explicit composition root (the fallback in
   ADR-0004 Consequences);
2. what replaces the nestjs-zod bridge. Your answer of 2026-12-20 left this open. Under arm B the bridge is
   fastify-type-provider-zod, as built here.

A third decision stands apart from the other two: whether the `unplugin-swc` server preset and `@swc/core` are
removed by a successor ADR to ADR-0032 Decision 1. Neither arm needs the preset (see "Server preset"), so the answer
does not depend on which stack or bridge you choose.

## Pass criteria

Each row has a per-arm result and its evidence. Paths are relative to `spikes/s-001/`.

| Criterion | Arm A | Arm B | Evidence |
|---|---|---|---|
| Both arms on the branch (AC-1) | met | met | `apps/server` (arm A), `apps/s001-arm-fastify` (arm B, explicit root in its `main.ts` and `app.ts`) |
| Toolchain and flags; decorator flags only in arm A (AC-2) | met | met | [checks/toolchain.test.mjs](checks/toolchain.test.mjs) |
| No experimental feature (AC-3) | met | met | [checks/no-experimental.test.mjs](checks/no-experimental.test.mjs) |
| Same Zod v4 schemas and domain (AC-4) | met | met | [checks/shared-schemas.test.mjs](checks/shared-schemas.test.mjs) |
| OpenAPI 3.1 generated without boot errors (AC-5) | met | met | [evidence/openapi-arm-a.json](evidence/openapi-arm-a.json), [evidence/openapi-arm-b.json](evidence/openapi-arm-b.json), [checks/openapi.test.mjs](checks/openapi.test.mjs) |
| Nested schemas as named components (AC-6) | met | met | [checks/openapi.test.mjs](checks/openapi.test.mjs) |
| Clients type 201 and the 422/409 problem union (AC-7) | met | met | `packages/s001-clients/src/clients.test-d.ts` |
| Global handler: problem+json with the trace id (AC-8) | **not met** for an unknown route (met on every declared route) | **not met** for an unknown route (met on every declared route) | [evidence/problem-422-arm-a.http](evidence/problem-422-arm-a.http), [evidence/problem-422-arm-b.http](evidence/problem-422-arm-b.http); both arms fail it, so it is inconclusive under rule (4) (below the table) |
| Schema-breaking request gets 422 (AC-9) | met | met | `orders.test.ts` in each arm |
| Responses pass through the schema (AC-10) | met | met | `orders.test.ts` in each arm |
| Response validation ran in the measured build (AC-11) | met | met | [evidence/response-probe-arm-a.json](evidence/response-probe-arm-a.json), [evidence/response-probe-arm-b.json](evidence/response-probe-arm-b.json) |
| Every measured request returned its expected status (plan (2)) | met | met | [evidence/results.json](evidence/results.json) (no failed run in either arm) |
| nestjs-zod check (1) | **failed** | not applicable | [evidence/versions.json](evidence/versions.json), [evidence/install.log](evidence/install.log) |
| Relative benchmark rule (3) | **fails** (p95 inconclusive, p99 fails) | reference | "Benchmark results" below |

**Where rows AC-5 to AC-10 come from.** They are derived from check results, not entered by hand (your decision of
2026-12-20). `node spikes/s-001/bench/criteria.mjs` runs the OpenAPI checks (`checks/openapi.test.mjs`), the client
typecheck (`clients.test-d.ts`) and each arm's Vitest suite, and records every result per criterion and arm in
[evidence/criteria-checks.json](evidence/criteria-checks.json). `summarize.mjs` turns those into the rows of
`results.json`: a row is met when every check passes, not met when one fails, and inconclusive when it has no check.
AC-11 is read from the probe files. `S-001 AC-22 a failing check in arm A changes the criterion and the verdict`
(`bench/judge.test.mjs`) proves a failing check reaches the verdict, and `S-001 AC-22 the report's criteria rows match
results.json` proves this table matches `results.json`.

**AC-8 is inconclusive: both arms fail it for an unknown route.** A request to a route that does not exist
(`GET /api/nope`) gets the framework's default 404 body as `application/json`, not problem+json with a `traceId`:
arm A sends Nest's `{"message":"Cannot GET /api/nope","error":"Not Found","statusCode":404}` and arm B sends
Fastify's `{"message":"Route GET:/api/nope not found","error":"Not Found","statusCode":404}`. Both still set the
`Trace-Id` header. The benchmark never sent such a request. Each arm's `orders.test.ts` pins this with a known-gap
test (`S-001 AC-8 gap: an unknown route gets the framework default JSON 404, not problem+json (T0-030)`), and a
passing gap test makes the row not met. Neither arm's code was changed for it (your decision of 2026-12-20). Both arms
fail it in the same way, so under rule (4) it counts against neither arm and AC-8 is inconclusive. T0-030 builds the
real not-found handler.

## The nestjs-zod check (1)

- **Release-age rule:** on 2026-12-20 the release age (`minimumReleaseAge` 4320 minutes) allows @nestjs/core 12.7.2
  (published 2026-12-16). 12.7.3 was too young. So the current NestJS major is 12.
- **Arm A's versions:** @nestjs/core, @nestjs/common and @nestjs/platform-fastify 12.7.2, @nestjs/swagger 12.1.3,
  nestjs-zod 5.6.0 and zod 4.6.7. Each is the newest stable version the rule allows. nestjs-zod is still on major 5,
  so its major is no change to ADR-0005.
- **Declared peers:** nestjs-zod 5.6.0 declares `@nestjs/common ^10.0.0 || ^11.0.0` and
  `@nestjs/swagger ^7.4.2 || ^8.0.0 || ^11.0.0`. **Support for NestJS 12 is not declared, so the check fails.**
  Under rules (1) and (4), that failure alone affects ADR-0005 only.
- **Installed without overrides:** arm A installs with no override, `peerDependencyRules` or `packageExtensions`.
  `install.log` shows a frozen install, then exactly these unmet peers:
  - nestjs-zod's `@nestjs/common` and `@nestjs/swagger` (accepted by your answer of 2026-12-20);
  - openapi-typescript 7.13.0's `typescript ^5.x`, a dev peer accepted on this branch only;
  - `@typescript/native`, wanted by typescript-eslint, which is already on main.
- **No misbehaviour seen:** nestjs-zod 5.6.0 ran correctly on NestJS 12 in every arm A test and in the benchmark, so
  your fallback (stop if nestjs-zod breaks a criterion) was not triggered.
- **Release notes**, read by the orchestrating session on 2026-12-20 with `gh api` and `pnpm view`, not by the
  builder:
  - dist-tags: latest 5.6.0, next 5.0.0-beta.20250819T005332;
  - open requests for NestJS 12: issue #471 (2026-08-27), issue #515 (2026-11-14), and pull request #535
    (2026-12-09, open with merge conflicts);
  - last repository commit 2026-12-16; 1,886,951 weekly downloads;
  - releases page: https://github.com/BenLorantfy/nestjs-zod/releases;
  - the alternative zod-nest 3.11.2 declares NestJS below 13, but has 1 maintainer and 564 weekly downloads. It was
    not chosen.

## Reference machine (AC-15)

[evidence/machine.json](evidence/machine.json):

- **Host:** 11th Gen Intel Core i7-11800H @ 2.30 GHz, 16 logical CPUs, 15.7 GiB memory, Windows 11 Pro 10.0.26200.
- **Container runtime:** Docker 29.9.3 (Docker Desktop 4.100.1) on the WSL 2 kernel 6.6.87.2, cgroup v2. The VM had
  8 logical CPUs and 7.8 GiB.
- **Arm limits:** `--cpuset-cpus 0,1 --cpus 2 --memory 1g --memory-swap 1g`, identical in every run.
- **k6:** ran in its own container on CPUs 2–5.

## Protocol (plan (2), AC-16)

[bench/protocol.json](bench/protocol.json) fixed everything except the rate before any run.

- **Rate:** arm B's maximum, found by [bench/max-search.mjs](bench/max-search.mjs), was 2187 requests per second. The
  steps are in [evidence/max-search.json](evidence/max-search.json): 2250 dropped 70 iterations, while 2125 and 2187
  passed. The measured rate is 1093 per second, committed in `ad3d6bf` before the first measured run.
- **Each run:**
  - a fresh arm container, which resets the in-memory orders, from the tsc build with `NODE_ENV=production`;
  - 60 s of warm-up as a separate k6 scenario, excluded from the results, then 300 s measured;
  - `POST /api/orders` with 3 seeded lines from the 500-offer synthetic catalogue (seed 20261220) and a fixed
    synthetic Addis Ababa pin.
- **Order:** A1 B1 A2 B2 … A5 B5.
- **Every run passed its run checks:**
  - every request returned 201 with the expected total;
  - no request failed;
  - the server's created-order count equals warm-up plus measured iterations;
  - no run was repeated.
- **CPU time:** from the arm's cgroup `cpu.stat`. **Peak memory:** from its `memory.peak`.

The commands that produced the raw output are in [bench/HANDOFF.md](bench/HANDOFF.md), and their exit codes are in
[bench/HANDOFF-RESULTS.md](bench/HANDOFF-RESULTS.md). The raw output is in [evidence/raw/](evidence/raw/).

## Benchmark results (AC-18, AC-20)

Generated by `node spikes/s-001/bench/summarize.mjs` from the raw output. The background columns are the 10 s sample
taken outside the containers before each run.

| Arm | p95 median (ms) | p95 range | p99 median (ms) | p99 range | Errors | CPU time (s) | Peak memory (MiB) | Limiting resource | Failed runs |
|---|---|---|---|---|---|---|---|---|---|
| A | 1.45 | 0.27 | 16.50 | 7.24 | 0 | 1265.91 | 274.5 | no limit reached at this rate | none |
| B | 1.03 | 0.07 | 3.33 | 1.10 | 0 | 1088.59 | 223.3 | no limit reached at this rate | none |

| Run | p95 (ms) | p99 (ms) | Iterations | Dropped | Errors | Orders created | CPU (s) | Peak memory (MiB) | Background CPU (%) | Free memory before (MiB) | Passed |
|---|---|---|---|---|---|---|---|---|---|---|---|
| a1 | 1.63 | 18.04 | 327901 | 0 | 0 | 393482 | 265.31 | 274.5 | 6 | 6899.3 | yes |
| b1 | 1.09 | 3.33 | 327901 | 0 | 0 | 393482 | 227.08 | 215.6 | 3.4 | 6682.6 | yes |
| a2 | 1.49 | 16.50 | 327901 | 0 | 0 | 393483 | 255.14 | 253.8 | 3.9 | 6774.0 | yes |
| b2 | 1.04 | 3.28 | 327901 | 0 | 0 | 393482 | 215.11 | 200.2 | 3.3 | 7008.0 | yes |
| a3 | 1.45 | 20.68 | 327901 | 0 | 0 | 393482 | 249.11 | 251.7 | 2.9 | 7143.6 | yes |
| b3 | 1.02 | 2.30 | 327899 | 0 | 0 | 393480 | 217.67 | 219.1 | 3 | 7190.3 | yes |
| a4 | 1.35 | 13.44 | 327901 | 0 | 0 | 393482 | 247.63 | 252.0 | 2.8 | 7159.0 | yes |
| b4 | 1.03 | 3.34 | 327901 | 0 | 0 | 393482 | 217.04 | 220.0 | 3.1 | 6846.1 | yes |
| a5 | 1.44 | 14.03 | 327900 | 0 | 0 | 393480 | 248.72 | 255.9 | 3.3 | 6964.0 | yes |
| b5 | 1.02 | 3.40 | 327901 | 0 | 0 | 393482 | 211.69 | 223.3 | 4.6 | 6957.4 | yes |

**Limiting resource:** no limit was reached at this rate. Arm CPU use was 0.29–0.37 of the 2-CPU limit, arm memory
0.20–0.27 of 1 GiB, and k6 CPU about 0.20 of its 4 CPUs. See the threats to validity for what the CPU share means for
a single Node.js process.

## Pass rule (3)

| Percentile | Arm A median (ms) | Arm B median (ms) | 1.2 × arm B (ms) | Excess over 20% (ms) | Larger range (ms) | Result |
|---|---|---|---|---|---|---|
| p95 | 1.447 | 1.032 | 1.239 | 0.208 | 0.270 | inconclusive (excess below the range) |
| p99 | 16.502 | 3.328 | 3.993 | 12.509 | 7.240 | **fail** (excess at least the range) |

The worse outcome wins, so **arm A fails rule (3)**. `judge.mjs` applies the rule; `judge.test.mjs` tests it.

## Outcome (4) (AC-25)

- **ADR-0004 changes:** no functional criterion counts against arm A. AC-8 is inconclusive because both arms fail it
  (see "Pass criteria"). The benchmark criterion fails while arm B meets it, and a failure outweighs an inconclusive
  row, so ADR-0004 changes.
- **ADR-0005 changes:** the nestjs-zod check failed, and arm A also fails rule (3).

`node spikes/s-001/bench/judge.mjs` prints `adr0004: changes`, `adr0005: changes`, no criterion against arm A, and
`AC-8` inconclusive. The next step is in "Decision asked of the founder".

## Absolute budgets (AC-23)

T0-069's absolute latency budgets do not apply: T0-069 is `planned` in `docs/product/tasks.yaml` at the spike commit.
No absolute budget is judged here. Absolute capacity and cost per request wait for S-002.

## Server preset (AC-24)

[evidence/preset-arm-a.log](evidence/preset-arm-a.log) records arm A's Vitest suite twice, at commit 67a752b, when the
suite had 10 tests. The final review re-ran the current 13 tests both ways at a8bd6f6, and all 13 passed each time:

- with `@repo/test-support/server-preset`: 10 of 10 tests pass (13 of 13 at a8bd6f6);
- with `vitest.no-preset.config.mjs`, which has no preset: 10 of 10 tests pass (13 of 13 at a8bd6f6), including the constructor injection
  that relies on `design:paramtypes`.

So under Vitest 5 on Vite 8, arm A's tests do not need the `unplugin-swc` preset. Arm B has no decorators and no
decorator metadata at all. Either way, the chosen arm does not need the preset, so by your decision of 2026-12-19 a
successor ADR to ADR-0032 Decision 1 removes the preset and `@swc/core`.

## Logging and tracing (AC-14)

Before `packages/telemetry` (T0-024) exists, "the same logging and tracing" means the following, in both arms:

- Fastify's built-in pino logger at level `info`, with default request logging and no request or response bodies;
- one shared trace-id hook: it reuses the trace-id of a valid incoming W3C `traceparent`, or else generates one, and
  sets the `Trace-Id` header and the problem `traceId`;
- no OpenTelemetry SDK or exporter.

Arm A keeps Nest's own logger at warn and error only. Built in process with `LOGGER_OPTIONS`, both arms write the same
two pino lines for one order, with no `lat`, `lng`, `body` or `payload` field (`S-001 AC-14 one order writes the same
two pino request lines`, in each arm's `orders.test.ts`). All data is synthetic.

The captured benchmark logs are incomplete; see "Threats to validity".

## Arm A lint exceptions

These count as a cost of arm A for ADR-0004 (your decision of 2026-12-20). `biome.json` accepts no comments, so the
reason for each exception is recorded here instead.

| Exception (`apps/server/**` only) | Why NestJS needs it | Evidence |
|---|---|---|
| `javascript.parser.unsafeParameterDecoratorsEnabled: true` | Nest reads controller arguments and injection tokens from parameter decorators (`@Body`, `@Headers`, `@Inject`); Biome cannot parse them without the flag | Without it, `biome ci` reported parse errors in `orders.controller.ts` and `orders.providers.ts` |
| `style/useImportType: off` | Nest resolves a constructor parameter from `design:paramtypes`, which tsc emits only for a value import | Biome's safe fix changed `import { OrderPlacement }` to `import type`; Nest then failed at boot with "Nest can't resolve dependencies of the OrdersController (?)" |
| `complexity/noStaticOnlyClass: off` | `@Module` decorates a class, and the module is built through a static factory (`AppModule.with`) | Biome reported the rule on `app.module.ts` |
| naming rule relaxed for the `$ref` key only (`match` pattern on object literal properties) | `@nestjs/swagger` takes an OpenAPI reference object, whose key is `$ref` by the OpenAPI specification | Biome reported the naming rule on `orders.controller.ts`; a probe showed `$other` and `bad_name` are still rejected |

The generated clients (`packages/s001-clients/src/arm-*.d.ts`) are also excluded from lint and format. That applies
to both arms: openapi-typescript chooses those names, not us.

## Other differences found

- **Component names:** arm A's OpenAPI components for responses carry an `_Output` suffix (`Order_Output`,
  `Money_Output`). This is nestjs-zod's split of input and output schemas. Arm B names them `Order` and `Money`. The
  generated client types differ by those names only.
- **No decorator machinery in arm B:** arm B needs no decorator flags, no `reflect-metadata` and no lint exceptions.
  Its composition root is explicit code.
- **Install-time telemetry:** `@nestjs/swagger` brings `@scarf/scarf` through `swagger-ui-dist`. Its install-analytics
  postinstall is blocked in `pnpm-workspace.yaml` (your decision of 2026-12-20).

## Threats to validity

- **The deciding p99 comes from a minority of slow seconds, whose cause was not diagnosed.** ADR-0004 changes on p99
  alone: p95 is inconclusive and no functional criterion counts against arm A. Within a typical second the two arms
  are about 2 times apart, not 5: the median per-second p99 is 2.33–2.56 ms for arm A and 1.23–1.28 ms for arm B
  (`raw/*/per-second.json`). The pooled 5 times comes from slow seconds: 37–41 seconds per arm A run have a p99 above
  10 ms, against 20–26 per arm B run, with per-second maxima up to about 111 ms (A) and 91 ms (B). The pattern fits
  garbage-collection pauses. The sample's in-memory `OrderDesk` keeps the newest 100,000 orders and evicts old ones
  continuously (`packages/s001-sample/src/domain.ts:40`), and arm A's peak memory was 252–275 MiB against
  200–223 MiB for arm B. No GC trace was taken, so this cause is not proven. A server backed by a database would not
  carry that in-memory load, so the 5 times ratio may not hold in production; the 2 times gap in typical seconds is
  the more conservative reading. Either way arm A is slower, and the rule as written fails it.
- **The VM's CPU count was raised during setup.** The first smoke attempts failed before sending a request because
  the WSL 2 VM had 4 processors, so the arm and k6 cpusets could not both be met. With your approval the VM was
  raised to 8 processors, Docker was restarted, `--build` was run again, and both smoke runs passed.
  `machine.json` records `vmLogicalCpus` 8. The limit is set back to 4 after the benchmark.
- **One maximum-search step hung.** The 4000 per second step hung the k6 container for about 13 minutes before Docker
  ended it. That step failed either way, and every later step ran normally.
- **What the CPU share means.** One Node.js process runs JavaScript on one thread, so the "share of the 2-CPU limit"
  understates how busy that thread was. Arm A's 0.35 share is about 0.7 of one core. A higher rate may hit the
  single thread before the cgroup limit.
- **CPU time includes startup.** The cgroup counters cover the whole container life, including boot and warm-up, not
  only the measured 300 s.
- **Docker Desktop on Windows.** Arm and k6 ran in Docker Desktop's WSL 2 VM, not on bare Linux. Both arms shared the
  same conditions, which the relative rule allows. Background CPU before each run was 2.8–6.0%, shown per run above.
- **Each captured server log keeps only about 53% of its request lines; the earliest were dropped.** You accepted
  this on 2026-12-20, and no run is repeated.
  - `container.log` keeps every line except the per-request lines, which become a count (your decision of
    2026-12-20).
  - Every run created about 393,480 orders, but each `container.log` counts only about 209,100 pairs of request
    lines, about 53%. The earliest lines are the ones missing: the startup "Server listening" line is gone, and only
    one status-200 line (the stats probe at the end) remains. The AC-26 check therefore covers only the last part of
    each run.
  - `run.mjs` read the log once, with `docker logs`, after the run. The likely cause is Docker's log rotation for the
    container, but that is not confirmed, because agents may not run docker.
  - The latency figures come from k6, not from these logs, so they are unaffected. The arms wrote every line during
    the run, so the cost of logging is in both arms' latencies; only the record of it is incomplete.
  - Built in process, both arms write the same two request lines per order (incoming request and request completed,
    at `info`, no bodies), so arm A cannot log less than arm B (`S-001 AC-14 one order writes the same two pino
    request lines`, in each arm's `orders.test.ts`).
  - `.gitignore` (`*.log`) kept the ten `container.log` files out of the first raw-output commit. The orchestrating
    session committed them in e403a3a ("test(spike): commit the s-001 container logs", not the builder's commit).
    `S-001 AC-19` and `S-001 AC-26` read what git tracks (`git ls-files`), not the working tree.
- **Shared code changed after the benchmark.** `packages/s001-sample/src/trace-id.ts` now rejects an all-zero
  `traceparent` parent id, as W3C Trace Context requires, and generates a new trace id instead (commit 3543949, with
  a test in `trace-id.test.ts`). The change came from the test audit, after the measured runs, so it is not in the
  measured images. The measured path is otherwise unchanged: k6 sends no `traceparent`, so every measured request
  took the generate branch, which this change does not touch.
- **Structural OpenAPI check.** OpenAPI 3.1 conformance is a structural check: the version field, `$ref` resolution,
  no 3.0-only keywords, and the required responses. It is not an ajv validation against the official OAS 3.1 JSON
  Schema, because ajv is not an approved dependency and the schema could not be fetched. You accepted this on
  2026-12-20.
- **Docs not read.** The k6 API and the `node:26.15.0-slim` image were not checked against their documentation,
  because web fetches were refused. The smoke runs and the measured runs exercised them, and every run passed its
  checks.
- **Recorder not committed.** The recorded 422 exchanges were made in process, with Fastify inject, from each arm's
  built `dist/`, by a scratch script that is not committed.
