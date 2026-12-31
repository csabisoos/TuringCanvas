import process from 'node:process';
import { defineConfig, devices } from '@playwright/test';

const base = process.env.GITHUB_ACTIONS === 'true' ? '/TuringCanvas/' : '/';

const chrome = { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } };

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  // On GitHub the failures are written next to the run, where they can be read without signing in.
  reporter: process.env.CI ? [['github'], ['line']] : 'list',
  use: {
    baseURL: `http://localhost:4173${base}`,
    serviceWorkers: 'block',
    actionTimeout: 5_000,
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'chromium', testIgnore: 'performance.spec.ts', use: chrome },
    // Measures time, so it runs alone after all others.
    {
      name: 'performance',
      testMatch: 'performance.spec.ts',
      dependencies: ['chromium'],
      use: chrome,
    },
  ],
  webServer: {
    command: 'npm run build && npm run preview -- --port 4173 --strictPort',
    url: `http://localhost:4173${base}`,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
