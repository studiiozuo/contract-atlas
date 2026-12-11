import "server-only";
import { db } from "../db/store";
import { growthStats } from "../orchestrator/handlers";

/** growthStats plus category and clip-length breakdowns. Manually recorded metrics only. */
export async function analytics(orgId: string) {
  const g = await growthStats(orgId);
  const store = db();
  const [posts, projects, campaigns] = await Promise.all([store.list("published_posts", orgId), store.list("clip_projects", orgId), store.list("campaigns", orgId)]);
  const enrich = g.rows.map((r) => {
    const post = posts.find((p) => p.id === r.post_id);
    const proj = post ? projects.find((p) => p.id === post.clip_project_id) : undefined;
    const len = proj ? proj.end_s - proj.start_s : null;
    return { ...r, category: campaigns.find((c) => c.id === post?.campaign_id)?.category ?? "other", length_s: len, length_bucket: len === null ? "unknown" : len < 20 ? "<20s" : len < 35 ? "20–35s" : len < 60 ? "35–60s" : "60s+" };
  });
  const group = (k: "category" | "length_bucket") => {
    const m = new Map<string, typeof enrich>();
    for (const r of enrich.filter((x) => x.measured)) m.set(r[k], [...(m.get(r[k]) ?? []), r]);
    return [...m.entries()].map(([key, rs]) => ({ key, n: rs.length, avg_views: Math.round(rs.reduce((a, r) => a + r.views, 0) / rs.length), avg_engagement: rs.reduce((a, r) => a + (r.engagement_rate ?? 0), 0) / rs.length, received_usd: rs.reduce((a, r) => a + r.received_usd, 0) }));
  };
  return { ...g, rows: enrich, by_category: group("category"), by_length: group("length_bucket") };
}
export type Analytics = Awaited<ReturnType<typeof analytics>>;
