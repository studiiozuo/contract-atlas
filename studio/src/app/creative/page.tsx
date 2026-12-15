import Link from "next/link";
import { db } from "@/lib/db";
import { demoScope, keepDemo, one, type SP } from "@/lib/view";
import type { Company, CreativeConcept } from "@/lib/types";
import { Badge, Card, DemoTag, Empty, fmtDate, PageHeader, Prov, usd } from "@/components/ui";
import { ActionButton } from "@/components/client";
import { DemoScope } from "@/components/demo-scope";

export default async function CreativePage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const scope = await demoScope(sp);
  const companyId = one(sp.company);
  const [concepts, companies] = await Promise.all([db.list<CreativeConcept>("creative_concepts"), db.list<Company>("companies")]);
  const byId = new Map(companies.map((c) => [c.id, c]));
  const rows = keepDemo(concepts, scope.include).filter((k) => !companyId || k.companyId === companyId).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const focus = companyId ? byId.get(companyId) : undefined;
  return (
    <>
      <PageHeader
        title="Creative Campaign Laboratory"
        sub="Three tailored animation concepts per high-priority prospect: storyline, direction, style, audience, objective, characters, episode structure, distribution, budget and recurring strategy. Concepts are pitches, not commitments."
        actions={<ActionButton url="/api/agents/creative" data={{ op: "start" }} tone="primary">Generate for top prospects</ActionButton>}
      />
      <DemoScope scope={scope} />
      {focus && <div className="mb-3 text-[13px]">Showing concepts for <Link href={`/companies/${focus.id}`} className="font-medium text-blue-600">{focus.name}</Link> · <Link href="/creative" className="underline">show all</Link></div>}
      {rows.length ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 2xl:grid-cols-3">
          {rows.map((k) => {
            const c = byId.get(k.companyId);
            return (
              <Card key={k.id} title={<span>{k.title} <DemoTag demo={k.demo} /></span>} action={k.demo ? undefined : <Prov p={k.generatedBy === "ai" ? "ai_interpretation" : "estimate"} />}>
                <div className="space-y-2 text-[13px]">
                  <div className="text-[12px] text-muted">{c ? <Link href={`/companies/${c.id}`} className="text-blue-600 hover:underline">{c.name}</Link> : "—"} · {k.generatedBy === "template" ? "template" : k.generatedBy} · {fmtDate(k.createdAt)}</div>
                  <p className="leading-relaxed">{k.storyline}</p>
                  <dl className="grid grid-cols-1 gap-1.5 text-[12.5px] sm:grid-cols-2">
                    <D k="Creative direction">{k.creativeDirection}</D>
                    <D k="Animation style">{k.animationStyle}</D>
                    <D k="Target audience">{k.targetAudience}</D>
                    <D k="Marketing objective">{k.marketingObjective}</D>
                    <D k="Episodes">{k.episodes} × {k.episodeSeconds}s</D>
                    <D k="Distribution">{k.distribution}</D>
                    <D k="Estimated budget">{usd(k.budgetUsd)} <Badge tone="amber">estimate</Badge></D>
                    <D k="Recurring strategy">{k.recurringStrategy}</D>
                  </dl>
                  {k.characters.length > 0 && (
                    <div className="text-[12.5px]"><span className="text-muted">Characters:</span> {k.characters.map((ch) => <span key={ch.name} className="mr-2"><b>{ch.name}</b> — {ch.description}</span>)}</div>
                  )}
                  {c && !c.demo && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      <ActionButton url={`/api/companies/${c.id}/actions`} data={{ action: "proposal" }} navigate="/proposals/{proposal.id}">Build proposal</ActionButton>
                    </div>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      ) : (
        <Empty>No concepts yet. Generate them from a company profile, or let the Creative Strategy agent cover prospects scoring 80+.</Empty>
      )}
    </>
  );
}
function D({ k, children }: { k: string; children: React.ReactNode }) {
  return <div><dt className="text-[11px] font-medium uppercase tracking-wide text-muted">{k}</dt><dd>{children}</dd></div>;
}
