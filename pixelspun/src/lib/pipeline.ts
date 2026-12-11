import "server-only";
// Human-facing workflow actions. Every gate that protects money, rights or platforms lives here
// (server side), never in the UI.
import { z } from "zod";
import { audit, emit, notify } from "./audit";
import { getLimits } from "./budget";
import { db, StoreError } from "./db/store";
import { CATEGORIES, PLATFORMS, type ApprovalRequest, type Campaign, type Json, type Platform } from "./db/types";
import { evaluateCompliance } from "./engine/compliance";
import { signDecision, verifyApproval, payloadHash } from "./engine/approvals";
import { rewardForViews } from "./engine/finance";
import { captionsFor, composeCaption } from "./engine/viral";
import { HttpError } from "./http";
import { approvalPayload, checkProgression, styleForCampaign } from "./orchestrator/handlers";
import { enqueue, retryTask } from "./orchestrator/queue";
import { getSettings } from "./org";
import { orgKey, orgUsageBytes, writeStream, writeText } from "./storage";

type Actor = { type: "user" | "agent" | "system"; id: string };
const nowIso = () => new Date().toISOString();
const optNum = z.preprocess((v) => (v === "" || v === null || v === undefined ? null : Number(v)), z.number().nonnegative().nullable());

// ------------------------------------------------------------------ campaigns
export const CampaignInput = z.object({
  name: z.string().trim().min(2).max(200),
  official_url: z.string().trim().url().max(2000).nullable().optional().or(z.literal("").transform(() => null)),
  advertiser: z.string().trim().max(200).default(""),
  category: z.enum(CATEGORIES).default("other"),
  platforms: z.array(z.enum(PLATFORMS)).default([]),
  rate_per_1k_usd: z.coerce.number().min(0).max(1000).default(0),
  total_budget_usd: optNum.optional(),
  remaining_budget_usd: optNum.optional(),
  min_payout_usd: optNum.optional(),
  max_reward_per_submission_usd: optNum.optional(),
  eligibility_restrictions: z.string().max(5000).default(""),
  content_requirements: z.string().max(10000).default(""),
  required_hashtags: z.array(z.string().trim().regex(/^#?[\w]{1,60}$/)).default([]),
  required_disclosure: z.string().max(300).default(""),
  required_branding: z.string().max(300).default(""),
  allows_ai_generated: z.boolean().nullable().default(null),
  source_permission: z.enum(["explicit", "implicit", "none", "unknown"]).default("unknown"),
  source_permission_evidence: z.string().max(5000).default(""),
  submission_instructions: z.string().max(5000).default(""),
  expires_at: z.string().datetime({ offset: true }).nullable().optional().or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/).transform((d) => new Date(d + "T23:59:59Z").toISOString())).or(z.literal("").transform(() => null)),
  import_method: z.enum(["manual", "url", "screenshot", "terms"]).optional(),
  terms_text: z.string().max(50000).default(""),
});

export async function importCampaign(orgId: string, actor: Actor, raw: unknown): Promise<Campaign> {
  const parsed = CampaignInput.parse(raw);
  const i = { ...parsed, import_method: parsed.import_method ?? (parsed.terms_text ? "terms" : parsed.official_url ? "url" : "manual") };
  const store = db();
  const c = await store.insert("campaigns", {
    ...i, org_id: orgId, official_url: i.official_url ?? null, expires_at: i.expires_at ?? null,
    total_budget_usd: i.total_budget_usd ?? null, remaining_budget_usd: i.remaining_budget_usd ?? null, min_payout_usd: i.min_payout_usd ?? null,
    max_reward_per_submission_usd: i.max_reward_per_submission_usd ?? null,
    required_hashtags: [...new Set(i.required_hashtags.map((h) => (h.startsWith("#") ? h : `#${h}`).toLowerCase()))],
    status: "DISCOVERED", created_by: actor.type === "user" ? actor.id : null,
  });
  for (const h of c.required_hashtags) await store.insert("campaign_rules", { org_id: orgId, campaign_id: c.id, rule_type: "hashtag", value: h, evidence: "recorded at import" });
  if (c.required_disclosure) await store.insert("campaign_rules", { org_id: orgId, campaign_id: c.id, rule_type: "disclosure", value: c.required_disclosure, evidence: "recorded at import" });
  if (c.source_permission_evidence) await store.insert("campaign_rules", { org_id: orgId, campaign_id: c.id, rule_type: "source_permission", value: c.source_permission, evidence: c.source_permission_evidence });
  await audit(orgId, actor, "campaign.import", { table: "campaigns", id: c.id }, { method: c.import_method });
  await emit(orgId, { agent_key: "campaign_hunter", campaign_id: c.id, event_type: "campaign.discovered", message: `Rex recorded campaign "${c.name}" (${c.import_method} import)` });
  await queueCampaignChecks(orgId, c);
  return c;
}

