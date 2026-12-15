#!/usr/bin/env -S npx tsx
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { defaultCtx } from "./context.js";
import { createServer } from "./server.js";

// stdout carries the MCP protocol; log to stderr only.
const ctx = defaultCtx();
const server = createServer(ctx);
await server.connect(new StdioServerTransport());
console.error("mcp-prospect ready (stdio)");

const shutdown = async () => {
  await server.close().catch(() => {});
  await ctx.prisma.$disconnect();
  process.exit(0);
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
