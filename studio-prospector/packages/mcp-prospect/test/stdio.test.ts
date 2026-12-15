import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { resetDb } from "./helpers.js";

// Starts the real server over stdio, as Claude Code or the agents would.
describe("stdio server", () => {
  const client = new Client({ name: "test", version: "0" });
  beforeAll(async () => {
    await resetDb();
    await client.connect(new StdioClientTransport({
      command: "pnpm",
      args: ["exec", "tsx", "src/index.ts"],
      cwd: path.resolve(import.meta.dirname, ".."),
      env: { ...process.env, DATABASE_URL: process.env.DATABASE_URL!, GOOGLE_PLACES_API_KEY: "", HUNTER_API_KEY: "" } as Record<string, string>,
      stderr: "pipe",
    }));
  }, 30_000);
  afterAll(() => client.close());

  it("lists all 12 tools", async () => {
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual([
      "check_suppression", "create_message_draft", "fetch_website", "find_email", "get_lead", "get_settings",
      "list_leads", "save_research", "save_score", "search_businesses", "upsert_company", "upsert_contact",
    ]);
  });

  it("round-trips a call and reports errors as tool errors", async () => {
    const r: any = await client.callTool({ name: "upsert_company", arguments: { name: "Acme", domain: "www.acme.com" } });
    expect(r.isError).toBeFalsy();
    expect(JSON.parse(r.content[0].text)).toMatchObject({ created: true, company: { domain: "acme.com" } });
    const bad: any = await client.callTool({ name: "search_businesses", arguments: { query: "saas", location: "Austin" } });
    expect(bad.isError).toBe(true);
    expect(bad.content[0].text).toContain("GOOGLE_PLACES_API_KEY");
  });
});