export async function queueCampaignChecks(orgId: string, c: Campaign) {
  const v = Date.now();
  const parse = c.terms_text ? await enqueue(orgId, { task_type: "campaign.parse_terms", campaign_id: c.id, input: { campaign_id: c.id }, idempotency_key: `terms:${c.id}:${v}`, priority: 80 }) : null;
  const deps = parse ? [parse.id] : [];
  await enqueue(orgId, { task_type: "campaign.qualify", campaign_id: c.id, input: { campaign_id: c.id }, depends_on: deps, idempotency_key: `qualify:${c.id}:${v}`, priority: 70 });
  await enqueue(orgId, { task_type: "campaign.compliance", campaign_id: c.id, input: { campaign_id: c.id }, depends_on: deps, idempotency_key: `compliance:${c.id}:${v}`, priority: 70 });
}

export async function updateCampaign(orgId: string, actor: Actor, id: string, raw: unknown) {
  const i = CampaignInput.partial().parse(raw);
  const c = await db().get("campaigns", orgId, id);
  if (!c) throw new HttpError(404, "not_found");
  const patch: Partial<Campaign> = { ...(i as Partial<Campaign>) };
  if (i.required_hashtags) patch.required_hashtags = [...new Set(i.required_hashtags.map((h) => (h.startsWith("#") ? h : `#${h}`).toLowerCase()))];
  // terms changed → back to review until re-qualified
  if (["APPROVED", "ACTIVE"].includes(c.status)) patch.status = c.status === "ACTIVE" ? "PAUSED" : "UNDER_REVIEW";
  const next = await db().update("campaigns", orgId, id, patch);
  await audit(orgId, actor, "campaign.update", { table: "campaigns", id }, { fields: Object.keys(i) });
  await queueCampaignChecks(orgId, next);
  return next;
}

export async function verifyCampaignTerms(orgId: string, actor: Actor, id: string) {
  const c = await db().update("campaigns", orgId, id, { last_verified_at: nowIso() });
  await audit(orgId, actor, "campaign.verify_terms", { table: "campaigns", id });
  return c;
}

/** ACTIVATE CAMPAIGN: only after qualification and compliance pass (or a signed human compliance approval). */
export async function activateCampaign(orgId: string, actor: Actor, id: string) {
  const store = db();
  const c = await store.get("campaigns", orgId, id);
  if (!c) throw new HttpError(404, "not_found");
  const reasons: string[] = [];
  if (!c.qualification) reasons.push("Financial qualification has not run yet.");
  const fresh = evaluateCompliance(c, await store.list("campaign_rules", orgId, { campaign_id: c.id }));
  const [humanOk] = await store.list("approval_requests", orgId, { kind: "compliance_review", subject_id: c.id, status: "approved" }, { orderBy: "decided_at", desc: true, limit: 1 });
  const humanValid = humanOk && verifyApproval(humanOk);
  if (fresh.result === "fail") reasons.push(...fresh.findings.filter((f) => f.status === "fail").map((f) => f.detail));
  else if (fresh.result === "review" && !humanValid) reasons.push(...fresh.open_questions.map((q) => `Unresolved: ${q}`));
  if (["REJECTED", "EXPIRED", "BUDGET_EXHAUSTED"].includes(c.status)) reasons.push(`Campaign status is ${c.status}.`);
  if (reasons.length) {
    await audit(orgId, actor, "campaign.activate_refused", { table: "campaigns", id }, { reasons });
    throw new HttpError(409, "activation_blocked", "Campaign cannot be activated", reasons);
  }
  const out = await store.update("campaigns", orgId, id, { status: "ACTIVE", compliance: fresh as unknown as Json });
  await audit(orgId, actor, "campaign.activate", { table: "campaigns", id });
  await emit(orgId, { agent_key: "ceo_orchestrator", campaign_id: id, event_type: "campaign.activated", level: "success", message: `Campaign "${c.name}" activated — production workflow open` });
  return out;
}

export async function setCampaignStatus(orgId: string, actor: Actor, id: string, status: "PAUSED" | "REJECTED" | "ACTIVE") {
  if (status === "ACTIVE") return activateCampaign(orgId, actor, id);
  const out = await db().update("campaigns", orgId, id, { status });
  await audit(orgId, actor, `campaign.${status.toLowerCase()}`, { table: "campaigns", id });
  return out;
}

// ------------------------------------------------------------------ sources
export const SourceMeta = z.object({
  campaign_id: z.string().uuid(),
  title: z.string().trim().min(1).max(300),
  source_url: z.string().url().max(2000).nullable().optional(),
  rights_basis: z.enum(["campaign_provided", "own_content", "licensed", "public_domain"]),
  authorization_evidence: z.string().trim().min(10, "Describe the authorization (quote/URL/license)").max(5000),
  filename: z.string().trim().min(1).max(255),
  attest: z.literal(true, { message: "You must attest that you are authorized to use this source" }),
});

