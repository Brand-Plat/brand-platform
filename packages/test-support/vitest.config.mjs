import { defineProject } from 'vitest/config';

export default defineProject({
  test: {
    setupFiles: ['./src/setup.ts'],
  },
});
