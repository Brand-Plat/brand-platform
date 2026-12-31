// The browser tests of tests/e2e/ (ADR-0032 Decisions 3 and 8), run by `pnpm test:e2e`. The one retry in CI is reported:
// the list reporter names a test that passed on it as flaky.
import { defineConfig, devices } from '@playwright/test';

const ci = Boolean(process.env.CI);

export default defineConfig({
  testDir: 'tests/e2e',
  forbidOnly: ci,
  retries: ci ? 1 : 0,
  reporter: 'list',
  use: devices['Desktop Chrome'],
});