const VIDEO_EXT = /\.(mp4|mov|m4v|mkv|webm)$/i;
export async function uploadSource(orgId: string, actor: Actor, metaRaw: unknown, body: ReadableStream<Uint8Array> | null, contentLength?: number) {
  const meta = SourceMeta.parse(metaRaw);
  if (!body) throw new HttpError(400, "empty_body", "No file data");
  if (!VIDEO_EXT.test(meta.filename)) throw new HttpError(415, "unsupported_type", "Upload an MP4, MOV, M4V, MKV or WEBM video");
  const store = db();
  const c = await store.get("campaigns", orgId, meta.campaign_id);
  if (!c) throw new HttpError(404, "not_found", "Campaign not found");
  if (c.status !== "ACTIVE") throw new HttpError(409, "campaign_not_active", `Campaign is ${c.status}; activate it (qualification + compliance) before importing sources`);
  if (c.expires_at && c.expires_at < nowIso()) throw new HttpError(409, "campaign_expired", "Campaign has expired");
  const limits = await getLimits(orgId);
  const used = await orgUsageBytes(orgId);
  const room = limits.max_storage_bytes - used;
  if (room <= 0 || (contentLength && contentLength > room)) throw new HttpError(413, "storage_limit", "Storage limit reached");
  const src = await store.insert("campaign_sources", {
    org_id: orgId, campaign_id: c.id, title: meta.title, source_url: meta.source_url ?? null, rights_basis: meta.rights_basis,
    authorization_evidence: meta.authorization_evidence, attested_by: actor.type === "user" ? actor.id : null, status: "authorized",
  });
  const ext = meta.filename.match(VIDEO_EXT)![1].toLowerCase();
  const asset = await store.insert("source_assets", { org_id: orgId, campaign_id: c.id, campaign_source_id: src.id, storage_key: "pending", original_filename: meta.filename.slice(0, 255), mime_type: `video/${ext === "mov" ? "quicktime" : ext}` });
  const key = orgKey(orgId, "sources", `${asset.id}.${ext}`);
  let w;
  try {
    w = await writeStream(key, body, Math.min(room, Number(process.env.MAX_UPLOAD_BYTES ?? 5 * 1024 ** 3)));
  } catch (e) {
    await store.update("source_assets", orgId, asset.id, { status: "failed", error: (e as Error).message });
    throw new HttpError(413, "upload_failed", (e as Error).message);
  }
  if (contentLength && w.bytes !== contentLength) {
    await store.update("source_assets", orgId, asset.id, { status: "failed", error: `incomplete upload: ${w.bytes} of ${contentLength} bytes` });
    throw new HttpError(400, "incomplete_upload", `Upload incomplete (${w.bytes} of ${contentLength} bytes received) — try again`);
  }
  const updated = await store.update("source_assets", orgId, asset.id, { storage_key: key, size_bytes: w.bytes, sha256: w.sha256 });
  await audit(orgId, actor, "source.upload", { table: "source_assets", id: asset.id }, { rights_basis: meta.rights_basis, bytes: w.bytes, sha256: w.sha256 });
  const probe = await enqueue(orgId, { task_type: "source.probe", campaign_id: c.id, input: { source_asset_id: asset.id }, idempotency_key: `probe:${asset.id}`, priority: 60 });
  const tr = await enqueue(orgId, { task_type: "source.transcribe", campaign_id: c.id, input: { source_asset_id: asset.id }, depends_on: [probe.id], idempotency_key: `transcribe:${asset.id}`, priority: 60 });
  await enqueue(orgId, { task_type: "clip.analyze", campaign_id: c.id, input: { source_asset_id: asset.id }, depends_on: [tr.id], idempotency_key: `analyze:${asset.id}`, priority: 55 });
  return updated;
}

export async function attachTranscript(orgId: string, actor: Actor, assetId: string, content: string, filename: string) {
  const store = db();
  const a = await store.get("source_assets", orgId, assetId);
  if (!a) throw new HttpError(404, "not_found");
  if (content.length > 5_000_000) throw new HttpError(413, "too_large", "Transcript too large");
  const key = orgKey(orgId, "transcripts", `${assetId}.txt`);
  await writeText(key, content);
  await store.update("source_assets", orgId, assetId, { analysis: { ...(a.analysis ?? {}), transcript_upload: { key, filename: filename.slice(0, 200) } } });
  await audit(orgId, actor, "source.transcript_upload", { table: "source_assets", id: assetId }, { filename });
  const [t] = await store.list("agent_tasks", orgId, { idempotency_key: `transcribe:${assetId}` });
  if (t && ["blocked", "dead_letter", "failed"].includes(t.status)) await retryTask(orgId, t.id, actor.type === "user" ? { type: "user", id: actor.id } : { type: "system", id: actor.id });
  return { ok: true, task_status: t?.status ?? null };
}

