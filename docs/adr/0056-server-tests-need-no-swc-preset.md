# ADR-0056: Server tests need no SWC preset

Status: Accepted
Stage: 0
Date: 2026-12-24
Owner: Repository owner
Supersedes: ADR-0032 (in part: the second sentence of Decision 1)
Superseded by: None
RFC/Issue: S-001

## Context
ADR-0032 Decision 1 says the NestJS server needs `unplugin-swc` in its Vitest config so decorator metadata is emitted. T0-027 built it as `@repo/test-support/server-preset`. The founder decided on 2026-12-19 that if the chosen server has no decorators, or Vite alone is enough, a superseding ADR drops the preset. S-001 (AC-24) found that NestJS's tests passed without the preset under Vitest 5 on Vite 8, and ADR-0054 chose plain Fastify, which has no decorators at all.

## Decision
The server's Vitest config uses Vite's default transform. T0-167 removes the `./server-preset` export of `@repo/test-support`, the `unplugin-swc` and `@swc/core` dev dependencies and their dependency-register rows, the `@swc/core` entry in `allowBuilds`, and `tests/test-stack/server-preset.test.mjs`. The rest of ADR-0032 stands.

## Consequences
Two dev dependencies and one native install script fewer. If decorators ever return, the preset comes back only through a new ADR.

## Revisit trigger
A decision that reintroduces decorators or decorator metadata in any package.
