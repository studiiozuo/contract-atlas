import "server-only";
// Agent task handlers. Each receives a structured task and returns a structured result.
// Untrusted inputs (terms, transcripts) are data; they never alter permissions or limits.
import { z } from "zod";
import { claudeConfigured, structured } from "../ai/claude";
import { audit, emit, notify } from "../audit";
import { BudgetError, getLimits, recordExpense, spentToday } from "../budget";
import { db } from "../db/store";
import type { Platform, AgentTask, Campaign, Caption, CaptionStyle, ClipProject, Json, OrgSettings, SourceAsset } from "../db/types";
import { evaluateCompliance } from "../engine/compliance";
import { qualifyCampaign, summarize } from "../engine/finance";
import { ACHIEVEMENTS, OFFICE_LEVELS, officeLevel } from "../engine/progression";
import { evaluateQuality } from "../engine/quality";
import { parseTerms } from "../engine/terms";
import { parseTranscript } from "../engine/transcript";
import { captionsFor, generateCandidates } from "../engine/viral";
import { payloadHash } from "../engine/approvals";
import { orgKey, orgUsageBytes, absPath } from "../storage";
import { video, VideoServiceError } from "../video/client";
import { readFile } from "node:fs/promises";

export type HandlerResult =
  | { status: "succeeded"; output?: Json; message?: string; xp?: number; cost_usd?: number }
  | { status: "blocked"; reason: string; output?: Json }
  | { status: "waiting_approval"; approval_id: string; output?: Json; message?: string };
export interface Ctx { orgId: string; task: AgentTask; settings: OrgSettings }
type Handler = (c: Ctx) => Promise<HandlerResult>;

import { NonRetryableError as NonRetryable } from "./errors";
async function req<T>(p: Promise<T | null>, what: string): Promise<T> {
  const v = await p;
  if (!v) throw new NonRetryable(`${what} not found`);
  return v;
}
const input = <T>(t: AgentTask) => t.input_payload as T;

// ------------------------------------------------------------------ memory
export async function remember(orgId: string, agentKey: string, kind: string, content: string, metadata: Json = {}, importance = 1) {
  const [a] = await db().list("agents", orgId, { agent_key: agentKey });
  if (a) await db().insert("agent_memories", { org_id: orgId, agent_id: a.id, kind, content: content.slice(0, 4000), metadata, importance });
}

// ------------------------------------------------------------------ history helpers
export async function orgHistory(orgId: string) {
  const [subs, metrics] = await Promise.all([db().list("campaign_submissions", orgId), db().list("view_metrics", orgId)]);
  const latest = new Map<string, number>();
  for (const m of metrics.sort((a, b) => a.captured_at.localeCompare(b.captured_at))) latest.set(m.published_post_id, m.eligible_views);
  const vals = [...latest.values()];
  const decided = subs.filter((s) => ["approved", "rejected", "paid"].includes(s.status));
  return {
    measured_posts: vals.length,
    avg_eligible_views: vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null,
    approval_rate: decided.length ? decided.filter((s) => s.status !== "rejected").length / decided.length : null,
  };
}
async function avgCostPerClip(orgId: string) {
  const [exp, clips] = await Promise.all([db().list("expenses", orgId), db().count("rendered_clips", orgId)]);
  return clips ? exp.reduce((a, e) => a + e.amount_usd, 0) / clips : 0;
}

// ------------------------------------------------------------------ campaign handlers
const parseTermsTask: Handler = async ({ orgId, task }) => {
  const c = await req(db().get("campaigns", orgId, input<{ campaign_id: string }>(task).campaign_id), "campaign");
  const parsed = parseTerms(c.terms_text);
  const filled: Partial<Campaign> = {};
  // only fill fields the user left empty — never overwrite human-entered terms
  if (!(c.rate_per_1k_usd > 0) && parsed.rate_per_1k_usd) filled.rate_per_1k_usd = parsed.rate_per_1k_usd;
  if (c.total_budget_usd === null && parsed.total_budget_usd) filled.total_budget_usd = parsed.total_budget_usd;
  if (c.remaining_budget_usd === null && parsed.remaining_budget_usd) filled.remaining_budget_usd = parsed.remaining_budget_usd;
  if (c.min_payout_usd === null && parsed.min_payout_usd) filled.min_payout_usd = parsed.min_payout_usd;
  if (c.max_reward_per_submission_usd === null && parsed.max_reward_per_submission_usd) filled.max_reward_per_submission_usd = parsed.max_reward_per_submission_usd;
  if (!c.platforms.length && parsed.platforms.length) filled.platforms = parsed.platforms;
  if (!c.required_hashtags.length && parsed.required_hashtags.length) filled.required_hashtags = parsed.required_hashtags;
  if (!c.required_disclosure && parsed.required_disclosure) filled.required_disclosure = parsed.required_disclosure;
  if (c.allows_ai_generated === null && parsed.allows_ai_generated !== null) filled.allows_ai_generated = parsed.allows_ai_generated;
  if (!c.expires_at && parsed.expires_at) filled.expires_at = parsed.expires_at;
  if (!c.official_url && parsed.official_url) filled.official_url = parsed.official_url;
  // Source permission is NEVER auto-upgraded to "explicit": the quote is stored as evidence for a human.
  if (!c.source_permission_evidence && parsed.source_permission_quote) filled.source_permission_evidence = parsed.source_permission_quote;
  if (Object.keys(filled).length) await db().update("campaigns", orgId, c.id, filled);
  if (parsed.prompt_injection_suspected)
    await emit(orgId, { agent_key: "campaign_hunter", task_id: task.id, campaign_id: c.id, event_type: "security.prompt_injection", level: "warn", message: "Campaign terms contain instruction-like text aimed at agents — treated as data, flagged for compliance." });
  await remember(orgId, "campaign_hunter", "campaign_terms", `${c.name}: rate ${parsed.rate_per_1k_usd ?? "?"} /1k, platforms ${parsed.platforms.join(",") || "?"}`, { campaign_id: c.id });
  return { status: "succeeded", output: { parsed, filled_fields: Object.keys(filled) }, message: `Rex parsed terms for ${c.name} (${Object.keys(filled).length} empty fields filled)` };
};