// ------------------------------------------------------------------ clip projects
export async function createClipProjectFromCandidate(orgId: string, candidateId: string, actor: Actor, opts: { autoRender?: boolean; experiment_tag?: string | null; variant?: string | null } = {}) {
  const store = db();
  const cand = await store.get("clip_candidates", orgId, candidateId);
  if (!cand) throw new HttpError(404, "not_found", "Candidate not found");
  const p = await createClipProject(orgId, actor, {
    source_asset_id: cand.source_asset_id, candidate_id: cand.id, title: cand.suggested_title || "Untitled clip", start_s: cand.start_s, end_s: cand.end_s,
    publish_caption: cand.suggested_caption, viral_score: cand.score, experiment_tag: opts.experiment_tag ?? null, variant: opts.variant ?? null,
  });
  await store.update("clip_candidates", orgId, cand.id, { status: "selected" });
  if (opts.autoRender) await requestRender(orgId, actor, p.id);
  return p;
}

export async function createClipProject(orgId: string, actor: Actor, i: { source_asset_id: string; candidate_id?: string | null; title: string; start_s: number; end_s: number; publish_caption?: string; viral_score?: number | null; experiment_tag?: string | null; variant?: string | null }) {
  const store = db();
  const a = await store.get("source_assets", orgId, i.source_asset_id);
  if (!a) throw new HttpError(404, "not_found", "Source not found");
  const c = await store.get("campaigns", orgId, a.campaign_id);
  if (!c || c.status !== "ACTIVE") throw new HttpError(409, "campaign_not_active", "Campaign is not active");
  if (!(i.end_s > i.start_s)) throw new HttpError(400, "invalid_range", "End must be after start");
  const [tr] = await store.list("transcriptions", orgId, { source_asset_id: a.id, status: "completed" }, { orderBy: "created_at", desc: true, limit: 1 });
  const segs = tr ? await store.list("transcript_segments", orgId, { transcription_id: tr.id }, { orderBy: "idx" }) : [];
  const captions = captionsFor(segs.map((s) => ({ start: s.start_s, end: s.end_s, text: s.text, words: s.words })), i.start_s, i.end_s);
  const caption = i.publish_caption ?? composeCaption("", c.required_disclosure, c.required_hashtags);
  const p = await store.insert("clip_projects", {
    org_id: orgId, campaign_id: c.id, source_asset_id: a.id, candidate_id: i.candidate_id ?? null, title: i.title.slice(0, 200), start_s: i.start_s, end_s: i.end_s,
    captions, caption_style: {} as never, crop: { mode: "blur", x_center: 0.5, zoom: 1 }, stage: "editing", viral_score: i.viral_score ?? null,
    experiment_tag: i.experiment_tag ?? null, variant: i.variant ?? null, publish_caption: caption, export_settings: { width: 1080, height: 1920, format: "mp4" },
  });
  await audit(orgId, actor, "clip_project.create", { table: "clip_projects", id: p.id });
  await enqueue(orgId, { task_type: "clip.style", campaign_id: c.id, input: { clip_project_id: p.id }, idempotency_key: `style:${p.id}`, priority: 55 });
  return p;
}

export const ClipEdit = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  start_s: z.number().min(0).optional(),
  end_s: z.number().positive().optional(),
  captions: z.array(z.object({ start: z.number().min(0), end: z.number().positive(), text: z.string().max(300), emphasis: z.array(z.string().max(60)).max(20).optional() })).max(500).optional(),
  caption_style: z.object({ preset: z.enum(["bold", "karaoke", "minimal", "podcast", "gaming"]), font: z.string().max(60).optional(), primary_color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(), highlight_color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(), font_size: z.number().min(24).max(140).optional(), position: z.enum(["lower", "middle"]).optional() }).optional(),
  crop: z.object({ mode: z.enum(["blur", "center", "face", "manual"]), x_center: z.number().min(0).max(1).optional(), zoom: z.number().min(1).max(3).optional() }).optional(),
  hook_text: z.string().max(120).optional(),
  cta_text: z.string().max(120).optional(),
  publish_caption: z.string().max(2200).optional(),
  experiment_tag: z.string().max(60).nullable().optional(),
  variant: z.string().max(20).nullable().optional(),
});

