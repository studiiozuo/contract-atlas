import path from "node:path";
import { fileURLToPath } from "node:url";
import { resolveDatabaseUrl } from "@sp/db";

const here = path.dirname(fileURLToPath(import.meta.url));
const mcpDir = path.resolve(here, "../../mcp-prospect");

export const DEFAULT_MODEL = process.env.PROSPECT_MODEL || "claude-opus-5-5";

/** Overall per-run spend cap in USD (Anthropic usage only; Places/Hunter are billed separately by them). */
export function runCostCap(): number {
  const v = Number(process.env.RUN_COST_CAP_USD);
  return Number.isFinite(v) && v > 0 ? v : 2;
}

/** How the agents launch the prospect MCP server (stdio). Tool calls nest under `parentRunId`. */
export function mcpServerConfig(parentRunId: string) {
  const env: Record<string, string> = {
    PATH: process.env.PATH ?? "",
    HOME: process.env.HOME ?? "",
    DATABASE_URL: resolveDatabaseUrl(),
    PROSPECT_PARENT_RUN_ID: parentRunId,
  };
  for (const k of ["GOOGLE_PLACES_API_KEY", "HUNTER_API_KEY"] as const) if (process.env[k]) env[k] = process.env[k]!;
  return {
    type: "stdio" as const,
    command: path.join(mcpDir, "node_modules/.bin/tsx"),
    args: [path.join(mcpDir, "src/index.ts")],
    env,
    alwaysLoad: true, // keep our tools in context instead of behind tool search
    timeout: 60_000,
  };
}
