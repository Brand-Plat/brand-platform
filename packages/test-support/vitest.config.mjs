import { configDefaults, defineProject } from 'vitest/config';

export default defineProject({
  test: {
    setupFiles: ['./src/setup.ts'],
    // `pnpm test:int` runs these; they need Docker (G-032)
    exclude: [...configDefaults.exclude, '**/*.int.test.ts'],
  },
});