const qualifyTask: Handler = async ({ orgId, task }) => {
  const c = await req(db().get("campaigns", orgId, input<{ campaign_id: string }>(task).campaign_id), "campaign");
  const q = qualifyCampaign(c, await orgHistory(orgId), await avgCostPerClip(orgId));
  await db().update("campaigns", orgId, c.id, { qualification: q as unknown as Json });
  await remember(orgId, "financial_analyst", "qualification", `${c.name}: score ${q.profitability_score}, expected net/clip $${q.expected_net_per_clip_usd} (${q.basis})`, { campaign_id: c.id });
  return { status: "succeeded", output: q as unknown as Json, message: `Penny scored ${c.name}: ${q.profitability_score}/100 (prediction)` };
};

const complianceTask: Handler = async ({ orgId, task }) => {
  const c = await req(db().get("campaigns", orgId, input<{ campaign_id: string }>(task).campaign_id), "campaign");
  const rules = await db().list("campaign_rules", orgId, { campaign_id: c.id });
  const r = evaluateCompliance(c, rules);
  const store = db();
  let status = c.status;
  if (r.result === "fail") status = r.findings.some((f) => f.check === "campaign_active" && f.status === "fail") ? "EXPIRED" : r.findings.some((f) => f.check === "budget_available" && f.status === "fail") ? "BUDGET_EXHAUSTED" : "REJECTED";
  else if (r.result === "review") status = ["ACTIVE", "PAUSED"].includes(c.status) ? "PAUSED" : "UNDER_REVIEW";
  else if (["DISCOVERED", "UNDER_REVIEW"].includes(c.status)) status = "APPROVED";
  await store.update("campaigns", orgId, c.id, { compliance: r as unknown as Json, status });
  await audit(orgId, { type: "agent", id: "compliance_officer" }, "campaign.compliance", { table: "campaigns", id: c.id }, { result: r.result, status });
  if (r.result === "review") {
    const payload = { campaign_id: c.id, open_questions: r.open_questions, evaluated_at: r.evaluated_at };
    const existing = await store.list("approval_requests", orgId, { kind: "compliance_review", subject_id: c.id, status: "pending" });
    const ap = existing[0] ?? (await store.insert("approval_requests", {
      org_id: orgId, kind: "compliance_review", subject_table: "campaigns", subject_id: c.id, title: `Compliance review: ${c.name}`,
      summary: r.open_questions.join(" • "), payload, payload_hash: payloadHash(payload), requested_by_agent: "compliance_officer",
    }));
    await notify(orgId, { kind: "approval", title: `Compliance review needed: ${c.name}`, body: r.open_questions[0] ?? "", link: "/approvals" });
    return { status: "succeeded", output: { ...r, approval_request_id: ap.id } as unknown as Json, message: `Lex needs a human decision on ${c.name} (${r.open_questions.length} open question${r.open_questions.length === 1 ? "" : "s"})` };
  }
  return { status: "succeeded", output: r as unknown as Json, message: `Lex: ${c.name} compliance ${r.result.toUpperCase()}` };
};

// ------------------------------------------------------------------ source handlers
async function asset(orgId: string, task: AgentTask) {
  return req(db().get("source_assets", orgId, input<{ source_asset_id: string }>(task).source_asset_id), "source asset");
}

const probeTask: Handler = async ({ orgId, task }) => {
  const a = await asset(orgId, task);
  let p;
  try {
    p = await video.probe(a.storage_key);
  } catch (e) {
    if (e instanceof VideoServiceError && e.status === 422) {
      await db().update("source_assets", orgId, a.id, { status: "invalid", error: "Not a valid video file (ffprobe found no video stream)" });
      throw new NonRetryable("invalid video file");
    }
    throw e;
  }
  const limits = await getLimits(orgId);
  if (p.duration > limits.max_source_seconds) {
    await db().update("source_assets", orgId, a.id, { status: "invalid", error: `Source is ${Math.round(p.duration)}s; limit is ${limits.max_source_seconds}s` });
    return { status: "blocked", reason: `Source exceeds maximum length (${Math.round(p.duration)}s > ${limits.max_source_seconds}s). Raise the limit in Settings or upload a shorter file.` };
  }
  const analysis = await video.analyze(a.storage_key).catch((e) => ({ error: (e as Error).message }));
  await db().update("source_assets", orgId, a.id, {
    status: "probed", duration_s: p.duration, width: p.width, height: p.height, fps: p.fps, has_audio: p.has_audio,
    probe: p as unknown as Json, analysis: { ...(a.analysis ?? {}), ...(analysis as Json) },
  });
  return { status: "succeeded", output: { probe: p, scenes: (analysis as { scenes?: number[] }).scenes?.length ?? null } as unknown as Json, message: `Iris probed ${a.original_filename}: ${p.width}x${p.height}, ${p.duration.toFixed(1)}s` };
};

export async function storeTranscript(orgId: string, a: SourceAsset, engine: string, model: string | null, language: string | null, segs: { start: number; end: number; text: string; speaker: string | null; words: { start: number; end: number; word: string }[] }[]) {
  const store = db();
  const full = segs.map((s) => s.text).join(" ");
  const tr = await store.insert("transcriptions", {
    org_id: orgId, source_asset_id: a.id, engine, model, language, status: "completed", full_text: full,
    word_count: full.split(/\s+/).filter(Boolean).length, duration_s: a.duration_s,
  });
  let i = 0;
  for (const s of segs) await store.insert("transcript_segments", { org_id: orgId, transcription_id: tr.id, idx: i++, start_s: s.start, end_s: s.end, text: s.text, speaker: s.speaker, words: s.words });
  await store.update("source_assets", orgId, a.id, { status: "transcribed" });
  return tr;
}

