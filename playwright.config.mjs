import { defineConfig } from '@playwright/test';

const baseURL = 'http://127.0.0.1:4173';

export default defineConfig({
  testDir: './checks',
  reporter: [['list'], ['./checks/F02/assertions.mjs']],
  testMatch: '**/*.spec.{js,mjs}',
  projects: [{ name: 'chromium', use: { browserName: 'chromium' } }],
  use: { baseURL, viewport: { width: 1360, height: 900 } },
  webServer: {
    command: 'npm run preview:fixtures',
    url: baseURL,
    reuseExistingServer: false
  }
});
