// The config of `pnpm test:contract` (G-021, tools/test/run-contract.mjs). The root config runs the same files in
// `pnpm test`.
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  root: fileURLToPath(new URL('../..', import.meta.url)),
  test: {
    include: ['{packages,apps}/**/*.contract.test.ts'],
    // the property run settings every unit project has too (FC_PROFILE and FC_SEED, docs/testing/TEST_INFRASTRUCTURE.md section 2)
    setupFiles: [fileURLToPath(new URL('../../packages/test-support/src/setup.ts', import.meta.url))],
    testTimeout: 20_000,
  },
});
