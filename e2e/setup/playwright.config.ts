import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: '..',
  testMatch: process.env.E2E_TEST_MATCH ?? '**/*.spec.ts',
  outputDir: process.env.E2E_OUTPUT_DIR ?? 'test-results',

  timeout: 50_000,
  expect: {
    timeout: 20_000,
  },

  use: {
    baseURL: 'http://localhost:6767',
    browserName: 'chromium',
    headless: true,
    trace: 'retain-on-failure',
  },

  webServer: {
    command: 'pnpm dev --port 6767',
    url: 'http://localhost:6767',
    timeout: 120_000,
    reuseExistingServer: !process.env.CI,
  },

  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
      },
    },
  ],
});
