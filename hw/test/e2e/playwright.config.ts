import { defineConfig } from '@playwright/test';
import { BASE_URL, RUN_DIR } from './lib/env';

// One worker: every Test Case resets the shared database through the Test API.
export default defineConfig({
  testDir: './specs',
  workers: 1,
  fullyParallel: false,
  retries: 0,
  timeout: 300_000,
  expect: { timeout: 20_000 },
  reporter: [['list'], ['json', { outputFile: `${RUN_DIR}/results.json` }]],
  outputDir: 'test-results/artifacts',
  use: {
    baseURL: BASE_URL,
    viewport: { width: 960, height: 600 },
    deviceScaleFactor: 1,
    locale: 'th-TH',
    timezoneId: 'Asia/Bangkok',
    actionTimeout: 20_000,
    navigationTimeout: 30_000,
    trace: 'off',
    screenshot: 'off',
    video: 'off',
  },
});
