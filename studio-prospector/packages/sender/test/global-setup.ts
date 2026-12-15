import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

/** Create a fresh, throwaway SQLite database for the test run (never the dev database). */
export default function setup() {
  const url = process.env.DATABASE_URL!;
  const file = url.slice("file:".length);
  const cleanup = () => {
    for (const f of [file, `${file}-journal`]) fs.rmSync(f, { force: true });
  };
  cleanup();
  execSync("pnpm exec prisma db push", {
    cwd: path.resolve(import.meta.dirname, "../../db"),
    env: { ...process.env, DATABASE_URL: url },
    stdio: "pipe",
  });
  return cleanup;
}
