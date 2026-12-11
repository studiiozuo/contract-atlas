// End-to-end engine tests against an isolated temporary local store.
import { mkdtempSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { beforeAll, describe, expect, it, vi } from "vitest";

const dir = mkdtempSync(path.join(tmpdir(), "pw-test-"));
process.env.LOCAL_DATA_DIR = dir;
delete process.env.SUPABASE_URL;
delete process.env.XAI_API_KEY;
delete process.env.REDIS_URL;

type M = typeof import("@/lib/pw/engine") & typeof import("@/lib/pw/store") & typeof import("@/lib/pw/demo") & typeof import("@/lib/pw/ops") & typeof import("@/lib/pw/queue") & typeof import("@/lib/pw/grok");
let m: M;
beforeAll(async () => {
  m = { ...(await import("@/lib/pw/engine")), ...(await import("@/lib/pw/store")), ...(await import("@/lib/pw/demo")), ...(await import("@/lib/pw/ops")), ...(await import("@/lib/pw/queue")), ...(await import("@/lib/pw/grok")) } as M;
  await m.seedDemo();
});

describe("demo environment (real engine, simulated output)", () => {
  it("seeds 20 agents with 8 enabled, isolated from live", async () => {
    const demo = m.storeFor("demo");
    const agents = await m.getAgents(demo);
    expect(agents).toHaveLength(20);
    expect(agents.filter((a) => a.enabled)).toHaveLength(8);
    expect(existsSync(path.join(dir, "pixelspun-demo.json"))).toBe(true);
    expect(existsSync(path.join(dir, "pixelspun-live.json"))).toBe(false);
    expect(await m.storeFor("live").list("opportunities")).toHaveLength(0);
  });
  it("blocks the fake-review listing and flags the no-AI listing", async () => {
    const opps = await m.storeFor("demo").list<{ title: string; complianceStatus: string }>("opportunities");
    expect(opps.find((o) => o.title.includes("five-star reviews"))?.complianceStatus).toBe("blocked");
    expect(opps.find((o) => o.title.includes("no AI"))?.complianceStatus).toBe("needs_review");
  });
  it("drafts proposals into the approval queue without submitting", async () => {
    const store = m.storeFor("demo");
    const proposals = await store.list<{ stage: string; coverLetter: string; needsInput: string[] }>("proposals");
    expect(proposals.length).toBeGreaterThan(0);
    expect(proposals.every((p) => p.stage !== "SUBMITTED")).toBe(true);
    expect(proposals[0].coverLetter).toMatch(/SIMULATED/);
    expect(proposals[0].needsInput.join(" ")).toMatch(/portfolio/i);
    const approvals = await store.list<{ kind: string; status: string }>("approvals");
    expect(approvals.some((a) => a.kind === "proposal_submission" && a.status === "pending")).toBe(true);
  });
  it("runs production end to end: tasks approved by QA, delivery approved, payment reconciled, XP once", async () => {
    const store = m.storeFor("demo");
    const projects = await store.list<{ stage: string; timeline: unknown[] }>("projects");
    expect(projects.some((p) => p.stage === "paid")).toBe(true);
    expect(projects.some((p) => p.stage === "delivery_approval")).toBe(true);
    const tasks = await store.list<{ status: string; outputSimulated?: boolean }>("tasks");
    expect(tasks.filter((t) => t.status === "approved").length).toBeGreaterThan(3);
    expect(tasks.every((t) => t.status !== "approved" || t.outputSimulated)).toBe(true);
    const ledger = await store.list<{ idempotencyKey: string }>("agent_experience_transactions");
    expect(ledger.length).toBeGreaterThan(0);
    expect(new Set(ledger.map((l) => l.idempotencyKey)).size).toBe(ledger.length);
    const deliverables = await store.list<{ kind: string; simulated: boolean }>("deliverables");
    expect(deliverables.some((d) => d.kind === "final")).toBe(true);
    expect(deliverables.every((d) => d.simulated)).toBe(true);
  });
  it("leaves an unauthorized-client contract waiting in the Approval Center", async () => {
    const approvals = await m.storeFor("demo").list<{ kind: string; status: string; summary: string }>("approvals");
    expect(approvals.some((a) => a.kind === "contract_acceptance" && a.status === "pending" && /NOT yet authorized/.test(a.summary))).toBe(true);
  });
  it("records HQ upgrades from verified revenue and company badges", async () => {
    const store = m.storeFor("demo");
    const ups = await store.list<{ level: number }>("headquarters_upgrades");
    expect(ups.map((u) => u.level)).toContain(2);
    const badges = await store.list<{ badge: string; agentId: string | null }>("agent_achievements");
    expect(badges.some((b) => b.badge === "first_contract" && b.agentId === null)).toBe(true);
    // Re-running progress does not duplicate awards or upgrades.
    await m.refreshProgress(store);
    expect((await store.list("headquarters_upgrades")).length).toBe(ups.length);
    expect((await store.list("agent_achievements")).length).toBe(badges.length);
  });
  it("payments are idempotent by reference", async () => {
    const store = m.storeFor("demo");
    const before = (await store.list("payments")).length;
    await m.recordPayment(store, { marketplace: "direct", grossUsd: 10, reference: "demo_hist_0", verifiedBy: "manual_reconciliation" }, "t");
    expect((await store.list("payments")).length).toBe(before);
    await expect(m.recordPayment(store, { marketplace: "direct", grossUsd: 10, reference: "  ", verifiedBy: "manual_reconciliation" }, "t")).rejects.toThrow(/reference/);
  });
  it("the XP ledger and audit log are append-only", async () => {
    const store = m.storeFor("demo");
    const [tx] = await store.list<{ id: string }>("agent_experience_transactions");
    await expect(store.upsert("agent_experience_transactions", tx)).rejects.toThrow(/append-only/);
    await expect(store.remove("audit_logs", "x")).rejects.toThrow(/append-only/);
  });
});

describe("queue durability", () => {
  it("re-claims an interrupted job only after its lease expires, and never duplicates by idempotency key", async () => {
    const store = m.storeFor("demo");
    const { job, created } = await m.enqueue(store, "advance_project", { projectId: "none" }, "test:lease");
    expect(created).toBe(true);
    expect((await m.enqueue(store, "advance_project", { projectId: "none" }, "test:lease")).created).toBe(false);
    // drain any earlier jobs so ours is first
    let claimed = await store.claimJob(60);
    while (claimed && claimed.id !== job.id) claimed = await store.claimJob(60);
    expect(claimed?.id).toBe(job.id);
    // worker "crashes" here: no complete/fail. Not claimable while leased…
    expect(await store.claimJob(60)).toBeNull();
    // …but claimable after the lease expires, with the attempt counted.
    const again = await store.claimJob(60, new Date(Date.now() + 61_000));
    expect(again?.id).toBe(job.id);
    expect(again?.attempts).toBe(2);
    await m.failJob(store, again!, "boom", false);
    expect((await store.get<{ status: string }>("jobs", job.id))?.status).toBe("dead");
  });
  it("an approved task is never executed twice", async () => {
    const store = m.storeFor("demo");
    const t = (await store.list<{ id: string; status: string; attempts: number }>("tasks")).find((x) => x.status === "approved")!;
    const r = await m.executeTask(store, t.id);
    expect(r.attempts).toBe(t.attempts);
  });
  it("global pause stops the queue", async () => {
    const store = m.storeFor("demo");
    await m.saveSettings(store, { globalPause: true }, "t");
    expect((await m.runJobs(store, 5)).paused).toBe(true);
    await m.saveSettings(store, { globalPause: false }, "t");
  });
});

describe("live environment safeguards", () => {
  it("live execution without an xAI key fails instead of simulating", async () => {
    const live = m.storeFor("live");
    await m.ensureBootstrap(live);
    const order = { id: "ord_live", serviceTemplateId: "seo-75", customerName: "Real Co", customerEmail: "a@b.c", requirements: "Audit example.com for technical SEO issues.", references: [], aiAssistanceConsent: true, quoteUsd: 75, status: "paid" as const, portalToken: "tok", messages: [], revisionRequests: [], createdAt: new Date().toISOString() };
    await live.upsert("orders", order);
    await m.startProjectFromOrder(live, order.id);
    await m.runJobs(live, 3);
    const tasks = await live.list<{ status: string; error?: string; outputSimulated?: boolean }>("tasks");
    expect(tasks.some((t) => /XAI_API_KEY/.test(t.error ?? ""))).toBe(true);
    expect(tasks.every((t) => !t.outputSimulated)).toBe(true);
    expect(await live.list("deliverables")).toHaveLength(0);
  });
  it("the live store cannot be reset", async () => {
    await expect(m.storeFor("live").reset()).rejects.toThrow(/demo/);
  });
});

describe("Grok adapter (mocked transport)", () => {
  const cfg = { apiKey: "test", base: "https://api.x.ai/v1", model: "grok-test", priceInPerM: 3, priceOutPerM: 15, timeoutMs: 1000 };
  it("sends a chat completion and prices usage", async () => {
    const f = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      expect(String(url)).toBe("https://api.x.ai/v1/chat/completions");
      expect((init!.headers as Record<string, string>).Authorization).toBe("Bearer test");
      const body = JSON.parse(String(init!.body));
      expect(body.messages[0].role).toBe("system");
      return new Response(JSON.stringify({ model: "grok-test", choices: [{ message: { content: "hello xai-ABCDEFGHIJKLMNOPQRSTUVWXYZ" } }], usage: { prompt_tokens: 1000, completion_tokens: 2000 } }));
    });
    const r = await m.grokChat({ system: "s", user: "u" }, cfg, f as unknown as typeof fetch);
    expect(r.costUsd).toBeCloseTo(0.003 + 0.03, 6);
    expect(r.text).toContain("[REDACTED KEY]");
    expect(r.simulated).toBe(false);
  });
  it("marks 429/5xx retryable and times out", async () => {
    const f429 = async () => new Response("slow down", { status: 429 });
    await expect(m.grokChat({ system: "s", user: "u" }, cfg, f429 as unknown as typeof fetch)).rejects.toMatchObject({ retryable: true });
    const hang = (_u: unknown, init?: RequestInit) => new Promise<Response>((_, rej) => init?.signal?.addEventListener("abort", () => rej(init.signal!.reason)));
    await expect(m.grokChat({ system: "s", user: "u" }, { ...cfg, timeoutMs: 50 }, hang as unknown as typeof fetch)).rejects.toThrow(/timed out/);
  });
});