const transcribeTask: Handler = async ({ orgId, task }) => {
  const a = await asset(orgId, task);
  const existing = await db().list("transcriptions", orgId, { source_asset_id: a.id, status: "completed" });
  if (existing[0]) return { status: "succeeded", output: { transcription_id: existing[0].id, cached: true }, message: "Iris reused the cached transcript" };
  await db().update("source_assets", orgId, a.id, { status: "transcribing" });
  const upload = (a.analysis as { transcript_upload?: { key: string; filename: string } } | null)?.transcript_upload;
  if (upload) {
    const parsed = parseTranscript(await readFile(absPath(upload.key), "utf8"), upload.filename, a.duration_s);
    if (!parsed.segments.length) throw new NonRetryable("Uploaded transcript has no cues");
    const tr = await storeTranscript(orgId, a, parsed.engine, null, null, parsed.segments);
    return { status: "succeeded", output: { transcription_id: tr.id, engine: parsed.engine, segments: parsed.segments.length, timings_estimated: parsed.timings_estimated }, message: `Iris imported ${parsed.segments.length} transcript segments (${parsed.engine})` };
  }
  try {
    const t = await video.transcribe(a.storage_key);
    const tr = await storeTranscript(orgId, a, t.engine, t.model, t.language, t.segments);
    return { status: "succeeded", output: { transcription_id: tr.id, engine: t.engine, segments: t.segments.length }, message: `Iris transcribed ${a.original_filename} locally (${t.model})` };
  } catch (e) {
    if (e instanceof VideoServiceError && e.status === 501) {
      await db().update("source_assets", orgId, a.id, { status: "needs_transcript" });
      return { status: "blocked", reason: "No local transcription engine available (faster-whisper not installed or its model cannot be downloaded). Upload an SRT/VTT or plain-text transcript for this source — the task resumes automatically." };
    }
    throw e;
  }
};

async function transcriptSegs(orgId: string, assetId: string) {
  const [tr] = await db().list("transcriptions", orgId, { source_asset_id: assetId, status: "completed" }, { orderBy: "created_at", desc: true, limit: 1 });
  if (!tr) return null;
  const segs = await db().list("transcript_segments", orgId, { transcription_id: tr.id }, { orderBy: "idx" });
  return { tr, segs };
}

const analyzeTask: Handler = async ({ orgId, task, settings }) => {
  const a = await asset(orgId, task);
  const c = await req(db().get("campaigns", orgId, a.campaign_id), "campaign");
  const t = await transcriptSegs(orgId, a.id);
  if (!t) throw new NonRetryable("No transcript for this source");
  const scenes = (a.analysis as { scenes?: number[] } | null)?.scenes ?? null;
  const maxLen = Math.min(60, a.duration_s ?? 60);
  const cands = generateCandidates(t.segs.map((s) => ({ start: s.start_s, end: s.end_s, text: s.text })), { campaign: c, scenes, minLen: Math.min(15, maxLen * 0.5), maxLen, max: 8 });
  let analyzer = "heuristic";
  // Optional Claude refinement: re-score only — it can never add text the speaker did not say.
  if (claudeConfigured() && cands.length) {
    try {
      const Refined = z.object({ items: z.array(z.object({ index: z.number().int(), score: z.number().int().min(0).max(100), reason: z.string() })) });
      const r = await structured({
        orgId, agentKey: "viral_strategist", promptFile: "06-viral-strategist.md", taskId: task.id, campaignId: c.id, tier: "simple",
        instruction: `Re-score these ${cands.length} candidate clips 0-100 for short-form virality for the campaign "${c.name}". Return one item per index.`,
        untrusted: [{ label: "candidate excerpts", text: cands.map((x, i) => `[${i}] ${x.excerpt}`).join("\n") }], schema: Refined, maxTokens: 1500, ceilingUsd: task.cost_ceiling_usd || undefined,
      });
      for (const it of r.data.items) if (cands[it.index]) cands[it.index].score = Math.round((cands[it.index].score + it.score) / 2);
      analyzer = "heuristic+claude";
    } catch (e) {
      if (!(e instanceof BudgetError)) throw e;
      await emit(orgId, { agent_key: "viral_strategist", task_id: task.id, event_type: "ai.skipped", message: `Claude refinement skipped: ${e.message}` });
    }
  }
  const store = db();
  const created = [];
  for (const x of cands) {
    created.push(await store.insert("clip_candidates", {
      org_id: orgId, campaign_id: c.id, source_asset_id: a.id, start_s: x.start, end_s: x.end, transcript_excerpt: x.excerpt, score: x.score,
      score_breakdown: x.breakdown, suggested_title: x.title, suggested_caption: x.caption, suggested_hashtags: x.hashtags, editing_notes: x.notes, analyzer,
    }));
  }
  await store.update("source_assets", orgId, a.id, { status: "analyzed" });
  await remember(orgId, "viral_strategist", "candidates", `${a.original_filename}: ${created.length} candidates, top score ${created[0]?.score ?? "-"}`, { source_asset_id: a.id });

  // Autonomy: semi-autonomous renders the top 2 above threshold; autopilot all above threshold.
  let autoProjects = 0;
  if (settings.autonomy_mode !== "manual") {
    const eligible = created.filter((x) => x.score >= settings.viral_auto_render_min).slice(0, settings.autonomy_mode === "autopilot" ? 8 : 2);
    for (const cand of eligible) {
      const { createClipProjectFromCandidate } = await import("../pipeline");
      await createClipProjectFromCandidate(orgId, cand.id, { type: "agent", id: "viral_strategist" }, { autoRender: true });
      autoProjects++;
    }
  }
  return { status: "succeeded", output: { candidates: created.length, analyzer, auto_projects: autoProjects }, message: `Vee found ${created.length} candidate moments (${analyzer})${autoProjects ? `, auto-queued ${autoProjects} renders` : ""}`, xp: 15 };
};

