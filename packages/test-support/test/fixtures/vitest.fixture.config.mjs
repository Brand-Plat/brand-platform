// Runs the one fixture that must fail, against a PostgreSQL of its own (G-032, packages/test-support/src/postgres/harness.int.test.ts).
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  root: fileURLToPath(new URL('../..', import.meta.url)),
  test: {
    include: ['test/fixtures/violates-constraint.fixture.ts'],
    globalSetup: [fileURLToPath(new URL('../../../../tools/test/int-global-setup.mjs', import.meta.url))],
  },
});
