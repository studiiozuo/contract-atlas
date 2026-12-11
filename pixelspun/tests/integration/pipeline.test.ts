// Full revenue pipeline against the real video service (FFmpeg) and the active store driver
// (local JSON by default; Postgres when DATABASE_URL is set — see scripts/test-db.sh).
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createReadStream, readFileSync } from "node:fs";
import { Readable } from "node:stream";
import path from "node:path";
import type { ChildProcess } from "node:child_process";
import { makeVideo, startVideoService, tmp, SRT } from "../helpers";

let vs: { url: string; proc: ChildProcess };
let work: string;

beforeAll(async () => {
  work = tmp("ps-int-");
  process.env.LOCAL_DATA_DIR = path.join(work, "data");
  process.env.MEDIA_ROOT = path.join(work, "media");
  process.env.TASK_BACKOFF_BASE_MS = "1";
  delete process.env.ANTHROPIC_API_KEY;
  vs = await startVideoService(process.env.MEDIA_ROOT);
  process.env.VIDEO_SERVICE_URL = vs.url;
  makeVideo(path.join(work, "source.mp4"));
});
afterAll(async () => {
  vs?.proc.kill();
  const { closeDb } = await import("@/lib/db/store");
  await closeDb();
});

const stream = (f: string) => Readable.toWeb(createReadStream(f)) as ReadableStream<Uint8Array>;
const uniq = () => Math.random().toString(36).slice(2, 8);

async function setup() {
  const { signUp } = await import("@/lib/auth/accounts");
  const r = await signUp({ email: `op-${uniq()}@example.com`, password: "correct horse battery", display_name: "Op", org_name: "PixelSpun Test" });
  return { orgId: r.orgId, user: { type: "user" as const, id: r.user.id }, userId: r.user.id };
}
const goodCampaign = (over: Record<string, unknown> = {}) => ({
  name: "Creator Growth Podcast Clips", official_url: "https://whop.com/example-campaign", advertiser: "Growth Pod", category: "podcast",
  platforms: ["tiktok", "youtube"], rate_per_1k_usd: 1.5, total_budget_usd: 5000, remaining_budget_usd: 4000, max_reward_per_submission_usd: 300,
  required_hashtags: ["#growthpod"], required_disclosure: "#ad", source_permission: "explicit",
  source_permission_evidence: "Terms: 'You may clip any episode from our official channel.'", expires_at: new Date(Date.now() + 20 * 86400000).toISOString(), ...over,
});

