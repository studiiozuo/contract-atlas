import "server-only";
import { db } from "../db/store";

/** Pending approvals with the context a human needs to decide, plus recent decision history. */
export async function approvalQueue(orgId: string) {
  const store = db();
  const [pending, decided] = await Promise.all([
    store.list("approval_requests", orgId, { status: "pending" }, { orderBy: "created_at", desc: true }),
    store.list("approval_requests", orgId, { status: ["approved", "rejected", "revision_requested", "expired"] }, { orderBy: "updated_at", desc: true, limit: 50 }),
  ]);
  const items = await Promise.all(pending.map(async (a) => {
    if (a.kind === "clip_publication") {
      const p = await store.get("clip_projects", orgId, a.subject_id);
      const clip = p?.current_render_id ? await store.get("rendered_clips", orgId, p.current_render_id) : null;
      const [qr] = clip ? await store.list("quality_reviews", orgId, { rendered_clip_id: clip.id }, { orderBy: "created_at", desc: true, limit: 1 }) : [];
      const c = p ? await store.get("campaigns", orgId, p.campaign_id) : null;
      return {
        approval: a,
        clip: p && clip ? {
          project_id: p.id, title: p.title, video_key: clip.storage_key, thumb_key: clip.thumbnail_key, duration_s: clip.duration_s, sha256: clip.sha256,
          caption: p.publish_caption, hashtags: [...new Set((p.publish_caption.match(/#[\w]+/g) ?? []).map((h) => h.toLowerCase()))], required_hashtags: c?.required_hashtags ?? [],
          required_disclosure: c?.required_disclosure ?? "", campaign: c?.name ?? "", quality: qr ? { score: qr.score, passed: qr.passed, issues: qr.issues } : null,
        } : null,
        campaign: null as null | { id: string; name: string },
      };
    }
    if (a.subject_table === "campaigns") {
      const c = await store.get("campaigns", orgId, a.subject_id);
      return { approval: a, clip: null, campaign: c ? { id: c.id, name: c.name } : null };
    }
    return { approval: a, clip: null, campaign: null };
  }));
  const userIds = [...new Set(decided.map((d) => d.decided_by).filter((x): x is string => !!x))];
  const users = Object.fromEntries((await Promise.all(userIds.map((id) => store.getGlobal("users", id)))).filter(Boolean).map((u) => [u!.id, u!.display_name]));
  return { items, history: decided.map((d) => ({ id: d.id, kind: d.kind, title: d.title, status: d.status, decided_by: d.decided_by ? users[d.decided_by] ?? "unknown user" : null, decided_at: d.decided_at, updated_at: d.updated_at, note: d.decision_note, signature: d.signature ? d.signature.slice(0, 12) : null })) };
}
export type ApprovalQueue = Awaited<ReturnType<typeof approvalQueue>>;
