// Arm A's tests without the unplugin-swc preset, so S-001 can say whether the preset is still needed (AC-24).
// Run on its own: `pnpm exec vitest run --config vitest.no-preset.config.mjs` from apps/server.
import { fileURLToPath } from 'node:url';
import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: { '@repo/s001-sample': fileURLToPath(new URL('../../packages/s001-sample/src/index.ts', import.meta.url)) },
  },
  // tsc emits the compiled tests to dist/ too; only the sources are tests
  test: { name: '@repo/s001-arm-nest-no-preset', exclude: [...configDefaults.exclude, 'dist/**'] },
});
