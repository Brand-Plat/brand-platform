// `pnpm test:int` (ADR-0032 Decision 2): the integration tests, the *.int.test.ts files, against one PostgreSQL that
// Testcontainers starts in Docker. Without Docker it fails and says so. With a filter (`pnpm test:int -- <name>`) it
// runs only the files whose path contains it, and fails when none does. It takes no Vitest option
// (tools/test/run-filtered.mjs).
// Usage: node tools/test/run-int.mjs [-- <file filter>...]
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runFiltered, vitestArgsFor } from './run-filtered.mjs';

const CONFIG = 'tools/test/vitest.int.config.mjs';

/** testcontainers/ryuk 0.14.0, which removes the PostgreSQL container when a run is killed; pinned like PostgreSQL. */
export const RYUK_IMAGE = 'testcontainers/ryuk@sha256:7c1a8a9a47c780ed0f983770a662f80deb115d95cce3e2daa3d12115b8cd28f0';

export const vitestArgs = (args) => vitestArgsFor(CONFIG, args);

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const env = { ...process.env, RYUK_CONTAINER_IMAGE: RYUK_IMAGE };
  runFiltered({ name: 'pnpm test:int', tests: 'integration tests', config: CONFIG, env });
}
