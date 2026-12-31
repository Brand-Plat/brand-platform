// `pnpm test:int` (ADR-0032 Decision 2): the integration tests, the *.int.test.ts files, against one PostgreSQL that
// Testcontainers starts in Docker. Without Docker it fails and says so. With a filter (`pnpm test:int -- <name>`) it
// runs only the files whose path contains it, and fails when none does. It takes no Vitest option, because some of them
// (--passWithNoTests, --help, -t) exit 0 without running a test (docs/testing/TEST_INFRASTRUCTURE.md section 1).
// Usage: node tools/test/run-int.mjs [-- <file filter>...]
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

/** testcontainers/ryuk 0.14.0, which removes the PostgreSQL container when a run is killed; pinned like PostgreSQL. */
export const RYUK_IMAGE = 'testcontainers/ryuk@sha256:7c1a8a9a47c780ed0f983770a662f80deb115d95cce3e2daa3d12115b8cd28f0';

const CONFIG = 'tools/test/vitest.int.config.mjs';
const filtersOf = (args) => (args[0] === '--' ? args.slice(1) : args);
export const vitestArgs = (args) => ['run', '--config', CONFIG, ...filtersOf(args)];

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const option = filtersOf(process.argv.slice(2)).find((arg) => arg.startsWith('-'));
  if (option) {
    console.error(`pnpm test:int takes file filters only, not ${option}; for a Vitest option run: pnpm exec vitest run --config ${CONFIG} ${option}`);
    process.exit(1);
  }
  const vitest = path.join(ROOT, 'node_modules/vitest/vitest.mjs');
  const env = { ...process.env, RYUK_CONTAINER_IMAGE: RYUK_IMAGE };
  const { status } = spawnSync(process.execPath, [vitest, ...vitestArgs(process.argv.slice(2))], { cwd: ROOT, stdio: 'inherit', env });
  console.log(status === 0 ? 'pnpm test:int: the integration tests passed' : 'pnpm test:int: failed');
  process.exit(status ?? 1);
}