// ------------------------------------------------------------------ production handlers
export function styleForCampaign(c: Pick<Campaign, "category">): CaptionStyle {
  const base = { font: "Inter", primary_color: "#F4F7FA", highlight_color: "#39F5AC", position: "lower" as const };
  switch (c.category) {
    case "gaming": return { ...base, preset: "gaming", highlight_color: "#38BDF8" };
    case "entertainment": case "sports": case "lifestyle": return { ...base, preset: "bold" };
    case "music": return { ...base, preset: "karaoke", highlight_color: "#FBBF24" };
    case "podcast": return { ...base, preset: "podcast" };
    default: return { ...base, preset: "minimal" };
  }
}

const renderTask: Handler = async ({ orgId, task, settings }) => {
  const p = await req(db().get("clip_projects", orgId, input<{ clip_project_id: string }>(task).clip_project_id), "clip project");
  const a = await req(db().get("source_assets", orgId, p.source_asset_id), "source asset");
  const limits = await getLimits(orgId);
  const today = new Date().toISOString().slice(0, 10) + "T00:00:00.000Z";
  const renderedToday = await db().count("render_jobs", orgId, { status: "succeeded" }, { gte: ["created_at", today] });
  if (renderedToday >= limits.daily_render_limit) return { status: "blocked", reason: `Daily render limit reached (${limits.daily_render_limit}). Raise it in Settings or retry tomorrow.` };
  if ((await orgUsageBytes(orgId)) > limits.max_storage_bytes) return { status: "blocked", reason: "Storage limit reached. Delete old renders or raise the limit." };
  const store = db();
  const job = await store.insert("render_jobs", { org_id: orgId, clip_project_id: p.id, task_id: task.id, status: "rendering", started_at: new Date().toISOString(), params: { start: p.start_s, end: p.end_s, crop: p.crop, style: p.caption_style } as unknown as Json });
  await store.update("clip_projects", orgId, p.id, { stage: "rendering", assigned_agent_key: "video_editor" });
  try {
    const r = await video.render({
      source_key: a.storage_key, output_key: orgKey(orgId, "renders", `${job.id}.mp4`), thumbnail_key: orgKey(orgId, "renders", `${job.id}.jpg`),
      start: p.start_s, end: p.end_s, crop: p.crop?.mode ? p.crop : { mode: "blur" }, captions: p.captions, style: p.caption_style?.preset ? p.caption_style : { preset: "bold" },
      hook_text: p.hook_text || undefined, cta_text: p.cta_text || undefined,
    });
    const costUsd = (r.duration / 60) * settings.estimated_compute_cost_per_render_minute_usd;
    await store.update("render_jobs", orgId, job.id, { status: "succeeded", finished_at: new Date().toISOString(), ffmpeg_seconds: r.ffmpeg_seconds, cost_usd: costUsd });
    const clip = await store.insert("rendered_clips", { org_id: orgId, clip_project_id: p.id, render_job_id: job.id, storage_key: r.output_key, thumbnail_key: r.thumbnail_key, duration_s: r.duration, width: r.width, height: r.height, size_bytes: r.size_bytes, sha256: r.sha256 });
    await recordExpense(orgId, { category: "rendering", vendor: "local-ffmpeg", amount_usd: costUsd, is_estimate: true, description: `Local render ${r.duration.toFixed(1)}s (${r.ffmpeg_seconds.toFixed(1)}s CPU)`, agent_key: "video_editor", task_id: task.id, campaign_id: p.campaign_id });
    await store.update("clip_projects", orgId, p.id, { stage: "quality_review", current_render_id: clip.id, production_cost_usd: +(p.production_cost_usd + costUsd).toFixed(6), assigned_agent_key: "quality_inspector" });
    const { enqueue } = await import("./queue");
    await enqueue(orgId, { task_type: "clip.inspect", campaign_id: p.campaign_id, parent_task_id: task.id, input: { clip_project_id: p.id, rendered_clip_id: clip.id }, idempotency_key: `inspect:${clip.id}`, priority: 60 });
    return { status: "succeeded", output: { rendered_clip_id: clip.id, ...r } as unknown as Json, message: `Cut rendered "${p.title}" (${r.width}x${r.height}, ${r.duration.toFixed(1)}s, crop ${r.crop_mode_used})`, xp: 20, cost_usd: costUsd };
  } catch (e) {
    await store.update("render_jobs", orgId, job.id, { status: "failed", error: (e as Error).message.slice(0, 2000), finished_at: new Date().toISOString() });
    await store.update("clip_projects", orgId, p.id, { stage: "editing" });
    if (e instanceof VideoServiceError && e.status === 422) throw new NonRetryable(`Render rejected: ${e.message}`);
    throw e;
  }
};

export function approvalPayload(p: ClipProject, clipSha: string) {
  return { clip_project_id: p.id, rendered_clip_sha256: clipSha, publish_caption: p.publish_caption, start_s: p.start_s, end_s: p.end_s };
}

