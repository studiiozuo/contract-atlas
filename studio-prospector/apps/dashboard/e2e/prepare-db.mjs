// Recreate the e2e database from the schema and seed it. Refuses any path but a temp file.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const url = process.env.DATABASE_URL ?? "";
const file = url.replace(/^file:/, "");
if (!url.startsWith("file:") || !path.isAbsolute(file) || !file.startsWith(os.tmpdir())) {
  throw new Error(`Refusing to reset ${url || "(no DATABASE_URL)"}: the e2e database must be a temp file`);
}
for (const f of [file, `${file}-journal`, `${file}-wal`, `${file}-shm`]) fs.rmSync(f, { force: true });

const db = path.resolve(import.meta.dirname, "../../../packages/db");
const run = (...args) => execFileSync("pnpm", args, { cwd: db, env: process.env, stdio: ["ignore", "ignore", "inherit"] });
run("exec", "prisma", "db", "push");
run("run", "seed");
console.log(`e2e database ready: ${file}`);
