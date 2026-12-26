import { defineConfig, devices } from '@playwright/test';

const baseUrl = process.env.E2E_BASE_URL ?? 'http://localhost:4101';

export default defineConfig({
  testDir: 'tests/e2e',
  outputDir: process.env.E2E_OUT ?? '.e2e/results',
  timeout: 120_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  workers: process.env.E2E_WORKERS ? Number(process.env.E2E_WORKERS) : 3,
  retries: 0,
  reporter: [['list'], ['html', { outputFolder: '.e2e/report', open: 'never' }]],
  use: {
    // biome-ignore lint/style/useNamingConvention: Playwright fixes the option's name
    baseURL: baseUrl,
    storageState: {
      cookies: [],
      origins: [
        {
          origin: new URL(baseUrl).origin,
          localStorage: [{ name: 'cookie-choices', value: '{"analytics":false,"maps":false}' }],
        },
      ],
    },
    channel: 'chrome',
    actionTimeout: 15_000,
    navigationTimeout: 45_000,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], channel: 'chrome', viewport: { width: 1440, height: 900 } },
    },
    {
      name: 'phone',
      use: { ...devices['Pixel 7'], channel: 'chrome' },
      testIgnore: /flows\//,
    },
  ],
});
