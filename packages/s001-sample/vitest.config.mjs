// The S-001 sample module's project of the root Vitest config; its floors come from the root config only.
import { configDefaults, defineProject } from 'vitest/config';

export default defineProject({
  // tsc emits the compiled tests to dist/ too; only the sources are tests
  test: { name: '@repo/s001-sample', exclude: [...configDefaults.exclude, 'dist/**'] },
});