describe("pause semantics", () => {
  it("pausing an agent defers its jobs without consuming attempts or dead-lettering", async () => {
    const store = m.storeFor("demo");
    const forge = (await m.getAgents(store)).find((a) => a.id === "GROK-013")!;
    await store.upsert("agents", { ...forge, paused: true });
    const project = (await store.list<{ id: string }>("projects"))[0];
    await store.upsert("tasks", { id: "tsk_pause", projectId: project.id, kind: "development", title: "Paused build", instructions: "x", agentId: "GROK-013", status: "queued", attempts: 0, maxAttempts: 3, weight: 1, costUsd: 0, tokens: 0, createdAt: new Date().toISOString() });
    const { job } = await m.enqueue(store, "execute_task", { taskId: "tsk_pause" }, "pause-test");
    // Drain repeatedly, as a worker would. Deferred jobs come back 60s later, so pretend time passes via runAfter reset.
    for (let i = 0; i < 4; i++) {
      await m.runJobs(store, 25);
      const j = (await store.get<{ runAfter: string } & Record<string, unknown>>("jobs", job.id))!;
      await store.upsert("jobs", { ...j, runAfter: new Date(0).toISOString() } as never);
    }
    const after = (await store.get<{ status: string; attempts: number; lastError?: string }>("jobs", job.id))!;
    expect(after.status).toBe("queued");
    expect(after.attempts).toBe(0);
    expect(after.lastError).toMatch(/paused/i);
    expect((await store.get<{ status: string; attempts: number }>("tasks", "tsk_pause"))?.attempts).toBe(0);
    // Resume → the same job runs and the task executes once.
    await store.upsert("agents", { ...forge, paused: false });
    await m.runJobs(store, 25);
    expect((await store.get<{ status: string }>("jobs", job.id))?.status).toBe("succeeded");
    expect(["approved", "queued", "awaiting_qa"]).toContain((await store.get<{ status: string }>("tasks", "tsk_pause"))?.status);
  });
});
