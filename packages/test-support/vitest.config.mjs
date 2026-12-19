// The test-support project of the root Vitest config; its floors come from the root config only.
import { defineProject } from 'vitest/config';

export default defineProject({
  test: {
    setupFiles: ['./src/setup.ts'],
  },
});
