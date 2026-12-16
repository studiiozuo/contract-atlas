import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end tests against a running WordPress with the theme active.
 * Local: `../scripts/dev-wp.sh setup && ../scripts/dev-wp.sh serve` then `npm run e2e`.
 * Point at another install with ZUO_BASE_URL (staging only; tests submit one inquiry).
 */
const baseURL = process.env.ZUO_BASE_URL ?? 'http://127.0.0.1:8089';
// Software WebGL in headless CI; real GPUs are faster. Results note the renderer.
const gl = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list'], ['json', { outputFile: '../tests/results/e2e.json' }]],
  globalSetup: './e2e/global-setup.ts',
  use: { baseURL, trace: 'off', launchOptions: { args: gl } },
  projects: [
    { name: 'desktop', testIgnore: /mobile\.spec\.ts/, use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 }, launchOptions: { args: gl } } },
    { name: 'mobile', use: { ...devices['iPhone 15'], browserName: 'chromium', launchOptions: { args: gl } }, testMatch: /mobile\.spec\.ts/ },
  ],
});