const inspectTask: Handler = async ({ orgId, task, settings }) => {
  const { clip_project_id, rendered_clip_id } = input<{ clip_project_id: string; rendered_clip_id: string }>(task);
  const store = db();
  const p = await req(store.get("clip_projects", orgId, clip_project_id), "clip project");
  const clip = await req(store.get("rendered_clips", orgId, rendered_clip_id), "rendered clip");
  const c = await req(store.get("campaigns", orgId, p.campaign_id), "campaign");
  const t = await transcriptSegs(orgId, p.source_asset_id);
  const rel: Caption[] = p.captions.map((x) => ({ ...x, start: Math.max(0, x.start - p.start_s), end: x.end - p.start_s }));
  const inspect = await video.inspect(clip.storage_key, { width: 1080, height: 1920, min_duration: 3, max_duration: 180 }, rel);
  const others = (await store.list("rendered_clips", orgId)).filter((r) => r.clip_project_id !== p.id && r.average_hash).map((r) => r.average_hash!);
  const q = evaluateQuality({
    inspect, captions: p.captions, clipStart: p.start_s, publishCaption: p.publish_caption, requiredHashtags: c.required_hashtags,
    requiredDisclosure: c.required_disclosure, requiredBranding: c.required_branding, hookText: p.hook_text, ctaText: p.cta_text,
    transcriptText: t?.segs.map((s) => s.text).join(" ") ?? "", otherHashes: others, minScore: settings.quality_min_score,
    expected: { width: 1080, height: 1920, min: 3, max: 180 },
  });
  await store.update("rendered_clips", orgId, clip.id, { average_hash: inspect.average_hash });
  const review = await store.insert("quality_reviews", { org_id: orgId, clip_project_id: p.id, rendered_clip_id: clip.id, score: q.score, passed: q.passed, checks: { ...q.checks, inspect } as unknown as Json, issues: q.issues });
  if (!q.passed) {
    await store.update("clip_projects", orgId, p.id, { stage: "editing", quality_score: q.score, revision_notes: q.issues.join("\n"), assigned_agent_key: "video_editor" });
    await notify(orgId, { kind: "quality", title: `Clip returned to editing: ${p.title}`, body: q.issues[0] ?? "", link: `/studio/${p.id}` });
    return { status: "succeeded", output: { review_id: review.id, score: q.score, passed: false, issues: q.issues }, message: `Qin returned "${p.title}" to editing (score ${q.score}): ${q.issues[0] ?? ""}` };
  }
  const payload = approvalPayload(p, clip.sha256);
  for (const old of await store.list("approval_requests", orgId, { kind: "clip_publication", subject_id: p.id, status: "pending" })) await store.update("approval_requests", orgId, old.id, { status: "expired" });
  const ap = await store.insert("approval_requests", {
    org_id: orgId, kind: "clip_publication", subject_table: "clip_projects", subject_id: p.id, title: `Publish "${p.title}"`,
    summary: `Quality ${q.score}/100 · ${clip.duration_s.toFixed(1)}s · ${c.name}`, payload, payload_hash: payloadHash(payload), requested_by_agent: "quality_inspector",
  });
  await store.update("clip_projects", orgId, p.id, { stage: "awaiting_approval", quality_score: q.score, assigned_agent_key: null });
  await notify(orgId, { kind: "approval", title: `Clip ready for approval: ${p.title}`, body: `Quality ${q.score}/100`, link: "/approvals" });
  return { status: "succeeded", output: { review_id: review.id, score: q.score, passed: true, approval_request_id: ap.id }, message: `Qin passed "${p.title}" (${q.score}/100) — waiting for human approval`, xp: 15 };
};

const distributionTask: Handler = async ({ orgId, task }) => {
  const { clip_project_id } = input<{ clip_project_id: string }>(task);
  const store = db();
  const p = await req(store.get("clip_projects", orgId, clip_project_id), "clip project");
  const c = await req(store.get("campaigns", orgId, p.campaign_id), "campaign");
  const [ap] = await store.list("approval_requests", orgId, { kind: "clip_publication", subject_id: p.id, status: "approved" }, { orderBy: "decided_at", desc: true, limit: 1 });
  if (!ap || !p.current_render_id) throw new NonRetryable("No signed approval for this clip");
  const platforms: Platform[] = c.platforms.length ? c.platforms : ["tiktok", "instagram", "youtube"];
  const tags = [...new Set(c.required_hashtags.map((h) => (h.startsWith("#") ? h : `#${h}`)))];
  const created = [];
  for (const platform of platforms) {
    const existing = await store.list("publishing_jobs", orgId, { clip_project_id: p.id, platform, rendered_clip_id: p.current_render_id });
    if (existing[0]) { created.push(existing[0]); continue; }
    const caption = platform === "youtube" ? `${p.title}\n\n${p.publish_caption}` : p.publish_caption;
    created.push(await store.insert("publishing_jobs", {
      org_id: orgId, clip_project_id: p.id, rendered_clip_id: p.current_render_id, approval_request_id: ap.id, platform, mode: "manual", status: "prepared",
      caption, hashtags: tags, instructions: manualInstructions(platform, c),
    }));
  }
  await store.update("clip_projects", orgId, p.id, { stage: "ready_to_publish", assigned_agent_key: "distribution_manager" });
  return { status: "succeeded", output: { publishing_jobs: created.map((j) => j.id), mode: "manual" }, message: `Dax prepared ${created.length} manual publishing packages for "${p.title}"` };
};

export function manualInstructions(platform: string, c: Campaign) {
  const common = `1. Download the approved MP4.\n2. Post it from YOUR authorized ${platform} account (no new or borrowed accounts).\n3. Paste the caption exactly — it contains the required hashtags/disclosure.\n4. Use the platform's paid-partnership / branded-content toggle if the campaign is sponsored.\n5. Copy the public post URL and register it here.\n6. Submit that URL in the campaign: ${c.submission_instructions || c.official_url || "see campaign terms"}.`;
  const p: Record<string, string> = {
    tiktok: "TikTok: Upload → select video → paste caption → 'Disclose post content' if sponsored → Post.",
    instagram: "Instagram: + → Reel → select video → paste caption → Advanced settings → Add paid partnership label if sponsored → Share.",
    youtube: "YouTube Shorts: Create → Upload video (vertical, ≤ 60s) → title = first line → paste description → Altered/synthetic content: answer truthfully → Publish.",
  };
  return `${p[platform] ?? ""}\n${common}`;
}

