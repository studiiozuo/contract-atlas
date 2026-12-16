import { defineConfig, devices } from '@playwright/test';

const baseURL = process.env.ZUO_BASE_URL ?? 'http://127.0.0.1:8089';
const gl = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--enable-precise-memory-info'];

/** Measured performance audit. Writes ../tests/results/perf.json (rendered by services/zuo_services/reports.py). */
export default defineConfig({
  testDir: './e2e',
  testMatch: /perf\.audit\.ts/,
  timeout: 240_000,
  workers: 1,
  reporter: 'list',
  use: { baseURL, trace: 'off' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 }, launchOptions: { args: gl } } },
    { name: 'iphone', use: { ...devices['iPhone 15'], browserName: 'chromium', launchOptions: { args: gl } } },
  ],
});
