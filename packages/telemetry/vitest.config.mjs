import { defineProject } from 'vitest/config';

export default defineProject({
  test: {
    setupFiles: ['@repo/test-support/setup'],
  },
});
