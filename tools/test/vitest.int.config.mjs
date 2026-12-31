// The config of `pnpm test:int` (G-032, tools/test/run-int.mjs). It has no projects, so the global setup runs once and every
// file shares one PostgreSQL; each file clones its own database (packages/test-support/src/postgres/).
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  root: fileURLToPath(new URL('../..', import.meta.url)),
  test: {
    include: ['{packages,apps}/**/*.int.test.ts'],
    // the property run settings every unit project has too (FC_PROFILE and FC_SEED, docs/testing/TEST_INFRASTRUCTURE.md section 2)
    setupFiles: [fileURLToPath(new URL('../../packages/test-support/src/setup.ts', import.meta.url))],
    globalSetup: [fileURLToPath(new URL('int-global-setup.mjs', import.meta.url))],
    testTimeout: 20_000,
  },
});
