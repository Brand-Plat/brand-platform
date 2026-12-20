// Arm B's project of the root Vitest config; its floors come from the root config only.
import { fileURLToPath } from 'node:url';
import { configDefaults, defineProject } from 'vitest/config';

export default defineProject({
  // tests import the sample module's TypeScript sources, as tsc does through the `source` condition
  resolve: {
    alias: { '@repo/s001-sample': fileURLToPath(new URL('../../packages/s001-sample/src/index.ts', import.meta.url)) },
  },
  // tsc emits the compiled tests to dist/ too; only the sources are tests
  test: { name: '@repo/s001-arm-fastify', exclude: [...configDefaults.exclude, 'dist/**'] },
});
