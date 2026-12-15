import path from "node:path";
import { fileURLToPath } from "node:url";
import { config as loadEnv } from "dotenv";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaClient } from "./generated/prisma/client.js";

const pkgDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
loadEnv({ path: path.resolve(pkgDir, "../../.env"), quiet: true });

/**
 * Resolve DATABASE_URL so a relative SQLite path ("file:./dev.db") always means
 * packages/db/dev.db, whichever app (dashboard, agents, MCP server) opens it.
 */
export function resolveDatabaseUrl(raw = process.env.DATABASE_URL ?? "file:./dev.db"): string {
  if (!raw.startsWith("file:")) return raw;
  const p = raw.slice("file:".length);
  if (p === ":memory:" || path.isAbsolute(p)) return raw;
  return "file:" + path.resolve(pkgDir, p);
}

export function createPrisma(url = resolveDatabaseUrl()): PrismaClient {
  if (!url.startsWith("file:")) {
    throw new Error(
      "Only SQLite is wired up for now. For Postgres, switch the schema provider and use @prisma/adapter-pg here.",
    );
  }
  return new PrismaClient({ adapter: new PrismaBetterSqlite3({ url }) });
}

// One client per process (survives Next.js hot reload in dev).
const g = globalThis as unknown as { __spPrisma?: PrismaClient };
export const prisma: PrismaClient = g.__spPrisma ?? createPrisma();
if (process.env.NODE_ENV !== "production") g.__spPrisma = prisma;
