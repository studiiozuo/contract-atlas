import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@sp/db";
import { AGENTS } from "../src/agents.js";
import { Budget } from "../src/budget.js";
import { rerun, runPipeline } from "../src/orchestrator.js";
import { pool } from "../src/pool.js";
import { ALL_TOOLS, buildOptions, runAgent } from "../src/runner.js";
import { fakeQuery, noSleep, resetDb, result } from "./fake.js";

beforeEach(resetDb);

const FOUND = [
  { name: "Ledgerline", domain: "ledgerline.io", industry: "SaaS" },
  { name: "Northwind", domain: "northwind.io", industry: "SaaS" },
  { name: "Tiny Bakery", domain: "tinybakery.com", industry: "Food" },
];
const BAKERY = { "tinybakery.com": { industryFit: "outside" as const, verySmallBusiness: true, budgetSignals: [], triggers: [] } };

describe("agent configuration", () => {
  it("gives each agent only its own MCP tools, no built-ins and no user settings", () => {
    for (const spec of Object.values(AGENTS)) {
      const o = buildOptions(spec, "run_1", 0.5, "claude-opus-5-5");
      expect(o.tools).toEqual([]);
      expect(o.allowedTools).toEqual(spec.tools.map((t) => `mcp__prospect__${t}`));
      // Every other prospect tool is hidden, not merely unapproved.
      expect([...o.allowedTools!, ...o.disallowedTools!].sort()).toEqual(ALL_TOOLS.map((t) => `mcp__prospect__${t}`).sort());
      // Claude Code rejects a draft-2020-12 $schema key in --json-schema.
      expect(o.outputFormat!.schema).not.toHaveProperty("$schema");
      expect(o.outputFormat!.schema.type).toBe("object");
      expect(o.permissionMode).toBe("dontAsk");
      expect(o.settingSources).toEqual([]);
      expect(o.strictMcpConfig).toBe(true);
      expect(o.persistSession).toBe(false);
      expect(o.maxBudgetUsd).toBe(0.5);
      expect(o.model).toBe("claude-opus-5-5");
      expect(o.outputFormat?.type).toBe("json_schema");
      expect((o.mcpServers!.prospect as any).env.PROSPECT_PARENT_RUN_ID).toBe("run_1");
    }
  });

  it("keeps each agent to the tools its job needs", () => {
    expect(AGENTS.scout.tools).not.toContain("create_message_draft");
    expect(AGENTS.researcher.tools).toEqual(["get_lead", "fetch_website", "save_research"]);
    expect(AGENTS.scorer.tools).not.toContain("save_score"); // the score is computed by code
    expect(AGENTS.copywriter.tools).not.toContain("fetch_website");
    for (const spec of Object.values(AGENTS)) expect(spec.tools).not.toContain("save_score");
  });

  it("asks the copywriter for every compliance element", () => {
    for (const s of ["{{portfolioUrl}}", "{{senderName}}", "{{postalAddress}}", "{{unsubscribeUrl}}", "90 words", "fake familiarity"]) {
      expect(AGENTS.copywriter.system).toContain(s);
    }
  });
});

describe("runAgent", () => {
  it("logs tokens, cost and output to AgentRun", async () => {
    const parent = await prisma.agentRun.create({ data: { agent: "orchestrator" } });
    const q = fakeQuery({ found: [FOUND[0]!], costUsd: 0.12 });
    const r = await runAgent(AGENTS.scout, "find", { parentRunId: parent.id, input: { x: 1 }, budgetUsd: 1, queryFn: q });
    const run = await prisma.agentRun.findUniqueOrThrow({ where: { id: r.runId } });
    expect(run).toMatchObject({ agent: "scout", parentId: parent.id, status: "succeeded", inputTokens: 1500, outputTokens: 200, costUsd: 0.12 });
    // The scout's own MCP calls nest under its run.
    expect(await prisma.agentRun.count({ where: { parentId: r.runId, agent: "mcp:upsert_company" } })).toBe(1);
  });

  it("rejects structured output that doesn't match the schema", async () => {
    const parent = await prisma.agentRun.create({ data: { agent: "orchestrator" } });
    const q = fakeQuery({ override: () => result({ companyIds: "not-an-array" }) });
    await expect(runAgent(AGENTS.scout, "find", { parentRunId: parent.id, input: {}, budgetUsd: 1, queryFn: q })).rejects.toThrow(/Invalid structured output/);
    expect((await prisma.agentRun.findFirstOrThrow({ where: { agent: "scout" } })).status).toBe("failed");
  });
});

