import Link from "next/link";
import { db } from "@/lib/db";
import { demoScope, keepDemo, one, type SP } from "@/lib/view";
import type { BuyingSignal, Company } from "@/lib/types";
import { Badge, Card, DemoTag, Empty, Ext, fmtDate, PageHeader, Stat } from "@/components/ui";
import { ActionButton, Disclosure, RecordForm } from "@/components/client";
import { DemoScope } from "@/components/demo-scope";

export default async function IntentPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const scope = await demoScope(sp);
  const cls = one(sp.cls);
  const [signals, companies] = await Promise.all([db.list<BuyingSignal>("buying_signals"), db.list<Company>("companies")]);
  const byId = new Map(companies.map((c) => [c.id, c]));
  const all = keepDemo(signals, scope.include);
  const rows = all.filter((s) => !cls || s.classification === cls).sort((a, b) => b.detectedAt.localeCompare(a.detectedAt));
  const week = new Date(Date.now() - 7 * 86_400_000).toISOString();
  return (
    <>
      <PageHeader title="Buying Intent Monitor" sub="Public requests for animation, video, explainers, music videos or educational content. Confirmed = an explicit, sourced request; speculative = an inference that needs checking." actions={<ActionButton url="/api/agents/intent" data={{ op: "start" }} tone="primary">Scan now</ActionButton>} />
      <DemoScope scope={scope} />
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Signals" value={all.length} />
        <Stat label="Confirmed" value={all.filter((s) => s.classification === "confirmed").length} tone="pos" />
        <Stat label="Speculative" value={all.filter((s) => s.classification === "speculative").length} tone="warn" />
        <Stat label="Last 7 days" value={all.filter((s) => s.detectedAt >= week).length} />
      </div>
      <div className="mb-3 flex flex-wrap items-center gap-1.5 text-[13px]">
        {[["", "All"], ["confirmed", "Confirmed"], ["speculative", "Speculative"]].map(([k, l]) => (
          <Link key={k} href={k ? `?cls=${k}` : "?"} className={`rounded-lg border px-2.5 py-1 ${cls === k ? "border-blue-300 bg-blue-50 text-blue-700" : "border-line bg-white"}`}>{l}</Link>
        ))}
        <span className="ml-auto" />
        <Disclosure label="Log a signal manually">
          <RecordForm url="/api/records/buying_signals" fields={[
            { name: "companyId", label: "Company", type: "select", options: companies.filter((c) => !c.demo).map((c) => ({ value: c.id, label: c.name })) },
            { name: "kind", label: "Kind", type: "select", required: true, options: ["rfp", "animation_request", "video_request", "hiring", "campaign", "freelance", "music_video", "education", "other"].map((v) => ({ value: v, label: v.replace("_", " ") })) },
            { name: "classification", label: "Classification", type: "select", required: true, options: [{ value: "confirmed", label: "Confirmed (explicit request)" }, { value: "speculative", label: "Speculative" }] },
            { name: "title", label: "Title", required: true }, { name: "sourceUrl", label: "Source URL", type: "url", required: true },
            { name: "evidence", label: "Exact evidence (quote)", type: "textarea", required: true }, { name: "summary", label: "Summary", type: "textarea" },
          ]} />
        </Disclosure>
      </div>
      <Card dense title={`${rows.length} signals`}>
        {rows.length ? (
          <ul className="divide-y divide-line">
            {rows.map((s) => {
              const c = s.companyId ? byId.get(s.companyId) : undefined;
              return (
                <li key={s.id} className="px-4 py-3 text-[13px]">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge tone={s.classification === "confirmed" ? "green" : "orange"}>{s.classification}</Badge>
                    <Badge>{s.kind.replace("_", " ")}</Badge>
                    <span className="font-medium">{s.title}</span> <DemoTag demo={s.demo} />
                  </div>
                  <div className="mt-1">{s.summary}</div>
                  <blockquote className="mt-1 border-l-2 border-line pl-2 text-[12.5px] text-muted">“{s.evidence}”</blockquote>
                  <div className="mt-1 flex flex-wrap gap-x-3 text-[12px] text-muted">
                    {c ? <Link href={`/companies/${c.id}`} className="text-blue-600 hover:underline">{c.name}</Link> : <span>Not linked to a company</span>}
                    <Ext href={s.sourceUrl} />
                    <span>{fmtDate(s.detectedAt)} · {s.agentId}</span>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="p-4"><Empty>No buying signals yet. The Buying Intent agent searches public job boards, RFPs and posts (requires a search provider).</Empty></div>
        )}
      </Card>
    </>
  );
}
