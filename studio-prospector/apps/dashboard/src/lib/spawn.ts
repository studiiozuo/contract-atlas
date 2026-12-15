// Starts the agents CLI as a detached background process, so a pipeline run outlives the
// request that started it. Output goes to .runs/<time>-<command>.log at the workspace root.
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

function workspaceRoot(): string {
  let dir = process.cwd();
  for (;;) {
    if (fs.existsSync(path.join(dir, "pnpm-workspace.yaml"))) return dir;
    const up = path.dirname(dir);
    if (up === dir) throw new Error("Could not find the workspace root (pnpm-workspace.yaml)");
    dir = up;
  }
}

export type SpawnResult = { ok: true; log: string } | { ok: false; error: string };

/** Spawn `pnpm agents <args>`; resolve once it has survived its first moments or exited early. */
export function spawnAgentsCli(args: string[]): Promise<SpawnResult> {
  return spawnCli("agents", args);
}

/** Spawn `pnpm sender <args>` the same way. */
export function spawnSenderCli(args: string[]): Promise<SpawnResult> {
  return spawnCli("sender", args);
}

async function spawnCli(pkg: "agents" | "sender", args: string[]): Promise<SpawnResult> {
  const root = workspaceRoot();
  const agentsDir = path.join(root, "packages", pkg);
  const tsx = path.join(agentsDir, "node_modules", ".bin", "tsx");
  if (!fs.existsSync(tsx)) return { ok: false, error: `packages/${pkg} is not installed; run pnpm bootstrap` };

  const logDir = path.join(root, ".runs");
  fs.mkdirSync(logDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const logPath = path.join(logDir, `${stamp}-${pkg}-${args[0]}.log`);
  const fd = fs.openSync(logPath, "a");
  fs.writeSync(fd, `$ pnpm ${pkg} ${args.map((a) => (/\s/.test(a) ? JSON.stringify(a) : a)).join(" ")}\n`);

  // Arguments go to the process as an array: no shell, so nothing in them is interpreted.
  const child = spawn(tsx, ["src/cli.ts", ...args], {
    cwd: agentsDir,
    detached: true,
    stdio: ["ignore", fd, fd],
    env: process.env,
  });
  fs.closeSync(fd);

  const early = await new Promise<number | null | "running" | Error>((resolve) => {
    const t = setTimeout(() => resolve("running"), 2500);
    child.once("exit", (code) => { clearTimeout(t); resolve(code); });
    child.once("error", (e) => { clearTimeout(t); resolve(e); });
  });
  const rel = path.relative(root, logPath);
  if (early instanceof Error) return { ok: false, error: early.message };
  if (early !== "running" && early !== 0) {
    const tail = fs.readFileSync(logPath, "utf8").trim().split("\n").at(-1);
    return { ok: false, error: `The run stopped straight away: ${tail || `exit code ${early}`} (log: ${rel})` };
  }
  child.unref();
  return { ok: true, log: rel };
}
