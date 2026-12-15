import { lookup as dnsLookup } from "node:dns/promises";
import { prisma as defaultPrisma, type PrismaClient } from "@sp/db";

/** Everything a tool touches from the outside world, injectable for tests. */
export interface Ctx {
  prisma: PrismaClient;
  fetch: typeof fetch;
  /** Resolve a hostname to its IP addresses (used to refuse private-network URLs). */
  lookup: (host: string) => Promise<string[]>;
  env: {
    GOOGLE_PLACES_API_KEY?: string;
    HUNTER_API_KEY?: string;
  };
  /** AgentRun id of the agent run that is calling us, so tool calls nest under it. */
  parentRunId?: string;
  userAgent: string;
}

export function defaultCtx(): Ctx {
  return {
    prisma: defaultPrisma,
    fetch: globalThis.fetch,
    lookup: async (host) => (await dnsLookup(host, { all: true })).map((a) => a.address),
    env: {
      GOOGLE_PLACES_API_KEY: process.env.GOOGLE_PLACES_API_KEY || undefined,
      HUNTER_API_KEY: process.env.HUNTER_API_KEY || undefined,
    },
    parentRunId: process.env.PROSPECT_PARENT_RUN_ID || undefined,
    userAgent: "StudioProspectorBot/0.1 (+business outreach research; respects robots.txt)",
  };
}
