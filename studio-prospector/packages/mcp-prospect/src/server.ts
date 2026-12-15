import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { CallToolRequestSchema, ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";
import type { Ctx } from "./context.js";
import { callTool, toolList } from "./registry.js";

export function createServer(ctx: Ctx): Server {
  const server = new Server(
    { name: "mcp-prospect", version: "0.1.0" },
    {
      capabilities: { tools: {} },
      instructions:
        "Lead-prospecting tools for an animation studio. Save businesses with upsert_company, research them with " +
        "fetch_website + save_research, score with save_score, and write outreach with create_message_draft. " +
        "Drafts always need human approval; nothing here sends email.",
    },
  );
  const tools = toolList();
  server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools }));
  server.setRequestHandler(CallToolRequestSchema, async (req) => {
    const r = await callTool(ctx, req.params.name, req.params.arguments);
    return r.ok
      ? { content: [{ type: "text", text: JSON.stringify(r.data, null, 2) }], structuredContent: { result: r.data } as Record<string, unknown> }
      : { isError: true, content: [{ type: "text", text: JSON.stringify(r, null, 2) }] };
  });
  return server;
}
