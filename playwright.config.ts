import { defineConfig, devices } from '@playwright/test';
import { existsSync } from 'node:fs';
const chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const server = 'http://127.0.0.1:4183';
export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.ts',
  workers: 2,
  timeout: 45000,
  use: {
    baseURL: process.env.SILLNOTE_TEST_URL || server,
    trace: 'off',
    launchOptions:
      process.platform === 'darwin' && existsSync(chrome) ? { executablePath: chrome } : {},
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
  webServer: process.env.SILLNOTE_TEST_URL
    ? undefined
    : {
        command: 'npm run preview -- --port 4183 --strictPort',
        url: server,
        reuseExistingServer: !process.env.CI,
      },
});
