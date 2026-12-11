import "server-only";
// Read models for the Production Studio pages.
import { db } from "../db/store";
import type { AgentTask, ClipProject, SourceAsset } from "../db/types";

export const BOARD_STAGES = ["source_imported", "transcribing", "candidates", "editing", "rendering", "quality_review", "awaiting_approval", "ready_to_publish", "published", "submitted", "approved", "paid"] as const;
export type BoardStage = (typeof BOARD_STAGES)[number];

export interface BoardCard {
  kind: "source" | "clip"; id: string; href: string; title: string; campaign: string; stage: BoardStage | "rejected";
  viral_score: number | null; quality_score: number | null; agent: string | null; updated_at: string; detail: string; tone: "ok" | "warn" | "err" | "info";
}

const chainKeys = (assetId: string) => [`probe:${assetId}`, `transcribe:${assetId}`, `analyze:${assetId}`];

function sourceStage(a: SourceAsset, tasks: Record<string, AgentTask | undefined>, candidates: number): { stage: BoardStage; detail: string; tone: BoardCard["tone"] } {
  const [probe, tr, an] = chainKeys(a.id).map((k) => tasks[k]);
  const bad = [probe, tr, an].find((t) => t && ["blocked", "dead_letter", "failed"].includes(t.status));
  const tone = bad ? (bad.status === "blocked" ? "warn" : "err") : "info";
  const badMsg = bad ? `${bad.task_type}: ${bad.status}${bad.error ? ` — ${bad.error.slice(0, 90)}` : ""}` : null;
  if (!probe || probe.status !== "succeeded") return { stage: "source_imported", detail: badMsg ?? `probe ${probe?.status ?? "pending"}`, tone };
  if (!tr || tr.status !== "succeeded") return { stage: "transcribing", detail: badMsg ?? `transcribe ${tr?.status ?? "pending"}`, tone };
  if (!an || an.status !== "succeeded") return { stage: "transcribing", detail: badMsg ?? `analyze ${an?.status ?? "pending"}`, tone };
  return { stage: "candidates", detail: `${candidates} candidate${candidates === 1 ? "" : "s"}`, tone: candidates ? "ok" : "warn" };
}

export async function studioBoard(orgId: string) {
  const s = db();
  const [assets, projects, campaigns, tasks, candidates] = await Promise.all([
    s.list("source_assets", orgId, {}, { orderBy: "created_at", desc: true }),
    s.list("clip_projects", orgId, {}, { orderBy: "updated_at", desc: true }),
    s.list("campaigns", orgId),
    s.list("agent_tasks", orgId, { task_type: ["source.probe", "source.transcribe", "clip.analyze"] }),
    s.list("clip_candidates", orgId, { status: ["proposed", "selected"] }),
  ]);
  const cname = new Map(campaigns.map((c) => [c.id, c.name]));
  const byKey: Record<string, AgentTask | undefined> = {};
  for (const t of tasks) if (!byKey[t.idempotency_key] || byKey[t.idempotency_key]!.created_at < t.created_at) byKey[t.idempotency_key] = t;
  const cards: BoardCard[] = [];
  for (const a of assets) {
    const n = candidates.filter((c) => c.source_asset_id === a.id && c.status === "proposed").length;
    const st = sourceStage(a, byKey, n);
    cards.push({ kind: "source", id: a.id, href: `/studio/source/${a.id}`, title: a.original_filename, campaign: cname.get(a.campaign_id) ?? "—", stage: st.stage, viral_score: null, quality_score: null, agent: st.stage === "source_imported" ? "content_researcher" : st.stage === "transcribing" ? "content_researcher" : "viral_strategist", updated_at: a.updated_at, detail: a.status === "failed" ? `failed: ${a.error ?? ""}` : st.detail, tone: a.status === "failed" ? "err" : st.tone });
  }
  for (const p of projects as ClipProject[]) {
    if ((["source_imported", "transcribing", "candidates"] as string[]).includes(p.stage)) continue;
    cards.push({ kind: "clip", id: p.id, href: `/studio/${p.id}`, title: p.title, campaign: cname.get(p.campaign_id) ?? "—", stage: p.stage as BoardCard["stage"], viral_score: p.viral_score, quality_score: p.quality_score, agent: p.assigned_agent_key, updated_at: p.updated_at, detail: p.revision_notes ? p.revision_notes.split("\n")[0].slice(0, 90) : "", tone: p.stage === "rejected" ? "err" : p.revision_notes && p.stage === "editing" ? "warn" : "info" });
  }
  const active = campaigns.filter((c) => c.status === "ACTIVE").map((c) => ({ id: c.id, name: c.name }));
  return { cards, active };
}

export async function sourceDetail(orgId: string, id: string) {
  const s = db();
  const asset = await s.get("source_assets", orgId, id);
  if (!asset) return null;
  const [campaign, src, tasks, transcriptions, candidates, projects] = await Promise.all([
    s.get("campaigns", orgId, asset.campaign_id),
    s.get("campaign_sources", orgId, asset.campaign_source_id),
    s.list("agent_tasks", orgId, { idempotency_key: chainKeys(id) }),
    s.list("transcriptions", orgId, { source_asset_id: id }, { orderBy: "created_at", desc: true }),
    s.list("clip_candidates", orgId, { source_asset_id: id }),
    s.list("clip_projects", orgId, { source_asset_id: id }, { orderBy: "created_at", desc: true }),
  ]);
  const tr = transcriptions.find((t) => t.status === "completed") ?? transcriptions[0] ?? null;
  const segments = tr ? await s.list("transcript_segments", orgId, { transcription_id: tr.id }, { orderBy: "idx" }) : [];
  const chain = chainKeys(id).map((k) => tasks.filter((t) => t.idempotency_key === k).sort((a, b) => b.created_at.localeCompare(a.created_at))[0] ?? null);
  return { asset, campaign, source: src, chain, transcription: tr, segments, candidates: candidates.sort((a, b) => b.score - a.score), projects };
}

export async function clipDetail(orgId: string, id: string) {
  const s = db();
  const project = await s.get("clip_projects", orgId, id);
  if (!project) return null;
  const [asset, campaign, candidate, renders, jobs, reviews, approvals, tasks] = await Promise.all([
    s.get("source_assets", orgId, project.source_asset_id),
    s.get("campaigns", orgId, project.campaign_id),
    project.candidate_id ? s.get("clip_candidates", orgId, project.candidate_id) : Promise.resolve(null),
    s.list("rendered_clips", orgId, { clip_project_id: id }, { orderBy: "created_at", desc: true }),
    s.list("render_jobs", orgId, { clip_project_id: id }, { orderBy: "created_at", desc: true, limit: 20 }),
    s.list("quality_reviews", orgId, { clip_project_id: id }, { orderBy: "created_at", desc: true, limit: 1 }),
    s.list("approval_requests", orgId, { kind: "clip_publication", subject_id: id }, { orderBy: "created_at", desc: true, limit: 10 }),
    s.list("agent_tasks", orgId, { task_type: ["clip.render", "clip.inspect", "clip.style"] }, { orderBy: "created_at", desc: true, limit: 200 }),
  ]);
  const current = renders.find((r) => r.id === project.current_render_id) ?? null;
  const myTasks = tasks.filter((t) => (t.input_payload as { clip_project_id?: string }).clip_project_id === id).slice(0, 10);
  return { project, asset, campaign, candidate, current, renders, jobs, review: reviews[0] ?? null, approvals, pending: approvals.find((a) => a.status === "pending") ?? null, tasks: myTasks };
}