// ------------------------------------------------------------------ accounting / growth / CEO
export async function checkProgression(orgId: string) {
  const store = db();
  const [payouts, clips, posts, subs] = await Promise.all([store.list("payouts", orgId), store.count("rendered_clips", orgId), store.count("published_posts", orgId), store.list("campaign_submissions", orgId)]);
  const received = +payouts.reduce((a, p) => a + p.amount_usd, 0).toFixed(2);
  const counters = { received_usd: received, clips_rendered: clips, clips_published: posts, submissions_approved: subs.filter((s) => ["approved", "paid"].includes(s.status)).length, payouts: payouts.filter((p) => p.kind === "payout").length };
  const unlocked: string[] = [];
  const have = new Set((await store.list("agent_achievements", orgId)).map((a) => a.achievement_key));
  for (const ach of ACHIEVEMENTS) {
    if (have.has(ach.key) || !ach.test(counters)) continue;
    try {
      await store.insert("agent_achievements", { org_id: orgId, achievement_key: ach.key, title: ach.title, description: ach.description, metadata: counters as unknown as Json });
      unlocked.push(ach.title);
      await emit(orgId, { agent_key: "ceo_orchestrator", event_type: "achievement.unlocked", level: "success", message: `Achievement unlocked: ${ach.title}` });
    } catch { /* unique: already unlocked concurrently */ }
  }
  const lvl = officeLevel(received);
  const levels = new Set((await store.list("office_upgrades", orgId)).map((u) => u.level));
  for (const l of OFFICE_LEVELS) {
    if (l.threshold > received || levels.has(l.level)) continue;
    try {
      await store.insert("office_upgrades", { org_id: orgId, level: l.level, name: l.name, threshold_usd: l.threshold, lifetime_received_usd: received });
      await emit(orgId, { agent_key: "ceo_orchestrator", event_type: "office.upgraded", level: "success", message: `Office upgraded to Level ${l.level}: ${l.name} (cosmetic — no spending change)` });
      await notify(orgId, { kind: "milestone", title: `Office upgrade: ${l.name}`, body: `Lifetime received payouts reached $${l.threshold.toLocaleString()}`, link: "/office" });
    } catch { /* already unlocked */ }
  }
  return { counters, level: lvl.current.level, unlocked };
}

const reconcileTask: Handler = async ({ orgId }) => {
  const store = db();
  const [subs, payouts, campaigns] = await Promise.all([store.list("campaign_submissions", orgId), store.list("payouts", orgId), store.list("campaigns", orgId)]);
  const paid = new Set(payouts.map((p) => p.campaign_submission_id).filter(Boolean));
  const stale = subs.filter((s) => s.status === "approved" && !paid.has(s.id) && s.updated_at < new Date(Date.now() - 30 * 86400000).toISOString());
  const issues = stale.map((s) => `Approved submission ${s.url} unpaid for 30+ days`);
  for (const c of campaigns) if (c.status === "ACTIVE" && c.expires_at && c.expires_at < new Date().toISOString()) {
    await store.update("campaigns", orgId, c.id, { status: "EXPIRED" });
    issues.push(`${c.name} expired — production stopped`);
  }
  const prog = await checkProgression(orgId);
  return { status: "succeeded", output: { issues, progression: prog } as unknown as Json, message: `Ruby reconciled ${subs.length} submissions${issues.length ? ` (${issues.length} issues)` : ""}` };
};

export async function growthStats(orgId: string) {
  const store = db();
  const [posts, metrics, subs, projects, payouts, expenses, campaigns] = await Promise.all([
    store.list("published_posts", orgId), store.list("view_metrics", orgId), store.list("campaign_submissions", orgId), store.list("clip_projects", orgId),
    store.list("payouts", orgId), store.list("expenses", orgId), store.list("campaigns", orgId),
  ]);
  const latest = new Map<string, (typeof metrics)[number]>();
  for (const m of [...metrics].sort((a, b) => a.captured_at.localeCompare(b.captured_at))) latest.set(m.published_post_id, m);
  const rows = posts.map((p) => {
    const m = latest.get(p.id);
    const proj = projects.find((x) => x.id === p.clip_project_id);
    const sub = subs.find((s) => s.published_post_id === p.id);
    const received = payouts.filter((x) => sub && x.campaign_submission_id === sub.id).reduce((a, x) => a + x.amount_usd, 0);
    const cost = proj?.production_cost_usd ?? 0;
    const views = m?.views ?? 0;
    return {
      post_id: p.id, url: p.url, platform: p.platform, campaign: campaigns.find((c) => c.id === p.campaign_id)?.name ?? "", title: proj?.title ?? "",
      hook_style: proj?.hook_text ? "overlay_hook" : "spoken_hook", caption_style: proj?.caption_style?.preset ?? "?", variant: proj?.variant ?? null, experiment: proj?.experiment_tag ?? null,
      views, eligible_views: m?.eligible_views ?? 0, avg_watch_seconds: m?.avg_watch_seconds ?? null, completion_rate: m?.completion_rate ?? null,
      engagement_rate: views ? ((m!.likes + m!.comments + m!.shares) / views) : null, received_usd: received, cost_usd: cost, net_usd: received - cost, measured: !!m,
    };
  });
  const group = (key: "hook_style" | "caption_style" | "campaign" | "platform") => {
    const g = new Map<string, typeof rows>();
    for (const r of rows.filter((r) => r.measured)) g.set(r[key], [...(g.get(r[key]) ?? []), r]);
    return [...g.entries()].map(([k, rs]) => ({ key: k, n: rs.length, avg_views: Math.round(rs.reduce((a, r) => a + r.views, 0) / rs.length), avg_engagement: rs.reduce((a, r) => a + (r.engagement_rate ?? 0), 0) / rs.length, received_usd: rs.reduce((a, r) => a + r.received_usd, 0) }));
  };
  const experiments = new Map<string, Map<string, typeof rows>>();
  for (const r of rows.filter((r) => r.measured && r.experiment)) {
    const e = experiments.get(r.experiment!) ?? new Map();
    e.set(r.variant ?? "?", [...(e.get(r.variant ?? "?") ?? []), r]);
    experiments.set(r.experiment!, e);
  }
  const decided = subs.filter((s) => ["approved", "rejected", "paid"].includes(s.status));
  const totalCost = expenses.reduce((a, e) => a + e.amount_usd, 0);
  const totalReceived = payouts.reduce((a, p) => a + p.amount_usd, 0);
  return {
    measured_posts: rows.filter((r) => r.measured).length, rows,
    by_hook: group("hook_style"), by_caption: group("caption_style"), by_campaign: group("campaign"), by_platform: group("platform"),
    experiments: [...experiments.entries()].map(([name, vs]) => ({ name, variants: [...vs.entries()].map(([v, rs]) => ({ variant: v, n: rs.length, avg_views: Math.round(rs.reduce((a, r) => a + r.views, 0) / rs.length), avg_completion: rs.reduce((a, r) => a + (r.completion_rate ?? 0), 0) / rs.length })) })),
    approval_rate: decided.length ? decided.filter((s) => s.status !== "rejected").length / decided.length : null,
    reward_per_published_clip: posts.length ? totalReceived / posts.length : null, production_cost_total: totalCost, net_profit: totalReceived - totalCost,
  };
}

