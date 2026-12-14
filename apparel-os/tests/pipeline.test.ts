// End-to-end design lifecycle against the local store: generate → QC → mockups → pending approval →
// explicit approval (locks the version) → revision after approval creates a new version needing re-approval.
import { beforeAll, describe, expect, it } from "vitest";
import { rmSync } from "node:fs";
import "@/lib/agents";
import { drain, enqueue, retryTask } from "@/lib/agents/queue";
import { db } from "@/lib/db";
import { approveDesign, createDesigns, importArtworkVersion, requestRevision } from "@/lib/services/designs";
import { renderSvg } from "@/lib/art/engine";
import { rasterize } from "@/lib/art/render";
import { getGarment, areaFor } from "@/lib/services/catalog";
import type { AgentTask, Design, DesignApproval, DesignVersion } from "@/lib/types";

beforeAll(() => {
  rmSync(".data-test", { recursive: true, force: true });
  delete process.env.ANTHROPIC_API_KEY; // deterministic, no paid calls in tests
});

async function settle() {
  for (let i = 0; i < 10; i++) {
    await drain({ maxTasks: 100, deadlineMs: 120_000 });
    const pending = (await db.list<AgentTask>("agent_tasks")).filter((t) => t.status === "pending" || t.status === "running");
    if (!pending.length) return;
  }
}

describe("design lifecycle", () => {
  let id = "";
  it("generates a design that reaches pending approval with a real QC report", async () => {
    await createDesigns({ count: 1, category: "Outdoor adventure", actor: "test" });
    await settle();
    const [d] = await db.list<Design>("designs");
    id = d.id;
    expect(d.status).toBe("pending_approval");
    const v = await db.get<DesignVersion>("design_versions", d.currentVersionId!);
    expect(v?.status).toBe("ready");
    expect(v?.qc?.checks.find((c) => c.id === "resolution")?.passed).toBe(true);
    expect(v?.mockups.front).toBeTruthy();
  }, 180_000);

  it("approval locks the version and is recorded", async () => {
    const d = (await db.get<Design>("designs", id))!;
    await approveDesign({ designId: id, versionId: d.currentVersionId!, actor: "test", via: "session", isOwner: true });
    const after = (await db.get<Design>("designs", id))!;
    expect(after.approvedVersionId).toBe(d.currentVersionId);
    expect((await db.get<DesignVersion>("design_versions", d.currentVersionId!))!.locked).toBe(true);
    expect((await db.list<DesignApproval>("design_approvals")).some((a) => a.designId === id && a.decision === "approved")).toBe(true);
  });

  it("a revision after approval creates a new version and requires re-approval", async () => {
    const before = (await db.get<Design>("designs", id))!;
    await requestRevision(id, "make the text larger", "test");
    await settle();
    const after = (await db.get<Design>("designs", id))!;
    expect(after.currentVersionId).not.toBe(before.currentVersionId);
    expect(after.versionCount).toBe(before.versionCount + 1);
    expect(after.status).toBe("pending_approval");
    // the approved version is untouched
    const old = (await db.get<DesignVersion>("design_versions", before.currentVersionId!))!;
    expect(old.locked).toBe(true);
  }, 180_000);
});

describe("artwork import", () => {
  it("adds imported artwork as a new version that goes through QC", async () => {
    const [d] = await db.list<Design>("designs");
    const cur = (await db.get<DesignVersion>("design_versions", d.currentVersionId!))!;
    const area = areaFor(await getGarment(d.garmentId), cur.concept.placement);
    // an RGBA PNG without DPI metadata, at the print area's pixel size
    const png = rasterize(renderSvg({ ...cur.concept, seed: cur.concept.seed + 5 }, Math.round(area.widthIn * area.dpi), Math.round(area.heightIn * area.dpi)), { dpi: 72 });
    const r = await importArtworkVersion({ designId: d.id, bytes: png, mime: "image/png", source: "test", text: cur.concept.headline, actor: "test" });
    await settle();
    const after = (await db.get<Design>("designs", d.id))!;
    expect(after.currentVersionId).toBe(r.versionId);
    const v = (await db.get<DesignVersion>("design_versions", r.versionId))!;
    expect(v.source).toBe("imported");
    expect(v.qc?.checks.find((c) => c.id === "dpi")?.passed).toBe(true);
    expect(after.status).toBe("pending_approval");
  }, 180_000);
  it("rejects non-PNG uploads without the imaging service", async () => {
    const [d] = await db.list<Design>("designs");
    await expect(importArtworkVersion({ designId: d.id, bytes: new Uint8Array([1, 2, 3]), mime: "image/jpeg", source: "test", actor: "test" })).rejects.toThrow(/PNG/);
  });
});

describe("task queue", () => {
  it("is idempotent by key and retries failed tasks", async () => {
    const a = await enqueue("orders.sync", {}, { idempotencyKey: "same-key" });
    const b = await enqueue("orders.sync", {}, { idempotencyKey: "same-key" });
    expect(b.id).toBe(a.id);
    await db.upsert("agent_tasks", { ...(await db.get<AgentTask>("agent_tasks", a.id))!, status: "failed", error: "boom" });
    const r = await retryTask(a.id);
    expect(r).toBeTruthy();
    expect((await db.get<AgentTask>("agent_tasks", a.id))!.status).toBe("pending");
  });
});
