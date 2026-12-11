import { defineConfig, devices } from "@playwright/test";

// E2E against a dev server with an isolated, throw-away data directory (no keys: demo runs on simulated output).
const PORT = Number(process.env.E2E_PORT ?? 3200);
export default defineConfig({
  testDir: "e2e",
  timeout: 90_000,
  workers: 1,
  fullyParallel: false,
  use: { baseURL: `http://localhost:${PORT}`, trace: "off" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] }, testMatch: /mobile\.spec\.ts/ },
  ],
  webServer: {
    command: `rm -rf .data-e2e && LOCAL_DATA_DIR=.data-e2e APP_PASSWORD= SUPABASE_URL= XAI_API_KEY= STRIPE_SECRET_KEY= REDIS_URL= npx next dev -p ${PORT}`,
    url: `http://localhost:${PORT}/workforce`,
    timeout: 180_000,
    reuseExistingServer: false,
  },
});