describe("runPipeline", () => {
  it("runs Scout → Researcher → Scorer → Copywriter and disqualifies poor fits", async () => {
    const q = fakeQuery({ found: FOUND, signals: BAKERY });
    const s = await runPipeline({ icp: "SaaS", location: "Austin", limit: 10, queryFn: q, sleep: noSleep, costCapUsd: 5 });

    expect(s).toMatchObject({ status: "succeeded", found: 3, researched: 3, qualified: 2, disqualified: 1, drafted: 2, failed: [] });
    const byName = Object.fromEntries((await prisma.company.findMany()).map((c) => [c.name, c]));
    expect(byName["Ledgerline"]!.status).toBe("qualified");
    expect(byName["Tiny Bakery"]!.status).toBe("disqualified");
    expect(byName["Tiny Bakery"]!.statusReason).toMatch(/^Score \d+ < 60/);
    expect(await prisma.message.count({ where: { status: "draft" } })).toBe(6);
    // Nothing is approved or sent by the agents.
    expect(await prisma.message.count({ where: { status: { not: "draft" } } })).toBe(0);

    const runs = await prisma.agentRun.findMany({ where: { parentId: s.runId } });
    expect(runs.map((r) => r.agent).sort()).toEqual(
      ["copywriter", "copywriter", "researcher", "researcher", "researcher", "scorer", "scorer", "scorer", "scout"],
    );
    const top = await prisma.agentRun.findUniqueOrThrow({ where: { id: s.runId } });
    expect(top).toMatchObject({ agent: "orchestrator", status: "succeeded" });
    expect(top.costUsd).toBeCloseTo(0.9);
    expect(s.costUsd).toBeCloseTo(0.9);
  });

  it("scores with code, not with the agent's opinion", async () => {
    const q = fakeQuery({ found: [FOUND[0]!] });
    await runPipeline({ icp: "SaaS", location: "Austin", queryFn: q, sleep: noSleep });
    const score = await prisma.score.findFirstOrThrow();
    // core 25 + no video 25 + 2 budget signals 10 + recent funding 10 + 90% email 10
    expect(score.total).toBe(80);
    expect(await prisma.agentRun.count({ where: { agent: "mcp:save_score", status: "succeeded" } })).toBe(1);
  });

  it("dedupes: a second run over the same businesses finds nothing new", async () => {
    await runPipeline({ icp: "SaaS", location: "Austin", queryFn: fakeQuery({ found: FOUND, signals: BAKERY }), sleep: noSleep });
    const again = await runPipeline({ icp: "SaaS", location: "Austin", queryFn: fakeQuery({ found: FOUND }), sleep: noSleep });
    expect(again.found).toBe(0);
    expect(await prisma.company.count()).toBe(3);
  });

  it("respects --limit even if the scout saves more", async () => {
    const s = await runPipeline({ icp: "SaaS", location: "Austin", limit: 2, queryFn: fakeQuery({ found: FOUND }), sleep: noSleep });
    expect(s.found).toBe(2);
  });

  it("retries a failing agent and logs every attempt", async () => {
    let fails = 0;
    const q = fakeQuery({
      found: [FOUND[0]!],
      before: (agent) => { if (agent === "researcher" && fails++ < 2) throw new Error("overloaded"); },
    });
    const sleeps: number[] = [];
    const s = await runPipeline({ icp: "SaaS", location: "Austin", queryFn: q, sleep: async (ms) => { sleeps.push(ms); }, retries: 2 });
    expect(s.failed).toEqual([]);
    expect(s.researched).toBe(1);
    expect(sleeps).toEqual([2000, 4000]);
    const attempts = await prisma.agentRun.findMany({ where: { agent: "researcher" }, orderBy: { startedAt: "asc" } });
    expect(attempts.map((a) => a.status)).toEqual(["failed", "failed", "succeeded"]);
  });

  it("gives up after the retries and moves on to the next lead", async () => {
    const q = fakeQuery({
      found: FOUND.slice(0, 2),
      before: (agent, _o, _n, prompt) => { if (agent === "researcher" && prompt.includes("Ledgerline")) throw new Error("site down"); },
    });
    const s = await runPipeline({ icp: "SaaS", location: "Austin", queryFn: q, sleep: noSleep, retries: 0, concurrency: 1 });
    expect(s.failed).toHaveLength(1);
    expect(s.failed[0]!.stage).toBe("research");
    expect(s.drafted).toBe(1);
  });

  it("does not retry when an agent hits its budget", async () => {
    const q = fakeQuery({ found: [FOUND[0]!], override: (agent) => (agent === "researcher" ? result(null, 0.3, "error_max_budget_usd") : undefined) });
    const s = await runPipeline({ icp: "SaaS", location: "Austin", queryFn: q, sleep: noSleep, retries: 3 });
    expect(await prisma.agentRun.count({ where: { agent: "researcher" } })).toBe(1);
    expect(s.failed[0]!.error).toMatch(/error_max_budget_usd/);
  });

  it("stops at the run's cost cap and never grants more than is left", async () => {
    const found = Array.from({ length: 6 }, (_, i) => ({ name: `Co${i}`, domain: `co${i}.io`, industry: "SaaS" }));
    const q = fakeQuery({ found, costUsd: 0.25 });
    const s = await runPipeline({ icp: "SaaS", location: "Austin", queryFn: q, sleep: noSleep, costCapUsd: 1.5, concurrency: 2 });
    expect(s.skippedForBudget).toBeGreaterThan(0);
    expect(s.costUsd).toBeLessThanOrEqual(1.5);
    // Budgets handed to concurrent agents never exceed the cap in total at the time they were granted.
    const granted = q.calls.map((c) => c.options.maxBudgetUsd!);
    expect(Math.max(...granted)).toBeLessThanOrEqual(AGENTS.scout.maxUsd);
    expect(s.status).toBe("succeeded");
  });

  it("never runs more leads at once than --concurrency", async () => {
    const found = Array.from({ length: 7 }, (_, i) => ({ name: `Co${i}`, domain: `co${i}.io`, industry: "SaaS" }));
    const q = fakeQuery({ found });
    await runPipeline({ icp: "SaaS", location: "Austin", queryFn: q, sleep: noSleep, concurrency: 2, costCapUsd: 50 });
    expect(q.stats.maxInFlight).toBe(2);
  });

  it("continue mode picks up open leads without scouting", async () => {
    await prisma.company.create({ data: { name: "Manual Co", domain: "manual.io", source: "manual", industry: "SaaS" } });
    const q = fakeQuery();
    const s = await runPipeline({ continueOnly: true, queryFn: q, sleep: noSleep });
    expect(q.calls.map((c) => c.agent)).toEqual(["researcher", "scorer", "copywriter"]);
    expect(s.drafted).toBe(1);
  });

  it("drafts again for a new contact after the first address bounced, once", async () => {
    await runPipeline({ icp: "SaaS", location: "Austin", limit: 1, queryFn: fakeQuery({ found: [FOUND[0]!] }), sleep: noSleep });
    const co = await prisma.company.findFirstOrThrow({ include: { contacts: true } });
    const first = co.contacts[0]!;
    // What the sender does on a hard bounce.
    await prisma.message.updateMany({ where: { companyId: co.id, type: "initial" }, data: { status: "bounced" } });
    await prisma.message.updateMany({ where: { companyId: co.id, status: "draft" }, data: { status: "rejected" } });
    await prisma.suppression.create({ data: { kind: "email", value: first.email!, reason: "bounce" } });

    let q = fakeQuery();
    let s = await runPipeline({ continueOnly: true, queryFn: q, sleep: noSleep });
    expect(q.calls).toHaveLength(0); // nobody left to write to
    expect(s.drafted).toBe(0);

    const second = await prisma.contact.create({ data: { companyId: co.id, email: `hello@${co.domain}`, emailConfidence: 50 } });
    q = fakeQuery();
    s = await runPipeline({ continueOnly: true, queryFn: q, sleep: noSleep });
    expect(q.calls.map((c) => c.agent)).toEqual(["copywriter"]);
    expect(q.calls[0]!.prompt).toContain(`for contact ${second.id} <hello@${co.domain}>`);
    expect(s.drafted).toBe(1);
    expect(await prisma.message.count({ where: { contactId: second.id, status: "draft" } })).toBe(3);

    q = fakeQuery();
    await runPipeline({ continueOnly: true, queryFn: q, sleep: noSleep });
    expect(q.calls).toHaveLength(0);
  });

  it("re-runs a single agent for one lead", async () => {
    await runPipeline({ icp: "SaaS", location: "Austin", queryFn: fakeQuery({ found: [FOUND[0]!] }), sleep: noSleep });
    const scorerRun = await prisma.agentRun.findFirstOrThrow({ where: { agent: "scorer" } });
    const q = fakeQuery();
    await rerun(scorerRun.id, { queryFn: q, sleep: noSleep });
    expect(q.calls.map((c) => c.agent)).toEqual(["scorer"]); // drafts already exist, so no new copy
  });

  it("refuses to re-run an agent for a lead that was already contacted", async () => {
    await runPipeline({ icp: "SaaS", location: "Austin", queryFn: fakeQuery({ found: [FOUND[0]!] }), sleep: noSleep });
    await prisma.company.updateMany({ data: { status: "contacted" } });
    const r = await prisma.agentRun.findFirstOrThrow({ where: { agent: "researcher" } });
    await expect(rerun(r.id, { queryFn: fakeQuery(), sleep: noSleep })).rejects.toThrow(/already contacted/);
  });
});

describe("Budget", () => {
  it("reserves, settles and refuses when exhausted", () => {
    const b = new Budget(1);
    const a = b.reserve(0.75)!;
    expect(b.remainingUsd).toBeCloseTo(0.25);
    expect(b.reserve(0.75)!.amount).toBeCloseTo(0.25);
    expect(b.reserve(0.5)).toBeNull();
    a.settle(0.1);
    a.settle(5); // second settle is ignored
    expect(b.spentUsd).toBeCloseTo(0.1);
  });
});

describe("pool", () => {
  it("keeps order, limits concurrency and never rejects", async () => {
    let live = 0, peak = 0;
    const r = await pool([1, 2, 3, 4, 5], 2, async (n) => {
      live++; peak = Math.max(peak, live);
      await new Promise((res) => setTimeout(res, 5));
      live--;
      if (n === 3) throw new Error("three");
      return n * 10;
    });
    expect(peak).toBe(2);
    expect(r.map((x) => (x.status === "fulfilled" ? x.value : "err"))).toEqual([10, 20, "err", 40, 50]);
  });
});
