import { db } from "@/lib/db";
import { getIndustries } from "@/lib/services";
import { PORTFOLIO_CATEGORIES, type PortfolioProject } from "@/lib/types";
import { Badge, Card, DemoTag, Empty, Ext, Notice, PageHeader } from "@/components/ui";
import { ActionButton } from "@/components/client";
import { PortfolioForm } from "@/components/portfolio-form";

export default async function PortfolioPage() {
  const [projects, industries] = await Promise.all([db.list<PortfolioProject>("portfolio_projects"), getIndustries()]);
  const byCat = PORTFOLIO_CATEGORIES.map((cat) => ({ cat, items: projects.filter((p) => p.category === cat) }));
  const other = projects.filter((p) => !(PORTFOLIO_CATEGORIES as readonly string[]).includes(p.category));
  return (
    <>
      <PageHeader title="Portfolio Library" sub="Your samples, organized by category. Mark each as a demonstration piece or commissioned client work — proposals and outreach describe them accordingly and never present a demonstration as client work." actions={<ActionButton url="/api/agents/portfolio" data={{ op: "start", wait: true }}>Re-match all prospects</ActionButton>} />
      {projects.some((p) => p.demo) && <Notice tone="red">Placeholder projects marked DEMO were created by demo mode and have no real media. Replace them with your own work.</Notice>}
      <Card title="Add project" className="mb-4">
        <PortfolioForm categories={[...PORTFOLIO_CATEGORIES]} industries={industries.map((i) => i.name)} />
      </Card>
      <div className="space-y-4">
        {[...byCat, ...(other.length ? [{ cat: "Other", items: other }] : [])].map(({ cat, items }) => (
          <Card key={cat} title={`${cat} (${items.length})`}>
            {items.length ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {items.map((p) => (
                  <div key={p.id} className="overflow-hidden rounded-lg border border-line">
                    {p.videoUrl && /\.(mp4|webm|mov)(\?|$)/i.test(p.videoUrl) ? (
                      <video src={p.videoUrl} poster={p.thumbnailUrl} controls preload="none" playsInline className="aspect-video w-full bg-slate-900 object-cover" />
                    ) : p.thumbnailUrl ? (
                      <img src={p.thumbnailUrl} alt={p.title} className="aspect-video w-full object-cover" />
                    ) : (
                      <div className="grid aspect-video w-full place-items-center bg-slate-100 text-[12px] text-muted">No media</div>
                    )}
                    <div className="space-y-1 p-2.5 text-[12.5px]">
                      <div className="flex items-start justify-between gap-2"><b className="text-[13px]">{p.title}</b><DemoTag demo={p.demo} /></div>
                      <div className="flex flex-wrap gap-1"><Badge tone={p.kind === "commissioned" ? "green" : "slate"}>{p.kind === "commissioned" ? `Client work${p.clientName ? ` · ${p.clientName}` : ""}` : "Demonstration"}</Badge>{p.styles.slice(0, 2).map((s) => <Badge key={s}>{s}</Badge>)}</div>
                      {p.description && <p className="line-clamp-3 text-muted">{p.description}</p>}
                      <div className="flex flex-wrap gap-2">{p.videoUrl && <Ext href={p.videoUrl}>video</Ext>}{p.externalUrl && <Ext href={p.externalUrl}>link</Ext>}</div>
                      {p.industries.length > 0 && <div className="text-[11.5px] text-muted">Fits: {p.industries.join(", ")}</div>}
                      <ActionButton url={`/api/records/portfolio_projects/${p.id}`} method="DELETE" tone="danger" confirm={`Delete “${p.title}”?`} className="!px-2 !py-0.5 !text-[12px]">Delete</ActionButton>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <Empty>No {cat} samples yet.</Empty>
            )}
          </Card>
        ))}
      </div>
    </>
  );
}