export async function editClipProject(orgId: string, actor: Actor, id: string, raw: unknown) {
  const e = ClipEdit.parse(raw);
  const store = db();
  const p = await store.get("clip_projects", orgId, id);
  if (!p) throw new HttpError(404, "not_found");
  if (["published", "submitted", "approved", "paid"].includes(p.stage)) throw new HttpError(409, "locked", "Published clips cannot be edited; create a new clip instead");
  const start = e.start_s ?? p.start_s;
  const end = e.end_s ?? p.end_s;
  if (!(end > start)) throw new HttpError(400, "invalid_range", "End must be after start");
  const patch: Record<string, unknown> = { ...e };
  if ((e.start_s !== undefined || e.end_s !== undefined) && !e.captions) {
    // re-derive captions for the new range from the transcript (never invent text)
    const [tr] = await store.list("transcriptions", orgId, { source_asset_id: p.source_asset_id, status: "completed" }, { orderBy: "created_at", desc: true, limit: 1 });
    const segs = tr ? await store.list("transcript_segments", orgId, { transcription_id: tr.id }, { orderBy: "idx" }) : [];
    patch.captions = captionsFor(segs.map((s) => ({ start: s.start_s, end: s.end_s, text: s.text, words: s.words })), start, end);
  }
  // Any edit invalidates pending approvals and returns the clip to editing.
  patch.stage = "editing";
  for (const ap of await store.list("approval_requests", orgId, { kind: "clip_publication", subject_id: id, status: "pending" })) await store.update("approval_requests", orgId, ap.id, { status: "expired" });
  const out = await store.update("clip_projects", orgId, id, patch as never);
  await audit(orgId, actor, "clip_project.edit", { table: "clip_projects", id }, { fields: Object.keys(e) });
  return out;
}

export async function requestRender(orgId: string, actor: Actor, projectId: string) {
  const store = db();
  const p = await store.get("clip_projects", orgId, projectId);
  if (!p) throw new HttpError(404, "not_found");
  const settings = await getSettings(orgId);
  if (settings.emergency_stop) throw new HttpError(423, "emergency_stop", "Emergency stop is active — no new processing");
  const [style] = await store.list("agent_tasks", orgId, { idempotency_key: `style:${p.id}` });
  const deps = style && style.status !== "succeeded" ? [style.id] : [];
  const t = await enqueue(orgId, { task_type: "clip.render", campaign_id: p.campaign_id, input: { clip_project_id: p.id }, depends_on: deps, idempotency_key: `render:${p.id}:${p.updated_at}`, priority: 50, max_retries: 2 });
  await store.update("clip_projects", orgId, p.id, { stage: "rendering", assigned_agent_key: "video_editor" });
  await audit(orgId, actor, "clip_project.render_requested", { table: "clip_projects", id: p.id }, { task_id: t.id });
  return t;
}

// ------------------------------------------------------------------ approvals
export async function decideApproval(orgId: string, userId: string, id: string, decision: "approved" | "rejected" | "revision_requested", note: string) {
  const store = db();
  const a = await store.get("approval_requests", orgId, id);
  if (!a) throw new HttpError(404, "not_found");
  if (a.status !== "pending") throw new HttpError(409, "already_decided", `Approval is ${a.status}`);
  if (a.kind === "clip_publication") {
    const p = await store.get("clip_projects", orgId, a.subject_id);
    const clip = p?.current_render_id ? await store.get("rendered_clips", orgId, p.current_render_id) : null;
    if (!p || !clip || payloadHash(approvalPayload(p, clip.sha256)) !== a.payload_hash) {
      await store.update("approval_requests", orgId, id, { status: "expired" });
      throw new HttpError(409, "stale_approval", "The clip changed since this approval was requested");
    }
  }
  const at = nowIso();
  const signature = signDecision(a, decision, userId, at);
  const out = await store.compareAndSet("approval_requests", orgId, id, { status: "pending" }, { status: decision, decided_by: userId, decided_at: at, decision_note: note.slice(0, 2000), signature });
  if (!out) throw new HttpError(409, "already_decided");
  await audit(orgId, { type: "user", id: userId }, `approval.${decision}`, { table: "approval_requests", id }, { kind: a.kind, subject_id: a.subject_id, signature });
  await afterDecision(orgId, userId, out);
  return out;
}

async function afterDecision(orgId: string, userId: string, a: ApprovalRequest) {
  const store = db();
  if (a.kind === "clip_publication") {
    if (a.status === "approved") {
      await store.update("clip_projects", orgId, a.subject_id, { stage: "awaiting_approval" });
      await enqueue(orgId, { task_type: "distribution.prepare", input: { clip_project_id: a.subject_id }, idempotency_key: `distribute:${a.id}`, priority: 65 });
    } else if (a.status === "rejected") await store.update("clip_projects", orgId, a.subject_id, { stage: "rejected", revision_notes: a.decision_note ?? "" });
    else await store.update("clip_projects", orgId, a.subject_id, { stage: "editing", revision_notes: a.decision_note ?? "Revision requested" });
  }
  if (a.kind === "compliance_review") {
    const c = await store.get("campaigns", orgId, a.subject_id);
    if (c) await store.update("campaigns", orgId, c.id, { status: a.status === "approved" ? "APPROVED" : a.status === "rejected" ? "REJECTED" : "UNDER_REVIEW" });
  }
  // resume any task that was waiting on this approval
  for (const t of await store.list("agent_tasks", orgId, { approval_request_id: a.id, status: "waiting_approval" }))
    await store.update("agent_tasks", orgId, t.id, { status: a.status === "approved" ? "succeeded" : "cancelled", finished_at: nowIso() });
  void userId;
}

