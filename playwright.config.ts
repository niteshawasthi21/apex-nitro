import { defineConfig, devices } from '@playwright/test';

/** Uses the installed Microsoft Edge, so no browser download is needed. Set E2E_CHANNEL=chrome to switch. */
const channel = process.env['E2E_CHANNEL'] ?? 'msedge';
const port = 4300;

export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  expect: { timeout: 20_000 },
  workers: 3,
  reporter: 'list',
  use: {
    baseURL: `http://localhost:${port}`,
    channel,
    trace: 'retain-on-failure',
    launchOptions: { args: ['--enable-gpu', '--ignore-gpu-blocklist'] },
  },
  projects: [
    { name: 'desktop', testIgnore: /mobile/, use: { viewport: { width: 1280, height: 720 } } },
    { name: 'mobile', testMatch: /mobile/, use: { ...devices['Pixel 7'], channel } },
  ],
  webServer: {
    command: `npx ng serve --port ${port}`,
    url: `http://localhost:${port}`,
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
