// Arm A's project of the root Vitest config, with the unplugin-swc server preset (ADR-0032 Decision 1); its floors come
// from the root config only. vitest.no-preset.config.mjs runs the same tests without the preset (S-001 AC-24).
import { fileURLToPath } from 'node:url';
import { serverPreset } from '@repo/test-support/server-preset';
import { configDefaults, defineProject } from 'vitest/config';

export default defineProject({
  ...serverPreset(),
  // tests import the sample module's TypeScript sources, as tsc does through the `source` condition
  resolve: {
    alias: { '@repo/s001-sample': fileURLToPath(new URL('../../packages/s001-sample/src/index.ts', import.meta.url)) },
  },
  // tsc emits the compiled tests to dist/ too; only the sources are tests
  test: { name: '@repo/s001-arm-nest', exclude: [...configDefaults.exclude, 'dist/**'] },
});