// ------------------------------------------------------------------ distribution & rewards
export const PublishInput = z.object({ platform: z.enum(PLATFORMS), url: z.string().trim().url().max(2000), published_at: z.string().datetime({ offset: true }).optional(), social_account_id: z.string().uuid().nullable().optional(), external_id: z.string().max(200).nullable().optional() });

const PLATFORM_HOSTS: Record<Platform, RegExp> = { tiktok: /(^|\.)tiktok\.com$/, instagram: /(^|\.)instagram\.com$/, youtube: /(^|\.)(youtube\.com|youtu\.be)$/, other: /./ };

/** Register a manually published post. Requires a valid signed approval for the CURRENT render. */
export async function registerPublished(orgId: string, actor: Actor, projectId: string, raw: unknown) {
  const i = PublishInput.parse(raw);
  const store = db();
  const settings = await getSettings(orgId);
  if (settings.emergency_stop) throw new HttpError(423, "emergency_stop", "Emergency stop is active — publishing is disabled");
  const p = await store.get("clip_projects", orgId, projectId);
  if (!p) throw new HttpError(404, "not_found");
  const clip = p.current_render_id ? await store.get("rendered_clips", orgId, p.current_render_id) : null;
  const [ap] = await store.list("approval_requests", orgId, { kind: "clip_publication", subject_id: p.id, status: "approved" }, { orderBy: "decided_at", desc: true, limit: 1 });
  if (!clip || !ap || !verifyApproval(ap, approvalPayload(p, clip.sha256))) {
    await audit(orgId, actor, "publish.refused_unapproved", { table: "clip_projects", id: p.id });
    throw new HttpError(403, "not_approved", "This exact clip has no valid signed human approval — publication refused");
  }
  const c = await store.get("campaigns", orgId, p.campaign_id);
  if (c && c.platforms.length && !c.platforms.includes(i.platform)) throw new HttpError(409, "platform_not_permitted", `${i.platform} is not a permitted platform for this campaign`);
  const host = new URL(i.url).hostname.toLowerCase();
  if (!PLATFORM_HOSTS[i.platform].test(host)) throw new HttpError(400, "url_platform_mismatch", `URL host ${host} does not match ${i.platform}`);
  if (i.social_account_id) {
    const acct = await store.get("social_accounts", orgId, i.social_account_id);
    if (!acct) throw new HttpError(404, "account_not_found");
    const today = new Date().toISOString().slice(0, 10) + "T00:00:00.000Z";
    const n = await store.count("published_posts", orgId, { social_account_id: acct.id }, { gte: ["created_at", today] });
    if (n >= acct.daily_post_limit) throw new HttpError(429, "account_daily_limit", `@${acct.handle} reached its daily post limit (${acct.daily_post_limit})`);
  }
  const [job] = await store.list("publishing_jobs", orgId, { clip_project_id: p.id, platform: i.platform, rendered_clip_id: clip.id });
  let post;
  try {
    post = await store.insert("published_posts", {
      org_id: orgId, publishing_job_id: job?.id ?? null, clip_project_id: p.id, campaign_id: p.campaign_id, social_account_id: i.social_account_id ?? null,
      platform: i.platform, url: i.url, external_id: i.external_id ?? null, published_at: i.published_at ?? nowIso(),
    });
  } catch (e) {
    if (e instanceof StoreError && e.code === "unique_violation") throw new HttpError(409, "duplicate_url", "This URL is already registered");
    throw e;
  }
  if (job) await store.update("publishing_jobs", orgId, job.id, { status: "published" });
  await store.update("clip_projects", orgId, p.id, { stage: "published" });
  await audit(orgId, actor, "post.register", { table: "published_posts", id: post.id }, { url: i.url, approval_id: ap.id });
  await emit(orgId, { agent_key: "distribution_manager", campaign_id: p.campaign_id, event_type: "post.published", level: "success", message: `Dax registered published ${i.platform} post for "${p.title}"` });
  await checkProgression(orgId);
  return post;
}

