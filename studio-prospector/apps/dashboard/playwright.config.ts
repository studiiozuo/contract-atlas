import os from "node:os";
import path from "node:path";
import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests for the dashboard, in a real browser, against a throwaway seeded
 * database (never packages/db/dev.db). API keys and mail settings are blanked so nothing
 * in the suite can start an agent or send an email.
 */
const PORT = Number(process.env.E2E_PORT ?? 3210);
export const E2E_DB = path.join(os.tmpdir(), "sp-dashboard-e2e.db");
const env = {
  DATABASE_URL: `file:${E2E_DB}`,
  NEXT_DIST_DIR: ".next-e2e",
  ANTHROPIC_API_KEY: "", GOOGLE_PLACES_API_KEY: "", HUNTER_API_KEY: "",
  SMTP_HOST: "", SMTP_USER: "", SMTP_PASS: "", GMAIL_CLIENT_ID: "", GMAIL_CLIENT_SECRET: "", GMAIL_REFRESH_TOKEN: "",
  IMAP_HOST: "", IMAP_USER: "", IMAP_PASS: "", PUBLIC_BASE_URL: "", UNSUBSCRIBE_SECRET: "",
  NEXT_TELEMETRY_DISABLED: "1",
};

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1, // one shared database
  retries: 0,
  reporter: process.env.CI ? "line" : [["list"]],
  timeout: 60_000,
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "off",
    ...devices["Desktop Chrome"],
  },
  webServer: {
    // Fresh seeded database first, then the app.
    command: `node e2e/prepare-db.mjs && pnpm exec next dev --port ${PORT}`,
    url: `http://localhost:${PORT}/`,
    timeout: 180_000,
    reuseExistingServer: false,
    env,
    stdout: "ignore",
    stderr: "pipe",
  },
});
