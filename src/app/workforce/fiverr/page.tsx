import Link from "next/link";
import { ContractIntake, DraftTool, PackagePrice } from "@/components/pw/a-tools";
import { Empty, Kpi, PageTitle, Panel, Tag, ago, td, th, usd } from "@/components/pw/ui";
import { isCollected } from "@/lib/pw/finance";
import { currentStore } from "@/lib/pw/ops";
import { SERVICE_TEMPLATES } from "@/lib/pw/pipeline";
import { CATEGORY_LABELS } from "@/lib/pw/scoring";
import { loadWorkspace } from "@/lib/pw/views";

export const dynamic = "force-dynamic";

const STAGE_TONE: Record<string, "muted" | "violet" | "cyan" | "emerald" | "amber" | "red"> = { delivered: "emerald", paid: "emerald", blocked: "red", revision: "amber", delivery_approval: "amber", in_production: "violet" };

export default async function FiverrPage() {
  const w = await loadWorkspace(await currentStore());
  const fees = w.settings.fees;
  const mgr = w.agents.find((a) => a.id === "GROK-004")!;
  const sales = w.agents.find((a) => a.id === "GROK-007")!;
  const drafter = mgr.enabled && !mgr.paused ? mgr : sales;
  const contracts = w.contracts.filter((c) => c.marketplace === "fiverr");
  const projects = w.projects.filter((p) => p.marketplace === "fiverr");
  const requests = w.opportunities.filter((o) => o.marketplace === "fiverr").sort((a, b) => b.discoveredAt.localeCompare(a.discoveredAt));
  const pays = w.payments.filter((p) => p.marketplace === "fiverr" && isCollected(p));
  const gross = pays.reduce((a, p) => a + p.grossUsd, 0);
  const fee = pays.reduce((a, p) => a + p.marketplaceFeeUsd, 0);
  // Gig performance per category, from recorded projects and payments only.
  const perf = Object.entries(CATEGORY_LABELS).map(([cat, label]) => {
    const ps = projects.filter((p) => p.category === cat);
    const rev = pays.filter((p) => ps.some((x) => x.id === p.projectId)).reduce((a, p) => a + p.grossUsd, 0);
    const reviews = w.reviews.filter((r) => ps.some((x) => x.id === r.projectId));
    return { cat, label, orders: ps.length, delivered: ps.filter((p) => p.stage === "delivered" || p.stage === "paid").length, revisions: ps.reduce((a, p) => a + p.revisionCount, 0), revenue: rev, qa: reviews.length ? Math.round(reviews.reduce((a, r) => a + r.score, 0) / reviews.length) : null };
  }).filter((r) => r.orders > 0);

  return (
    <div className="space-y-4">
      <PageTitle kicker="Fiverr Operations" title="Gigs, orders and delivery" sub="Manual import + approval workflow. No Fiverr API access is assumed: PixelSpun never logs in to Fiverr, bypasses CAPTCHAs, sends messages, posts reviews or manipulates rankings. Agents draft; you post." />
      <div className="rounded-xl border border-pw-cyan/30 bg-pw-cyan/5 px-4 py-2.5 text-[12.5px] text-pw-cyan">
        Integration mode: <b>manual</b>. Copy approved drafts into Fiverr yourself; record incoming orders below so the production engine can fulfil them.
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
        <Kpi label="Collected (Fiverr)" value={usd(gross)} tone="emerald" sub={`${pays.length} confirmed payments`} />
        <Kpi label="Fiverr fees" value={usd(fee)} sub={`${Math.round(fees.fiverrPct * 100)}% assumed rate`} />
        <Kpi label="Orders recorded" value={contracts.length} />
        <Kpi label="In production" value={projects.filter((p) => ["in_production", "revision", "quality_review", "planning"].includes(p.stage)).length} tone="violet" />
        <Kpi label="Delivered" value={projects.filter((p) => p.stage === "delivered" || p.stage === "paid").length} />
        <Kpi label="Revisions" value={projects.reduce((a, p) => a + p.revisionCount, 0)} />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Panel title="Gig content studio">
          <DraftTool
            agentId={drafter.id}
            agentLabel={`${drafter.id} ${drafter.name} — ${drafter.title}`}
            agentActive={drafter.enabled && !drafter.paused}
            fallbackNote={`${mgr.id} ${mgr.name} (Fiverr Manager) is not activated; GROK-007 Sales Specialist is also unavailable. Activate one in Agent Workforce.`}
            presets={[
              { key: "gig", label: "Gig description", purpose: "Write a Fiverr gig description: title (≤80 chars), overview, what's included, process, FAQ. Honest, specific, no promised results.", placeholder: "Service, audience, deliverables, turnaround… e.g. 'Logo design for local wellness businesses, 3 concepts, 3-day delivery'" },
              { key: "seo", label: "Gig SEO", purpose: "Suggest Fiverr gig SEO: 5 search tags, title variants, and keyword placement for the description. No keyword stuffing, no ranking guarantees.", placeholder: "Paste your current gig title and description" },
              { key: "packages", label: "Service packages", purpose: "Design Basic/Standard/Premium Fiverr packages: scope, deliverables, revisions, delivery time. Prices are suggestions for the operator to decide.", placeholder: "Service and constraints, e.g. 'SEO audit; we can deliver in 3–5 days'" },
              { key: "pricing", label: "Pricing recommendation", purpose: "Recommend pricing with reasoning based on scope, estimated hours, a 20% Fiverr fee and API costs. Label everything as a recommendation, not expected earnings.", placeholder: "Scope, estimated hours, any costs" },
              { key: "reply", label: "Customer response", purpose: "Draft a reply to a Fiverr buyer message. Answer only what we know; ask clarifying questions; keep all communication and payment on Fiverr.", placeholder: "Paste the buyer's message" },
            ]}
          />
        </Panel>
        <Panel title="Order intake" action={<Tag tone="cyan">Manual import</Tag>}>
          <p className="mb-3 text-[12px] text-pw-muted">Record a Fiverr order you received. Requirements are extracted line by line; acceptance goes to the Approval Center, then the COO assigns agents.</p>
          <ContractIntake marketplace="fiverr" submitLabel="Record Fiverr order" />
        </Panel>
      </div>

      <Panel title="Suggested service packages" action={<span className="text-[11px] text-pw-muted">Suggested prices, not expected earnings</span>}>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
          {SERVICE_TEMPLATES.map((t) => (
            <div key={t.id} className="rounded-lg border border-pw-line bg-pw-panel2/50 p-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-display text-[14px] font-semibold">{t.name}</div>
                  <div className="text-[11px] text-pw-muted">{CATEGORY_LABELS[t.category]} · {t.deliveryDays}-day delivery</div>
                </div>
                <div className="font-display text-[18px] font-bold tabular-nums">{usd(t.priceUsd)}</div>
              </div>
              <ul className="mt-2 list-disc pl-4 text-[12px] text-pw-muted">{t.includes.map((i) => <li key={i}>{i}</li>)}</ul>
              <div className="mt-2 border-t border-pw-line pt-2"><PackagePrice base={t.priceUsd} feePct={fees.fiverrPct} /></div>
            </div>
          ))}
        </div>
      </Panel>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Panel title="Fiverr projects & revisions" pad={false}>
          {projects.length === 0 ? <div className="p-4"><Empty title="No Fiverr projects yet">Record an order above; it becomes a project once acceptance is approved.</Empty></div> : (
            <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Scrollable table">
              <table className="w-full min-w-[480px] text-[12.5px]">
                <thead><tr className="border-b border-pw-line"><th className={th}>Project</th><th className={th}>Stage</th><th className={th}>Revisions</th><th className={th}>Price</th></tr></thead>
                <tbody>
                  {projects.map((p) => (
                    <tr key={p.id} className="border-b border-pw-line/50">
                      <td className={td}><Link href={`/workforce/projects?id=${p.id}`} className="hover:text-pw-cyan">{p.title}</Link><div className="text-[11px] text-pw-muted">{ago(p.createdAt)}</div></td>
                      <td className={td}><Tag tone={STAGE_TONE[p.stage] ?? "muted"}>{p.stage.replace(/_/g, " ")}</Tag></td>
                      <td className={`${td} tabular-nums`}>{p.revisionCount}</td>
                      <td className={`${td} tabular-nums`}>{usd(p.priceUsd)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
        <Panel title="Gig performance" action={<span className="text-[11px] text-pw-muted">From recorded orders only</span>} pad={false}>
          {perf.length === 0 ? <div className="p-4"><Empty title="No performance data">Performance appears once Fiverr orders are recorded. Impressions and clicks require an authorized data source and are not estimated.</Empty></div> : (
            <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Scrollable table">
              <table className="w-full min-w-[480px] text-[12.5px]">
                <thead><tr className="border-b border-pw-line"><th className={th}>Gig category</th><th className={th}>Orders</th><th className={th}>Delivered</th><th className={th}>Revisions</th><th className={th}>Collected</th><th className={th}>QA</th></tr></thead>
                <tbody>
                  {perf.map((r) => (
                    <tr key={r.cat} className="border-b border-pw-line/50">
                      <td className={td}>{r.label}</td><td className={`${td} tabular-nums`}>{r.orders}</td><td className={`${td} tabular-nums`}>{r.delivered}</td><td className={`${td} tabular-nums`}>{r.revisions}</td>
                      <td className={`${td} tabular-nums text-pw-emerald`}>{usd(r.revenue)}</td><td className={`${td} tabular-nums`}>{r.qa ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </div>

      <Panel title="Imported Fiverr requests" action={<Link href="/workforce/radar" className="text-[12px] text-pw-cyan">Score in Opportunity Radar →</Link>}>
        {requests.length === 0 ? <div className="text-[12.5px] text-pw-muted">None imported.</div> : (
          <ul className="divide-y divide-pw-line">
            {requests.map((o) => (
              <li key={o.id} className="flex flex-wrap items-center gap-2 py-1.5 text-[12.5px]">
                <Link href={`/workforce/radar?id=${o.id}`} className="min-w-0 flex-1 truncate hover:text-pw-cyan">{o.title}</Link>
                <span className="tabular-nums">{usd(o.budgetUsd)}</span>
                <Tag tone={o.complianceStatus === "cleared" ? "emerald" : o.complianceStatus === "blocked" ? "red" : "amber"}>{o.complianceStatus.replace("_", " ")}</Tag>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
