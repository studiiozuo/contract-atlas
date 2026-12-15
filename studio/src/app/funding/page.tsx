import Link from "next/link";
import { db } from "@/lib/db";
import { demoScope, keepDemo, one, type SP } from "@/lib/view";
import type { Company, FundingEvent } from "@/lib/types";
import { Badge, Card, DemoTag, Empty, Ext, Notice, PageHeader, Prov, Stat, Table, td, usd } from "@/components/ui";
import { ActionButton } from "@/components/client";
import { DemoScope } from "@/components/demo-scope";

export default async function FundingPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const scope = await demoScope(sp);
  const kind = one(sp.kind);
  const [events, companies] = await Promise.all([db.list<FundingEvent>("funding_events"), db.list<Company>("companies")]);
  const byId = new Map(companies.map((c) => [c.id, c]));
  const rows = keepDemo(events, scope.include).filter((e) => !kind || e.kind === kind).sort((a, b) => (b.announcedOn ?? b.createdAt).localeCompare(a.announcedOn ?? a.createdAt));
  const all = keepDemo(events, scope.include);
  const raised = all.filter((e) => e.kind === "raised");
  const year = new Date(Date.now() - 365 * 86_400_000).toISOString().slice(0, 10);
  return (
    <>
      <PageHeader title="Funding Intelligence" sub="Funding rounds, offerings, launches, accelerator admissions and marketing hiring — each with its source URL and confidence." actions={<ActionButton url="/api/agents/funding" data={{ op: "start" }} tone="primary">Run Funding agent</ActionButton>} />
      <DemoScope scope={scope} />
      <Notice tone="amber">Offering targets (Reg CF / Reg A / crowdfunding goals) are shown separately and are <b>never</b> counted as money raised or used as budget evidence.</Notice>
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Verified rounds" value={raised.length} sub={`${raised.filter((e) => (e.announcedOn ?? "") >= year).length} in last 12 months`} />
        <Stat label="Total verified raised" value={usd(raised.reduce((s, e) => s + (e.amountUsd ?? 0), 0))} />
        <Stat label="Offering targets" value={all.filter((e) => e.kind === "offering_target").length} sub="targets, not funds" />
        <Stat label="Launches & hiring" value={all.filter((e) => e.kind === "launch" || e.kind === "hiring").length} />
      </div>
      <div className="mb-3 flex flex-wrap gap-1.5 text-[13px]">
        {[["", "All"], ["raised", "Funds raised"], ["offering_target", "Offering targets"], ["launch", "Launches"], ["accelerator", "Accelerators"], ["hiring", "Hiring"]].map(([k, l]) => (
          <Link key={k} href={k ? `?kind=${k}` : "?"} className={`rounded-lg border px-2.5 py-1 ${kind === k ? "border-blue-300 bg-blue-50 text-blue-700" : "border-line bg-white"}`}>{l}</Link>
        ))}
      </div>
      <Card dense title={`${rows.length} events`}>
        {rows.length ? (
          <Table head={["Company", "Type", "Round", "Amount", "Date", "Investors", "Trust", "Source"]}>
            {rows.map((e) => {
              const c = e.companyId ? byId.get(e.companyId) : undefined;
              return (
                <tr key={e.id}>
                  <td className={td}>{c ? <Link href={`/companies/${c.id}`} className="font-medium hover:text-blue-700">{c.name}</Link> : "—"} <DemoTag demo={e.demo} /></td>
                  <td className={td}><Badge tone={e.kind === "raised" ? "green" : e.kind === "offering_target" ? "amber" : "blue"}>{e.kind === "offering_target" ? "offering target" : e.kind}</Badge></td>
                  <td className={td}>{e.round ?? "—"}</td>
                  <td className={`${td} num`}>{e.amountUsd ? usd(e.amountUsd) : "—"}{e.kind === "offering_target" && e.amountUsd ? <div className="text-[11px] text-amber-700">target only</div> : null}</td>
                  <td className={`${td} num`}>{e.announcedOn ?? "—"}</td>
                  <td className={td}>{e.investors?.join(", ") || "—"}</td>
                  <td className={td}><Prov p={e.provenance} /> <span className="text-[11.5px] text-muted">{e.confidence}</span></td>
                  <td className={td}><Ext href={e.sourceUrl} /></td>
                </tr>
              );
            })}
          </Table>
        ) : (
          <div className="p-4"><Empty>No funding events recorded. The Funding agent searches public news for each lead (requires a search provider).</Empty></div>
        )}
      </Card>
    </>
  );
}
