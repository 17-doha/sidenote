import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 120_000,
  workers: 1,
  expect: { timeout: 20_000 },
  use: { trace: 'retain-on-failure' },
});
