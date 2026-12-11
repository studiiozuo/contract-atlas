import "server-only";
import { db } from "../db/store";

/** Read model for the Distribution page: prepared jobs, published posts with latest metrics, submissions. */
export async function distributionView(orgId: string) {
  const s = db();
  const [jobs, projects, campaigns, posts, metrics, subs, accounts] = await Promise.all([
    s.list("publishing_jobs", orgId, { status: "prepared" }, { orderBy: "created_at", desc: true }),
    s.list("clip_projects", orgId), s.list("campaigns", orgId),
    s.list("published_posts", orgId, {}, { orderBy: "published_at", desc: true }),
    s.list("view_metrics", orgId, {}, { orderBy: "captured_at", desc: true }),
    s.list("campaign_submissions", orgId, {}, { orderBy: "created_at", desc: true }),
    s.list("social_accounts", orgId, { status: "active" }),
  ]);
  const proj = new Map(projects.map((p) => [p.id, p]));
  const camp = new Map(campaigns.map((c) => [c.id, c]));
  const latest = new Map<string, (typeof metrics)[number]>();
  for (const m of metrics) if (!latest.has(m.published_post_id)) latest.set(m.published_post_id, m);
  const subByPost = new Map(subs.map((x) => [x.published_post_id, x]));
  return {
    jobs: jobs.map((j) => {
      const p = proj.get(j.clip_project_id);
      return { ...j, title: p?.title ?? "Untitled clip", campaign: p ? camp.get(p.campaign_id)?.name ?? "" : "", stage: p?.stage ?? null };
    }),
    posts: posts.map((p) => ({ ...p, title: proj.get(p.clip_project_id)?.title ?? "", campaign: camp.get(p.campaign_id)?.name ?? "", latest: latest.get(p.id) ?? null, submission_id: subByPost.get(p.id)?.id ?? null })),
    submissions: subs.map((x) => ({ ...x, title: proj.get(x.clip_project_id)?.title ?? "", campaign: camp.get(x.campaign_id)?.name ?? "", campaign_url: camp.get(x.campaign_id)?.official_url ?? null })),
    accounts,
  };
}
export type DistributionView = Awaited<ReturnType<typeof distributionView>>;
