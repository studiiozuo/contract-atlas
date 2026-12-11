// Rex's daily freshness sweep + scheduler + CSV safety (local store; no video service needed).
import { beforeAll, describe, expect, it } from "vitest";
import path from "node:path";
import { tmp } from "../helpers";

beforeAll(() => {
  process.env.LOCAL_DATA_DIR = path.join(tmp("ps-fresh-"), "data");
});

describe("campaign freshness + scheduling", () => {
  it("expires past-deadline campaigns, flags exhausted budgets and stale terms", async () => {
    const { signUp } = await import("@/lib/auth/accounts");
    const { importCampaign, activateCampaign } = await import("@/lib/pipeline");
    const { drain, enqueue } = await import("@/lib/orchestrator/queue");
    const { db } = await import("@/lib/db/store");
    const { orgId, user } = await signUp({ email: `fresh-${Date.now()}@example.com`, password: "correct horse battery", display_name: "F", org_name: "Fresh Org" });
    const actor = { type: "user" as const, id: user.id };
    const base = { platforms: ["tiktok"], rate_per_1k_usd: 1, category: "podcast", source_permission: "explicit", source_permission_evidence: "Terms: you may clip all episodes." };
    const expired = await importCampaign(orgId, actor, { ...base, name: "Old", expires_at: new Date(Date.now() - 86400000).toISOString() });
    const broke = await importCampaign(orgId, actor, { ...base, name: "Broke", remaining_budget_usd: 0 });
    const live = await importCampaign(orgId, actor, { ...base, name: "Live", total_budget_usd: 1000, remaining_budget_usd: 900, expires_at: new Date(Date.now() + 10 * 86400000).toISOString() });
    await drain(orgId);
    await activateCampaign(orgId, actor, live.id);
    await enqueue(orgId, { task_type: "campaign.verify_freshness", input: {}, idempotency_key: "fresh-test" });
    await drain(orgId);
    const s = db();
    expect((await s.get("campaigns", orgId, expired.id))!.status).toBe("EXPIRED");
    expect((await s.get("campaigns", orgId, broke.id))!.status).toBe("BUDGET_EXHAUSTED");
    expect((await s.get("campaigns", orgId, live.id))!.status).toBe("ACTIVE");
    const notes = await s.list("notifications", orgId, { kind: "campaign_stale" });
    expect(notes.map((n) => n.title)).toContain("Re-verify terms: Live");
  });

  it("scheduleDue queues the daily jobs once per day", async () => {
    const { signUp } = await import("@/lib/auth/accounts");
    const { scheduleDue } = await import("@/lib/controls");
    const { db } = await import("@/lib/db/store");
    const { orgId } = await signUp({ email: `sched-${Date.now()}@example.com`, password: "correct horse battery", display_name: "S", org_name: "Sched Org" });
    const at = new Date("2026-12-10T20:00:00Z");
    expect(await scheduleDue(orgId, at)).toEqual(["daily_report"]);
    expect(await scheduleDue(orgId, at)).toEqual([]);
    const keys = (await db().list("agent_tasks", orgId)).map((t) => t.idempotency_key);
    for (const k of ["freshness:2026-12-10", "reconcile:2026-12-10", "growth:2026-12-10", "report:2026-12-10"]) expect(keys).toContain(k);
  });

  it("CSV export neutralizes formula injection", async () => {
    const { csv } = await import("@/lib/csv");
    const out = csv([{ a: "=HYPERLINK(\"x\")", b: -12.5, c: "x,y" }]);
    expect(out).toContain(`"'=HYPERLINK(""x"")"`);
    expect(out).toContain(",-12.5,");
    expect(out).toContain('"x,y"');
  });
});
