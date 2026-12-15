import Link from "next/link";
import { db } from "@/lib/db";
import { demoScope, keepDemo, type SP } from "@/lib/view";
import { youtubeConfigured } from "@/lib/integrations/youtube";
import type { Company, SocialAudit } from "@/lib/types";
import { Badge, Card, compact, DemoTag, Empty, Ext, fmtDate, Notice, PageHeader, Stat, Table, td } from "@/components/ui";
import { ActionButton } from "@/components/client";
import { DemoScope } from "@/components/demo-scope";

export default async function SocialPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const scope = await demoScope(sp);
  const [audits, companies] = await Promise.all([db.list<SocialAudit>("social_media_audits"), db.list<Company>("companies")]);
  const byId = new Map(companies.map((c) => [c.id, c]));
  const rows = keepDemo(audits, scope.include).sort((a, b) => (b.followers ?? -1) - (a.followers ?? -1));
  const platforms = [...new Set(rows.map((r) => r.platform))];
  const gapCount = rows.filter((r) => r.hasAnimation === false).length;
  return (
    <>
      <PageHeader title="Social Media Intelligence" sub="Public social profiles linked from each company's website. Metrics come only from official APIs; nothing is scraped behind logins or past rate limits." actions={<ActionButton url="/api/agents/social" data={{ op: "start" }} tone="primary">Run Social agent</ActionButton>} />
      <DemoScope scope={scope} />
      {!youtubeConfigured() && <Notice tone="slate">YOUTUBE_API_KEY not set: YouTube channels are recorded as links only. Add the key to collect subscribers, upload cadence and animation use.</Notice>}
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Profiles recorded" value={rows.length} sub={platforms.join(", ") || "—"} />
        <Stat label="With API metrics" value={rows.filter((r) => r.dataSource === "youtube_api").length} />
        <Stat label="No animation detected" value={gapCount} sub="content opportunity" />
        <Stat label="Low cadence (<4 posts/30d)" value={rows.filter((r) => r.postsLast30Days !== undefined && r.postsLast30Days < 4).length} />
      </div>
      <Card dense title="Profiles">
        {rows.length ? (
          <Table head={["Company", "Platform", "Followers", "Posts / 30d", "Total views", "Animation", "Content gaps", "Data source", "Checked"]}>
            {rows.map((s) => {
              const c = byId.get(s.companyId);
              return (
                <tr key={s.id}>
                  <td className={td}>{c ? <Link href={`/companies/${c.id}`} className="font-medium hover:text-blue-700">{c.name}</Link> : "—"} <DemoTag demo={s.demo} /></td>
                  <td className={td}><Ext href={s.url}>{s.platform}</Ext></td>
                  <td className={`${td} num`}>{s.followers !== undefined ? compact(s.followers) : "—"}</td>
                  <td className={`${td} num`}>{s.postsLast30Days ?? "—"}</td>
                  <td className={`${td} num`}>{s.totalViews !== undefined ? compact(s.totalViews) : "—"}</td>
                  <td className={td}>{s.hasAnimation === undefined ? "—" : s.hasAnimation ? <Badge tone="blue">uses animation</Badge> : <Badge tone="amber">none seen</Badge>}</td>
                  <td className={`${td} max-w-xs text-[12px]`}>{s.contentGaps.join("; ") || "—"}</td>
                  <td className={td}><Badge tone={s.dataSource === "youtube_api" ? "green" : s.dataSource === "demo" ? "red" : "slate"}>{s.dataSource.replace("_", " ")}</Badge></td>
                  <td className={`${td} num text-[12px]`}>{fmtDate(s.fetchedAt)}</td>
                </tr>
              );
            })}
          </Table>
        ) : (
          <div className="p-4"><Empty>No social profiles recorded yet. Website audits collect the profile links first.</Empty></div>
        )}
      </Card>
    </>
  );
}