describe("acceptance pipeline", () => {
  it("runs campaign → source → transcript → candidates → render → QA → approval → publish → submission → payout", async () => {
    const { db } = await import("@/lib/db/store");
    const P = await import("@/lib/pipeline");
    const { drain } = await import("@/lib/orchestrator/queue");
    const { commandCenter } = await import("@/lib/metrics");
    const { orgId, user, userId } = await setup();

    // 2-3. import + terms + authorization; agents qualify & check compliance
    const c = await P.importCampaign(orgId, user, goodCampaign());
    await drain(orgId);
    let camp = (await db().get("campaigns", orgId, c.id))!;
    expect(camp.status).toBe("APPROVED");
    expect((camp.qualification as { kind: string }).kind).toBe("prediction");
    expect((camp.compliance as { result: string }).result).toBe("pass");
    camp = await P.activateCampaign(orgId, user, c.id);
    expect(camp.status).toBe("ACTIVE");

    // 4. upload authorized source
    const meta = { campaign_id: c.id, title: "Episode 12", rights_basis: "campaign_provided", authorization_evidence: "Campaign terms permit clipping official episodes", filename: "ep12.mp4", attest: true };
    const asset = await P.uploadSource(orgId, user, meta, stream(path.join(work, "source.mp4")));
    expect(asset.sha256).toHaveLength(64);

    // 5. transcription: no local whisper here → task blocks honestly, transcript upload resumes it
    await drain(orgId);
    const [tTask] = await db().list("agent_tasks", orgId, { idempotency_key: `transcribe:${asset.id}` });
    expect(tTask.status).toBe("blocked");
    expect((await db().get("source_assets", orgId, asset.id))!.duration_s).toBeGreaterThan(39);
    await P.attachTranscript(orgId, user, asset.id, SRT, "ep12.srt");
    await drain(orgId);

    // 6. candidates
    const cands = await db().list("clip_candidates", orgId, { source_asset_id: asset.id }, { orderBy: "score", desc: true });
    expect(cands.length).toBeGreaterThan(0);
    for (const x of cands) expect(SRT.replace(/\s+/g, " ")).toContain(x.transcript_excerpt.split(" ").slice(0, 4).join(" ")); // verbatim, never invented

    // 7. render a vertical subtitled clip
    const proj = await P.createClipProjectFromCandidate(orgId, cands[0].id, user);
    await P.editClipProject(orgId, user, proj.id, { publish_caption: `${cands[0].suggested_caption}\n#ad #growthpod` });
    await P.requestRender(orgId, user, proj.id);
    // unauthorized publication before approval is refused
    await drain(orgId);
    let p = (await db().get("clip_projects", orgId, proj.id))!;
    expect(p.stage).toBe("awaiting_approval");
    const clip = (await db().get("rendered_clips", orgId, p.current_render_id!))!;
    expect([clip.width, clip.height]).toEqual([1080, 1920]);
    expect(Math.abs(clip.duration_s - (p.end_s - p.start_s))).toBeLessThan(0.2);
    const [review] = await db().list("quality_reviews", orgId, { clip_project_id: proj.id });
    expect(review.passed).toBe(true);
    await expect(P.registerPublished(orgId, user, proj.id, { platform: "tiktok", url: "https://www.tiktok.com/@ps/video/1" })).rejects.toMatchObject({ code: "not_approved" });

    // 8. approve (signed)
    const [ap] = await db().list("approval_requests", orgId, { kind: "clip_publication", subject_id: proj.id, status: "pending" });
    const decided = await P.decideApproval(orgId, userId, ap.id, "approved", "Looks good");
    expect(decided.signature).toBeTruthy();
    await drain(orgId);
    p = (await db().get("clip_projects", orgId, proj.id))!;
    expect(p.stage).toBe("ready_to_publish");
    expect((await db().list("publishing_jobs", orgId, { clip_project_id: proj.id })).length).toBe(2);

    // 9. the MP4 exists on disk
    const { absPath } = await import("@/lib/storage");
    expect(readFileSync(absPath(clip.storage_key)).subarray(4, 8).toString()).toBe("ftyp");

    // 10. publish URL (platform must match campaign + URL host)
    await expect(P.registerPublished(orgId, user, proj.id, { platform: "instagram", url: "https://www.instagram.com/reel/x" })).rejects.toMatchObject({ code: "platform_not_permitted" });
    const post = await P.registerPublished(orgId, user, proj.id, { platform: "tiktok", url: "https://www.tiktok.com/@ps/video/1" });

    // 11. submission + duplicate refusal
    const sub = (await P.recordSubmission(orgId, user, post.id, { external_reference: "CR-1" }))!;
    expect(sub.status).toBe("submitted");
    await expect(P.recordSubmission(orgId, user, post.id, {})).rejects.toMatchObject({ code: "duplicate_submission" });
    await P.recordMetrics(orgId, user, post.id, { views: 120000, eligible_views: 100000, likes: 4000, comments: 100, shares: 300, completion_rate: 0.42, avg_watch_seconds: 11 });
    expect((await db().get("campaign_submissions", orgId, sub.id))!.estimated_reward_usd).toBe(150);
    await P.updateSubmission(orgId, user, sub.id, { status: "approved", approved_reward_usd: 150 });

    // estimated/approved is NOT received cash
    let cc = await commandCenter(orgId);
    expect(cc.received.lifetime).toBe(0);
    expect(cc.pending_approved_usd).toBe(150);

    // 12. actual payout
    await P.recordPayout(orgId, user, { amount_usd: 150, payout_reference: "WHOP-PO-001", received_at: new Date().toISOString(), payer: "Whop", campaign_submission_id: sub.id });
    await expect(P.recordPayout(orgId, user, { amount_usd: 150, payout_reference: "WHOP-PO-001", received_at: new Date().toISOString() })).rejects.toMatchObject({ code: "duplicate_payout" });

    // 13-15. dashboard + milestones from received payouts
    cc = await commandCenter(orgId);
    expect(cc.received.lifetime).toBe(150);
    expect(cc.received.today).toBe(150);
    expect(cc.office.current.level).toBe(2);
    const ups = await db().list("office_upgrades", orgId);
    expect(ups.map((u) => u.level).sort()).toEqual([1, 2]);
    const ach = (await db().list("agent_achievements", orgId)).map((a) => a.achievement_key);
    expect(ach).toEqual(expect.arrayContaining(["first_render", "first_publish", "first_payout", "received_100"]));
    expect((await db().get("clip_projects", orgId, proj.id))!.stage).toBe("paid");

    // 14. real agent activity
    const events = await db().list("agent_events", orgId);
    for (const k of ["campaign_hunter", "financial_analyst", "compliance_officer", "content_researcher", "viral_strategist", "creative_director", "video_editor", "quality_inspector", "distribution_manager", "rewards_manager"])
      expect(events.some((e) => e.agent_key === k)).toBe(true);
    const editor = (await db().list("agents", orgId, { agent_key: "video_editor" }))[0];
    expect(editor.tasks_completed).toBeGreaterThan(0);

    // 17. audit log + immutable ledger
    const audits = (await db().list("audit_logs", orgId)).map((a) => a.action);
    expect(audits).toEqual(expect.arrayContaining(["campaign.import", "campaign.activate", "source.upload", "approval.approved", "post.register", "payout.record"]));
    const [payout] = await db().list("payouts", orgId);
    await expect(db().update("payouts", orgId, payout.id, { amount_usd: 9999 })).rejects.toMatchObject({ code: "immutable" });
  });
});

