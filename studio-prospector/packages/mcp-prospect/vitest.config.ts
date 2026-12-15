import os from "node:os";
import path from "node:path";
import { defineConfig } from "vitest/config";

const testDb = path.join(os.tmpdir(), `sp-mcp-test-${process.pid}.db`);

// Set here too so globalSetup (which runs in this process) sees it.
process.env.DATABASE_URL = `file:${testDb}`;

export default defineConfig({
  test: {
    globalSetup: ["./test/global-setup.ts"],
    env: { DATABASE_URL: `file:${testDb}` },
    fileParallelism: false, // one shared SQLite file
  },
});