const growthTask: Handler = async ({ orgId }) => {
  const s = await growthStats(orgId);
  const recs: string[] = [];
  if (s.measured_posts < 3) recs.push("Insufficient data: record real view metrics for at least 3 published clips before drawing conclusions.");
  else {
    const best = [...s.by_caption].sort((a, b) => b.avg_views - a.avg_views)[0];
    if (best && best.n >= 2) recs.push(`Caption template "${best.key}" leads on average views (${best.avg_views.toLocaleString()}, n=${best.n}).`);
    const bestC = [...s.by_campaign].sort((a, b) => b.received_usd - a.received_usd)[0];
    if (bestC) recs.push(`Highest received revenue: ${bestC.key} ($${bestC.received_usd.toFixed(2)}).`);
    for (const e of s.experiments) if (e.variants.length > 1) recs.push(`Experiment "${e.name}": ${e.variants.map((v) => `${v.variant}=${v.avg_views.toLocaleString()} views (n=${v.n})`).join(" vs ")}.`);
  }
  await remember(orgId, "growth_scientist", "recommendations", recs.join(" "), {}, 2);
  return { status: "succeeded", output: { recommendations: recs, measured_posts: s.measured_posts }, message: `Nova analyzed ${s.measured_posts} measured posts` };
};

export async function buildDailyReport(orgId: string, date = new Date()) {
  const store = db();
  const from = new Date(date.toISOString().slice(0, 10) + "T00:00:00.000Z");
  const to = new Date(from.getTime() + 86400000);
  const iso = (d: Date) => d.toISOString();
  const between = (s: string) => s >= iso(from) && s < iso(to);
  const [campaigns, renders, posts, subs, payouts, expenses, rewards, tasks, approvals, agents] = await Promise.all([
    store.list("campaigns", orgId), store.list("rendered_clips", orgId), store.list("published_posts", orgId), store.list("campaign_submissions", orgId),
    store.list("payouts", orgId), store.list("expenses", orgId), store.list("reward_transactions", orgId), store.list("agent_tasks", orgId),
    store.list("approval_requests", orgId, { status: "pending" }), store.list("agents", orgId),
  ]);
  const sum = summarize({ payouts, rewards, submissions: subs, expenses }, from, to);
  const metrics = await store.list("view_metrics", orgId);
  const growth = await growthStats(orgId);
  const bestClip = [...growth.rows].sort((a, b) => b.views - a.views)[0];
  const byCampaign = new Map<string, number>();
  for (const p of payouts) if (p.campaign_id) byCampaign.set(p.campaign_id, (byCampaign.get(p.campaign_id) ?? 0) + p.amount_usd);
  const bestCampaignId = [...byCampaign.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  const problems = [
    ...tasks.filter((t) => t.status === "dead_letter").map((t) => `Dead-letter: ${t.task_type} — ${t.error}`),
    ...tasks.filter((t) => t.status === "blocked").map((t) => `Blocked: ${t.task_type} — ${t.error}`),
    ...approvals.map((a) => `Approval pending: ${a.title}`),
  ].slice(0, 20);
  const next: string[] = [];
  if (!campaigns.some((c) => c.status === "ACTIVE")) next.push("Import and activate a campaign with explicit clipping permission.");
  if (approvals.length) next.push(`Review ${approvals.length} pending approval(s).`);
  if (posts.length && !metrics.length) next.push("Record real view metrics for published clips.");
  if (problems.some((p) => p.startsWith("Blocked: source.transcribe"))) next.push("Upload transcripts for sources waiting on transcription.");
  return {
    date: from.toISOString().slice(0, 10),
    campaigns_discovered: campaigns.filter((c) => between(c.created_at)).length,
    campaigns_activated: (await store.list("audit_logs", orgId, { action: "campaign.activate" })).filter((a) => between(a.created_at)).length,
    clips_produced: renders.filter((r) => between(r.created_at)).length,
    clips_published: posts.filter((p) => between(p.created_at)).length,
    eligible_views: metrics.filter((m) => between(m.captured_at)).reduce((a, m) => a + m.eligible_views, 0),
    submissions_approved: subs.filter((s) => ["approved", "paid"].includes(s.status) && between(s.updated_at)).length,
    rewards_received_usd: sum.received_usd, operating_costs_usd: sum.expenses_usd, realized_net_profit_usd: sum.realized_net_usd,
    highest_performing_campaign: bestCampaignId ? campaigns.find((c) => c.id === bestCampaignId)?.name ?? null : null,
    highest_performing_clip: bestClip && bestClip.views > 0 ? `${bestClip.title} (${bestClip.views.toLocaleString()} views)` : null,
    agent_performance: agents.map((a) => ({ agent: `${a.name} — ${a.role}`, completed: a.tasks_completed, failed: a.tasks_failed, level: a.level, cost_usd: a.operating_cost_usd })),
    problems_requiring_attention: problems, recommended_next_actions: next,
    notes: "Revenue = recorded received payouts only. Estimates are excluded.",
  };
}

const dailyReportTask: Handler = async ({ orgId, task }) => {
  const report = await buildDailyReport(orgId, input<{ date?: string }>(task).date ? new Date(input<{ date: string }>(task).date) : new Date());
  await notify(orgId, { kind: "report", title: `Daily report ${report.date}`, body: `Received ${report.rewards_received_usd.toFixed(2)} USD · ${report.problems_requiring_attention.length} items need attention`, link: "/" });
  await remember(orgId, "ceo_orchestrator", "daily_report", JSON.stringify({ date: report.date, received: report.rewards_received_usd, net: report.realized_net_profit_usd }), {}, 2);
  // Stop unprofitable/noncompliant work: pause ACTIVE campaigns whose compliance is no longer pass.
  for (const c of await db().list("campaigns", orgId, { status: "ACTIVE" })) {
    const q = c.qualification as { expected_net_per_clip_usd?: number } | null;
    if ((c.compliance as { result?: string } | null)?.result === "fail" || (q && (q.expected_net_per_clip_usd ?? 0) < 0)) {
      await db().update("campaigns", orgId, c.id, { status: "PAUSED" });
      await emit(orgId, { agent_key: "ceo_orchestrator", campaign_id: c.id, event_type: "campaign.paused", level: "warn", message: `Ada paused ${c.name}: ${q && (q.expected_net_per_clip_usd ?? 0) < 0 ? "negative expected net" : "noncompliant"}` });
    }
  }
  return { status: "succeeded", output: report as unknown as Json, message: `Ada filed the daily report for ${report.date}` };
};

/** Rex's daily freshness sweep: expire past-deadline campaigns, flag exhausted budgets and stale terms.
 *  Terms are re-checked by a human at the official page (no supported Whop/Content Rewards API). */
const verifyFreshnessTask: Handler = async ({ orgId }) => {
  const store = db();
  const now = new Date();
  const out = { expired: 0, exhausted: 0, stale: 0 };
  for (const c of await store.list("campaigns", orgId, { status: ["DISCOVERED", "UNDER_REVIEW", "APPROVED", "ACTIVE", "PAUSED"] })) {
    if (c.expires_at && new Date(c.expires_at) < now) {
      await store.update("campaigns", orgId, c.id, { status: "EXPIRED" });
      await emit(orgId, { agent_key: "campaign_hunter", campaign_id: c.id, event_type: "campaign.expired", level: "warn", message: `Rex marked "${c.name}" EXPIRED (deadline passed)` });
      out.expired++;
    } else if (c.remaining_budget_usd !== null && c.remaining_budget_usd <= 0) {
      await store.update("campaigns", orgId, c.id, { status: "BUDGET_EXHAUSTED" });
      await emit(orgId, { agent_key: "campaign_hunter", campaign_id: c.id, event_type: "campaign.budget_exhausted", level: "warn", message: `Rex marked "${c.name}" BUDGET_EXHAUSTED` });
      out.exhausted++;
    } else if (c.status === "ACTIVE" && (!c.last_verified_at || now.getTime() - new Date(c.last_verified_at).getTime() > 7 * 86400000)) {
      await notify(orgId, { kind: "campaign_stale", title: `Re-verify terms: ${c.name}`, body: "Terms were not re-checked at the official page in the last 7 days.", link: `/radar/${c.id}` });
      out.stale++;
    }
  }
  return { status: "succeeded", output: out, message: `Rex checked campaign freshness (${out.expired} expired, ${out.exhausted} exhausted, ${out.stale} stale)` };
};

const reviewWorkforceTask: Handler = async ({ orgId }) => {
  const spent = await spentToday(orgId);
  const limits = await getLimits(orgId);
  return { status: "succeeded", output: { spent_today_usd: spent, daily_limit_usd: limits.daily_spend_limit_usd }, message: `Ada reviewed workforce spend ($${spent.toFixed(4)} today)` };
};

const styleTask: Handler = async ({ orgId, task }) => {
  const p = await req(db().get("clip_projects", orgId, input<{ clip_project_id: string }>(task).clip_project_id), "clip project");
  const c = await req(db().get("campaigns", orgId, p.campaign_id), "campaign");
  if (p.caption_style?.preset) return { status: "succeeded", output: { style: p.caption_style } as unknown as Json, message: `Hue kept the chosen "${p.caption_style.preset}" template for "${p.title}"` };
  const style = styleForCampaign(c);
  if (c.required_branding && !p.cta_text) await db().update("clip_projects", orgId, p.id, { cta_text: c.required_branding.slice(0, 60) });
  await db().update("clip_projects", orgId, p.id, { caption_style: style });
  // Generated media (e.g. Higgsfield) is never used here: it needs campaign permission AND a budget authorization.
  return { status: "succeeded", output: { style, generated_media: false } as unknown as Json, message: `Hue styled "${p.title}" with the ${style.preset} template` };
};

export const HANDLERS: Record<string, Handler> = {
  "clip.style": styleTask,
  "campaign.parse_terms": parseTermsTask,
  "campaign.qualify": qualifyTask,
  "campaign.compliance": complianceTask,
  "source.probe": probeTask,
  "source.transcribe": transcribeTask,
  "clip.analyze": analyzeTask,
  "clip.render": renderTask,
  "clip.inspect": inspectTask,
  "distribution.prepare": distributionTask,
  "rewards.reconcile": reconcileTask,
  "growth.analyze": growthTask,
  "ceo.daily_report": dailyReportTask,
  "ceo.review_workforce": reviewWorkforceTask,
  "campaign.verify_freshness": verifyFreshnessTask,
};

