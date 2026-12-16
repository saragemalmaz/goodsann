import { defineConfig } from '@playwright/test';

// Local runs can point at an installed Chrome: CHROME_PATH=/usr/bin/google-chrome
const launchOptions = process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {};

export default defineConfig({
  testDir: '.',
  testMatch: /.*\.spec\.js/,
  timeout: 60_000,
  retries: 0,
  workers: process.env.CI ? 2 : 3,
  outputDir: 'results/playwright-artifacts',
  reporter: [['list'], ['json', { outputFile: 'results/playwright.json' }]],
  use: {
    baseURL: 'http://localhost:4173/',
    launchOptions,
    locale: 'tr-TR',
    timezoneId: 'Europe/Istanbul',
  },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1300, height: 900 } } },
    { name: 'phone', use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } },
  ],
  webServer: {
    command: 'python3 -m http.server 4173 --directory ..',
    url: 'http://localhost:4173/',
    reuseExistingServer: true,
  },
});