describe("failure cases", () => {
  it("blocks production when permissions are unclear and requires human review", async () => {
    const { db } = await import("@/lib/db/store");
    const P = await import("@/lib/pipeline");
    const { drain } = await import("@/lib/orchestrator/queue");
    const { orgId, user, userId } = await setup();
    const c = await P.importCampaign(orgId, user, goodCampaign({ source_permission: "unknown", source_permission_evidence: "" }));
    await drain(orgId);
    expect((await db().get("campaigns", orgId, c.id))!.status).toBe("UNDER_REVIEW");
    await expect(P.activateCampaign(orgId, user, c.id)).rejects.toMatchObject({ code: "activation_blocked" });
    await expect(P.uploadSource(orgId, user, { campaign_id: c.id, title: "x", rights_basis: "own_content", authorization_evidence: "my own recording", filename: "a.mp4", attest: true }, stream(path.join(work, "source.mp4")))).rejects.toMatchObject({ code: "campaign_not_active" });
    // signed human compliance approval unlocks activation
    const [ap] = await db().list("approval_requests", orgId, { kind: "compliance_review", subject_id: c.id, status: "pending" });
    await P.decideApproval(orgId, userId, ap.id, "approved", "Confirmed with advertiser by email");
    expect((await P.activateCampaign(orgId, user, c.id)).status).toBe("ACTIVE");
  });

  it("refuses expired campaigns", async () => {
    const { db } = await import("@/lib/db/store");
    const P = await import("@/lib/pipeline");
    const { drain } = await import("@/lib/orchestrator/queue");
    const { orgId, user } = await setup();
    const c = await P.importCampaign(orgId, user, goodCampaign({ expires_at: new Date(Date.now() - 86400000).toISOString() }));
    await drain(orgId);
    expect((await db().get("campaigns", orgId, c.id))!.status).toBe("EXPIRED");
    await expect(P.activateCampaign(orgId, user, c.id)).rejects.toMatchObject({ code: "activation_blocked" });
  });

  it("enforces budget limits: paid AI calls are refused in lean mode", async () => {
    const { assertCanSpend, BudgetError } = await import("@/lib/budget");
    const { orgId } = await setup();
    await expect(assertCanSpend(orgId, 0.01)).rejects.toBeInstanceOf(BudgetError);
    const { db } = await import("@/lib/db/store");
    const [l] = await db().list("budget_limits", orgId);
    await db().update("budget_limits", orgId, l.id, { paid_services_authorized: true, daily_spend_limit_usd: 0.02 });
    await expect(assertCanSpend(orgId, 0.03)).rejects.toMatchObject({ code: "daily_spend_limit" });
    await expect(assertCanSpend(orgId, 0.001)).resolves.toBeTruthy();
  });

  it("marks invalid video files invalid without retry loops", async () => {
    const { db } = await import("@/lib/db/store");
    const P = await import("@/lib/pipeline");
    const { drain } = await import("@/lib/orchestrator/queue");
    const { orgId, user } = await setup();
    const c = await P.importCampaign(orgId, user, goodCampaign());
    await drain(orgId);
    await P.activateCampaign(orgId, user, c.id);
    const garbage = new Blob([new Uint8Array(4096).map((_, i) => (i * 7) % 251)]).stream();
    const a = await P.uploadSource(orgId, user, { campaign_id: c.id, title: "bad", rights_basis: "own_content", authorization_evidence: "my own recording", filename: "bad.mp4", attest: true }, garbage);
    await drain(orgId);
    expect((await db().get("source_assets", orgId, a.id))!.status).toBe("invalid");
    const [probe] = await db().list("agent_tasks", orgId, { idempotency_key: `probe:${a.id}` });
    expect(probe.status).toBe("dead_letter");
    expect(probe.retry_count).toBe(0);
    const [dep] = await db().list("agent_tasks", orgId, { idempotency_key: `analyze:${a.id}` });
    expect(dep.status).toBe("cancelled");
    await expect(P.uploadSource(orgId, user, { campaign_id: c.id, title: "pdf", rights_basis: "own_content", authorization_evidence: "my own recording", filename: "x.pdf", attest: true }, garbage)).rejects.toMatchObject({ code: "unsupported_type" });
  });

  it("dead-letters rendering failures and pauses on emergency stop", async () => {
    const { db } = await import("@/lib/db/store");
    const P = await import("@/lib/pipeline");
    const { drain, tick } = await import("@/lib/orchestrator/queue");
    const { workforceControl } = await import("@/lib/controls");
    const { orgId, user, userId } = await setup();
    const c = await P.importCampaign(orgId, user, goodCampaign());
    await drain(orgId);
    await P.activateCampaign(orgId, user, c.id);
    const a = await P.uploadSource(orgId, user, { campaign_id: c.id, title: "ep", rights_basis: "campaign_provided", authorization_evidence: "campaign terms allow it", filename: "ep.mp4", attest: true }, stream(path.join(work, "source.mp4")));
    await P.attachTranscript(orgId, user, a.id, SRT, "ep.srt");
    await drain(orgId);
    // a range beyond the source end → video service 422 → non-retryable dead letter
    const proj = await P.createClipProject(orgId, user, { source_asset_id: a.id, title: "bad range", start_s: 30, end_s: 90 });
    await P.requestRender(orgId, user, proj.id);
    await drain(orgId);
    const renders = await db().list("agent_tasks", orgId, { task_type: "clip.render" });
    expect(renders[0].status).toBe("dead_letter");
    expect((await db().list("render_jobs", orgId))[0].status).toBe("failed");

    // 16. emergency stop
    await workforceControl(orgId, userId, "emergency_stop");
    const ok = await P.createClipProject(orgId, user, { source_asset_id: a.id, title: "ok", start_s: 0, end_s: 14 });
    await expect(P.requestRender(orgId, user, ok.id)).rejects.toMatchObject({ code: "emergency_stop" });
    expect((await tick(orgId)).skipped).toBe("workforce_paused");
    await workforceControl(orgId, userId, "clear_emergency_stop");
    await workforceControl(orgId, userId, "start");
    expect((await tick(orgId)).skipped).toBeNull();
  });

  it("isolates organizations", async () => {
    const { db } = await import("@/lib/db/store");
    const P = await import("@/lib/pipeline");
    const a = await setup();
    const b = await setup();
    const c = await P.importCampaign(a.orgId, a.user, goodCampaign());
    expect(await db().get("campaigns", b.orgId, c.id)).toBeNull();
    expect((await db().list("campaigns", b.orgId)).length).toBe(0);
    await expect(db().update("campaigns", b.orgId, c.id, { name: "pwned" })).rejects.toMatchObject({ code: "not_found" });
    await expect(P.activateCampaign(b.orgId, b.user, c.id)).rejects.toMatchObject({ code: "not_found" });
    const { assertOrgKey } = await import("@/lib/storage");
    expect(() => assertOrgKey(b.orgId, `org/${a.orgId}/sources/x.mp4`)).toThrow();
  });
});
