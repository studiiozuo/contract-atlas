import { defineConfig } from "vitest/config";

// Unit tests only; the browser tests in e2e/ run with `pnpm e2e` (Playwright).
export default defineConfig({ test: { exclude: ["e2e/**", "node_modules/**"] } });
