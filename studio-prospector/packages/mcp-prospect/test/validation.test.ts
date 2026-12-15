import { beforeEach, describe, expect, it } from "vitest";
import { TOOLS, toolList } from "../src/registry.js";
import { call, makeCtx, prisma, resetDb } from "./helpers.js";

beforeEach(resetDb);
const ctx = makeCtx();

describe("input validation (zod) for every tool", () => {
  const bad: [string, unknown, RegExp][] = [
    ["search_businesses", { query: "x", location: "Austin" }, /query/],
    ["search_businesses", { query: "saas", location: "Austin", limit: 50 }, /limit/],
    ["search_businesses", { query: "saas", location: "Austin", limit: 2.5 }, /limit/],
    ["fetch_website", { url: "ftp://example.com" }, /url/],
    ["fetch_website", { url: "not a url" }, /url/],
    ["fetch_website", {}, /url/],
    ["find_email", { domain: "nodots" }, /domain/],
    ["upsert_company", { name: "Acme" }, /domain/],
    ["upsert_company", { name: "", domain: "acme.com" }, /name/],
    ["upsert_contact", { companyId: "c1", email: "not-an-email" }, /email/],
    ["upsert_contact", { companyId: "c1", email: "a@acme.com", linkedinUrl: "https://evil.com/in/x" }, /linkedinUrl/],
    ["upsert_contact", { companyId: "c1", email: "a@acme.com", emailConfidence: 140 }, /emailConfidence/],
    ["save_research", { companyId: "c1", websiteSummary: "x" }, /hasVideoOnSite/],
    ["save_research", { companyId: "c1", websiteSummary: "x", hasVideoOnSite: false, recentTriggers: [{ type: "lunch", detail: "x" }] }, /recentTriggers/],
    ["save_score", { companyId: "c1", total: 120, breakdown: {}, reasoning: "x" }, /total/],
    ["save_score", { companyId: "c1", total: 50, breakdown: { industryFit: { points: 1, max: 25 } }, reasoning: "x" }, /breakdown/],
    ["create_message_draft", { companyId: "c1", contactId: "p1", type: "followup3", subject: "Hi", body: "x" }, /type/],
    ["create_message_draft", { companyId: "c1", contactId: "p1", type: "initial", subject: "", body: "x" }, /subject/],
    ["get_lead", {}, /id/],
    ["list_leads", { status: "maybe" }, /status/],
    ["list_leads", { limit: 1000 }, /limit/],
    ["list_leads", { minScore: 80, maxScore: 20 }, /minScore/],
    ["check_suppression", {}, /Invalid input/],
    ["check_suppression", { email: "a@b.com", domain: "b.com" }, /Invalid input/],
    ["check_suppression", { email: "nope" }, /Invalid input/],
  ];

  it.each(bad)("%s rejects %j", async (name, args, re) => {
    const r = await call(ctx, name, args);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.code).toBe("invalid_input");
      expect(r.error).toMatch(re);
    }
  });

  it("covers every tool", () => {
    const tested = new Set(bad.map(([n]) => n));
    const untested = TOOLS.map((t) => t.name).filter((n) => !tested.has(n) && n !== "get_settings");
    expect(untested).toEqual([]);
  });

  it("rejects unknown tools", async () => {
    const r = await call(ctx, "send_email", {});
    expect(r).toMatchObject({ ok: false, code: "unknown_tool" });
  });
});

describe("AgentRun logging", () => {
  it("logs successful calls with input, output and timestamps", async () => {
    await call(ctx, "check_suppression", { domain: "acme.com" });
    const run = await prisma.agentRun.findFirstOrThrow({ where: { agent: "mcp:check_suppression" } });
    expect(run.status).toBe("succeeded");
    expect(run.input).toEqual({ domain: "acme.com" });
    expect(run.output).toMatchObject({ suppressed: false });
    expect(run.finishedAt).toBeInstanceOf(Date);
  });

  it("logs failed validation with the error", async () => {
    await call(ctx, "get_lead", { id: "" });
    const run = await prisma.agentRun.findFirstOrThrow({ where: { agent: "mcp:get_lead" } });
    expect(run.status).toBe("failed");
    expect(run.error).toMatch(/Invalid input/);
  });

  it("nests calls under the calling agent run", async () => {
    const parent = await prisma.agentRun.create({ data: { agent: "scout" } });
    await call(makeCtx({ parentRunId: parent.id }), "get_settings", {});
    const run = await prisma.agentRun.findFirstOrThrow({ where: { agent: "mcp:get_settings" } });
    expect(run.parentId).toBe(parent.id);
  });
});

describe("tools/list", () => {
  it("publishes an object JSON schema for every tool", () => {
    const list = toolList();
    expect(list).toHaveLength(TOOLS.length);
    for (const t of list) {
      expect(t.inputSchema.type).toBe("object");
      expect(t.description.length).toBeGreaterThan(20);
    }
    const search = list.find((t) => t.name === "search_businesses")!;
    expect((search.inputSchema as any).required).toEqual(["query", "location"]);
  });
});