export async function recordSubmission(orgId: string, actor: Actor, postId: string, raw: unknown) {
  const i = z.object({ external_reference: z.string().max(300).nullable().optional(), submitted_at: z.string().datetime({ offset: true }).optional() }).parse(raw);
  const store = db();
  const post = await store.get("published_posts", orgId, postId);
  if (!post) throw new HttpError(404, "not_found");
  const c = await store.get("campaigns", orgId, post.campaign_id);
  if (!c) throw new HttpError(404, "not_found");
  if (c.expires_at && c.expires_at < nowIso()) throw new HttpError(409, "campaign_expired", "Campaign expired — submission refused");
  let sub;
  try {
    sub = await store.insert("campaign_submissions", {
      org_id: orgId, campaign_id: c.id, published_post_id: post.id, clip_project_id: post.clip_project_id, platform: post.platform, url: post.url,
      submitted_at: i.submitted_at ?? nowIso(), status: "submitted", external_reference: i.external_reference ?? null,
    });
  } catch (e) {
    if (e instanceof StoreError && e.code === "unique_violation") throw new HttpError(409, "duplicate_submission", "This post was already submitted to this campaign");
    throw e;
  }
  const est = await latestEstimate(orgId, post.id, c);
  if (est.reward > 0) await store.update("campaign_submissions", orgId, sub.id, { estimated_reward_usd: est.reward, total_views: est.views, eligible_views: est.eligible });
  await store.insert("reward_transactions", { org_id: orgId, campaign_id: c.id, campaign_submission_id: sub.id, kind: "submitted", amount_usd: est.reward, note: "Submitted (estimate at submission time — not cash)", recorded_by: actor.type === "user" ? actor.id : null });
  await store.update("clip_projects", orgId, post.clip_project_id, { stage: "submitted" });
  await audit(orgId, actor, "submission.record", { table: "campaign_submissions", id: sub.id });
  await emit(orgId, { agent_key: "rewards_manager", campaign_id: c.id, event_type: "submission.recorded", message: `Ruby recorded submission for ${post.url}` });
  return store.get("campaign_submissions", orgId, sub.id);
}

async function latestEstimate(orgId: string, postId: string, c: Campaign) {
  const [m] = await db().list("view_metrics", orgId, { published_post_id: postId }, { orderBy: "captured_at", desc: true, limit: 1 });
  return { views: m?.views ?? 0, eligible: m?.eligible_views ?? 0, reward: m ? rewardForViews(c, m.eligible_views) : 0 };
}

export const MetricsInput = z.object({
  views: z.coerce.number().int().min(0), eligible_views: z.coerce.number().int().min(0), avg_watch_seconds: z.coerce.number().min(0).nullable().optional(),
  completion_rate: z.coerce.number().min(0).max(1).nullable().optional(), likes: z.coerce.number().int().min(0).default(0), comments: z.coerce.number().int().min(0).default(0), shares: z.coerce.number().int().min(0).default(0),
}).refine((m) => m.eligible_views <= m.views, { message: "Eligible views cannot exceed total views" });

export async function recordMetrics(orgId: string, actor: Actor, postId: string, raw: unknown) {
  const i = MetricsInput.parse(raw);
  const store = db();
  const post = await store.get("published_posts", orgId, postId);
  if (!post) throw new HttpError(404, "not_found");
  const [sub] = await store.list("campaign_submissions", orgId, { published_post_id: post.id });
  const m = await store.insert("view_metrics", { org_id: orgId, published_post_id: post.id, campaign_submission_id: sub?.id ?? null, source: "manual", ...i, avg_watch_seconds: i.avg_watch_seconds ?? null, completion_rate: i.completion_rate ?? null });
  if (sub) {
    const c = (await store.get("campaigns", orgId, post.campaign_id))!;
    const est = rewardForViews(c, i.eligible_views);
    const delta = +(est - sub.estimated_reward_usd).toFixed(2);
    await store.update("campaign_submissions", orgId, sub.id, { total_views: i.views, eligible_views: i.eligible_views, estimated_reward_usd: est });
    if (delta !== 0) await store.insert("reward_transactions", { org_id: orgId, campaign_id: c.id, campaign_submission_id: sub.id, kind: "estimated", amount_usd: delta, note: `Estimate updated from ${i.eligible_views} eligible views (prediction)`, recorded_by: actor.type === "user" ? actor.id : null });
  }
  await audit(orgId, actor, "metrics.record", { table: "view_metrics", id: m.id }, { views: i.views, eligible_views: i.eligible_views });
  return m;
}

export const SubmissionUpdate = z.object({ status: z.enum(["approved", "rejected"]), approved_reward_usd: z.coerce.number().min(0).nullable().optional(), rejection_reason: z.string().max(1000).nullable().optional(), external_reference: z.string().max(300).nullable().optional() });

export async function updateSubmission(orgId: string, actor: Actor, id: string, raw: unknown) {
  const i = SubmissionUpdate.parse(raw);
  const store = db();
  const s = await store.get("campaign_submissions", orgId, id);
  if (!s) throw new HttpError(404, "not_found");
  if (!["submitted", "approved"].includes(s.status)) throw new HttpError(409, "invalid_transition", `Submission is ${s.status}`);
  if (i.status === "approved" && (i.approved_reward_usd === null || i.approved_reward_usd === undefined)) throw new HttpError(400, "approved_amount_required", "Enter the approved reward amount shown by the campaign");
  if (i.status === "rejected" && !i.rejection_reason) throw new HttpError(400, "reason_required", "Enter the rejection reason");
  const out = await store.update("campaign_submissions", orgId, id, { status: i.status, approved_reward_usd: i.status === "approved" ? i.approved_reward_usd! : null, rejection_reason: i.rejection_reason ?? null, external_reference: i.external_reference ?? s.external_reference });
  await store.insert("reward_transactions", { org_id: orgId, campaign_id: s.campaign_id, campaign_submission_id: s.id, kind: i.status, amount_usd: i.status === "approved" ? i.approved_reward_usd! : s.estimated_reward_usd, note: i.status === "approved" ? "Approved by campaign (not yet received)" : `Rejected: ${i.rejection_reason}`, recorded_by: actor.type === "user" ? actor.id : null });
  await store.update("clip_projects", orgId, s.clip_project_id, { stage: i.status === "approved" ? "approved" : "rejected" });
  await audit(orgId, actor, `submission.${i.status}`, { table: "campaign_submissions", id });
  await checkProgression(orgId);
  return out;
}

export const PayoutInput = z.object({
  amount_usd: z.coerce.number().positive().max(10_000_000), payout_reference: z.string().trim().min(3).max(200), received_at: z.string().datetime({ offset: true }).or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/).transform((d) => {
    // date-only: noon UTC, but never in the future (a payout received "today" before 12:00 UTC)
    const t = Math.min(new Date(d + "T12:00:00Z").getTime(), Date.now());
    return new Date(Math.max(t, new Date(d + "T00:00:00Z").getTime())).toISOString();
  })),
  payer: z.string().max(200).default(""), campaign_submission_id: z.string().uuid().nullable().optional(), campaign_id: z.string().uuid().nullable().optional(), note: z.string().max(1000).default(""),
});

/** Record cash actually received. The only thing that counts as revenue or unlocks milestones. */
export async function recordPayout(orgId: string, actor: Actor, raw: unknown) {
  const i = PayoutInput.parse(raw);
  const store = db();
  if (new Date(i.received_at) > new Date(Date.now() + 60_000)) throw new HttpError(400, "future_date", "A payout cannot be received in the future");
  let campaignId = i.campaign_id ?? null;
  if (i.campaign_submission_id) {
    const s = await store.get("campaign_submissions", orgId, i.campaign_submission_id);
    if (!s) throw new HttpError(404, "submission_not_found");
    if (!["approved", "paid"].includes(s.status)) throw new HttpError(409, "submission_not_approved", "Only approved submissions can be marked paid");
    campaignId = s.campaign_id;
  }
  if (campaignId && !(await store.get("campaigns", orgId, campaignId))) throw new HttpError(404, "campaign_not_found");
  let p;
  try {
    p = await store.insert("payouts", { org_id: orgId, campaign_id: campaignId, campaign_submission_id: i.campaign_submission_id ?? null, kind: "payout", amount_usd: i.amount_usd, payer: i.payer, payout_reference: i.payout_reference, received_at: i.received_at, note: i.note, recorded_by: actor.type === "user" ? actor.id : null });
  } catch (e) {
    if (e instanceof StoreError && e.code === "unique_violation") throw new HttpError(409, "duplicate_payout", "A payout with this reference is already recorded");
    throw e;
  }
  if (i.campaign_submission_id) {
    const s = (await store.get("campaign_submissions", orgId, i.campaign_submission_id))!;
    await store.update("campaign_submissions", orgId, s.id, { status: "paid" });
    await store.update("clip_projects", orgId, s.clip_project_id, { stage: "paid" });
  }
  await audit(orgId, actor, "payout.record", { table: "payouts", id: p.id }, { amount_usd: i.amount_usd, reference: i.payout_reference });
  await emit(orgId, { agent_key: "rewards_manager", campaign_id: campaignId, event_type: "payout.received", level: "success", message: `Ruby reconciled a received payout of $${i.amount_usd.toFixed(2)} (${i.payout_reference})` });
  await notify(orgId, { kind: "payout", title: `Payout received: $${i.amount_usd.toFixed(2)}`, body: i.payout_reference, link: "/revenue" });
  await checkProgression(orgId);
  return p;
}

export async function reversePayout(orgId: string, actor: Actor, payoutId: string, reason: string) {
  const store = db();
  const p = await store.get("payouts", orgId, payoutId);
  if (!p || p.kind !== "payout") throw new HttpError(404, "not_found");
  const r = await store.insert("payouts", { org_id: orgId, campaign_id: p.campaign_id, campaign_submission_id: p.campaign_submission_id, kind: "reversal", amount_usd: -p.amount_usd, payer: p.payer, payout_reference: p.payout_reference, received_at: nowIso(), note: `Reversal: ${reason}`.slice(0, 1000), recorded_by: actor.type === "user" ? actor.id : null })
    .catch((e) => { if (e instanceof StoreError && e.code === "unique_violation") throw new HttpError(409, "already_reversed"); throw e; });
  await audit(orgId, actor, "payout.reverse", { table: "payouts", id: r.id }, { original: p.id, reason });
  return r;
}

export { styleForCampaign, notify };
