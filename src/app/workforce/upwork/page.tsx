import { UpworkBoard, type BoardCard } from "@/components/pw/a-upwork";
import { Empty, Kpi, PageTitle, Panel, Tag, ago, td, th, usd } from "@/components/pw/ui";
import { isCollected } from "@/lib/pw/finance";
import { currentStore } from "@/lib/pw/ops";
import { loadWorkspace } from "@/lib/pw/views";
import type { PipelineStage, ProjectStage } from "@/lib/pw/types";

export const dynamic = "force-dynamic";

function fromProject(s: ProjectStage): PipelineStage {
  if (s === "paid") return "PAYMENT_CONFIRMED";
  if (s === "delivered") return "DELIVERED";
  if (s === "delivery_approval") return "DELIVERY_APPROVAL";
  if (s === "quality_review" || s === "compiling" || s === "documentation") return "QUALITY_REVIEW";
  return "IN_PRODUCTION";
}

export default async function UpworkPage() {
  const w = await loadWorkspace(await currentStore());
  const props = w.proposals.filter((p) => p.marketplace === "upwork");
  const contracts = w.contracts.filter((c) => c.marketplace === "upwork");
  const opps = w.opportunities.filter((o) => o.marketplace === "upwork");
  const cards: BoardCard[] = [];

  for (const o of opps) {
    if (props.some((p) => p.opportunityId === o.id) || contracts.some((c) => c.opportunityId === o.id) || o.complianceStatus === "blocked" || o.status === "dismissed") continue;
    cards.push({ id: o.id, kind: "opportunity", stage: o.complianceStatus === "cleared" && o.status === "qualified" ? "QUALIFIED" : "DISCOVERED", title: o.title, valueUsd: o.budgetUsd, sub: o.complianceStatus === "cleared" ? "Cleared · ready to draft" : "Compliance review needed", opportunityId: o.id });
  }
  for (const p of props) {
    const o = w.opportunities.find((x) => x.id === p.opportunityId);
    const c = contracts.find((x) => x.proposalId === p.id || (x.opportunityId && x.opportunityId === p.opportunityId));
    const pr = c ? w.projects.find((x) => x.contractId === c.id) : undefined;
    const ap = p.approvalId ? w.approvals.find((a) => a.id === p.approvalId) : undefined;
    let stage: PipelineStage = p.stage;
    if (pr) stage = fromProject(pr.stage);
    else if (c?.status === "active") stage = "CONTRACTED";
    else if (c?.status === "pending_acceptance" && ["SUBMITTED", "INTERVIEW"].includes(p.stage)) stage = "INTERVIEW";
    cards.push({
      id: p.id, kind: "proposal", stage, title: o?.title ?? "Proposal", valueUsd: p.priceUsd, sub: `${p.agentId}${p.outcome ? ` · ${p.outcome.replace("_", " ")}` : ""}`,
      opportunityId: p.opportunityId, category: o?.category, proposal: { coverLetter: p.coverLetter, needsInput: p.needsInput, portfolioItems: p.portfolioItems, connectsCost: p.connectsCost, approvalStatus: ap?.status ?? null, submittedAt: p.submittedAt ?? null, outcome: p.outcome ?? null, rawStage: p.stage, requirements: o?.clientRequirements ?? [] },
      contractStatus: c?.status, projectId: pr?.id,
    });
  }
  for (const c of contracts) {
    if (props.some((p) => p.id === c.proposalId || (c.opportunityId && p.opportunityId === c.opportunityId))) continue;
    const pr = w.projects.find((x) => x.contractId === c.id);
    const stage: PipelineStage = pr ? fromProject(pr.stage) : c.status === "active" ? "CONTRACTED" : "INTERVIEW";
    const client = w.clients.find((x) => x.id === c.clientId);
    cards.push({ id: c.id, kind: "contract", stage, title: c.title, valueUsd: c.valueUsd, sub: `${client?.name ?? "Client"} · ${c.status.replace("_", " ")}`, contractStatus: c.status, projectId: pr?.id, opportunityId: c.opportunityId });
  }

  const connects = w.expenses.filter((e) => e.category === "marketplace_connects").sort((a, b) => b.at.localeCompare(a.at));
  const connectsSpent = connects.reduce((a, e) => a + e.amountUsd, 0);
  const connectsDrafted = props.filter((p) => !p.submittedAt).reduce((a, p) => a + p.connectsCost, 0);
  const pays = w.payments.filter((p) => p.marketplace === "upwork" && isCollected(p)).sort((a, b) => b.at.localeCompare(a.at));
  const collected = pays.reduce((a, p) => a + p.grossUsd, 0);
  const deliveredUnpaid = w.projects.filter((p) => p.marketplace === "upwork" && p.stage === "delivered");
  const submitted = props.filter((p) => p.submittedAt);
  const won = props.filter((p) => p.outcome === "won" || contracts.some((c) => c.proposalId === p.id && c.status !== "pending_acceptance"));
  const mgr = w.agents.find((a) => a.id === "GROK-005")!;
  const sales = w.agents.find((a) => a.id === "GROK-007")!;
  const drafter = mgr.enabled && !mgr.paused ? mgr : sales;

  return (
    <div className="space-y-4">
      <PageTitle kicker="Upwork Operations" title="Proposals, contracts and milestones" sub="Listings enter by manual import (or an approved Upwork API application). Proposals are drafted from the listing's real requirements and only the qualifications and portfolio you supplied — never invented. Submission, contract acceptance, client messages and delivery all require your approval; you submit on Upwork yourself." />
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
        <Kpi label="Proposals drafted" value={props.length} />
        <Kpi label="Submitted" value={submitted.length} tone="cyan" />
        <Kpi label="Won" value={won.length} tone="violet" sub={submitted.length ? `${Math.round((won.length / submitted.length) * 100)}% of submitted` : "—"} />
        <Kpi label="Active contracts" value={contracts.filter((c) => c.status === "active").length} />
        <Kpi label="Connects spent" value={usd(connectsSpent)} sub={`${connectsDrafted} Connects pending in drafts`} />
        <Kpi label="Collected (Upwork)" value={usd(collected)} tone="emerald" />
      </div>
      <UpworkBoard cards={cards} drafter={{ id: drafter.id, label: `${drafter.id} ${drafter.name} — ${drafter.title}`, active: drafter.enabled && !drafter.paused }} />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Panel title="Milestones" pad={false}>
          {contracts.length === 0 ? <div className="p-4"><Empty title="No Upwork contracts yet" /></div> : (
            <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Scrollable table">
              <table className="w-full min-w-[480px] text-[12.5px]">
                <thead><tr className="border-b border-pw-line"><th className={th}>Contract</th><th className={th}>Milestone</th><th className={th}>Amount</th><th className={th}>Status</th></tr></thead>
                <tbody>
                  {contracts.flatMap((c) => c.milestones.map((m) => (
                    <tr key={m.id} className="border-b border-pw-line/50">
                      <td className={td}>{c.title}<div className="text-[11px] text-pw-muted">{c.status.replace("_", " ")}{c.dueAt ? ` · due ${c.dueAt.slice(0, 10)}` : ""}</div></td>
                      <td className={td}>{m.title}</td>
                      <td className={`${td} tabular-nums`}>{usd(m.amountUsd)}</td>
                      <td className={td}><Tag tone={m.status === "paid" ? "emerald" : m.status === "pending" ? "muted" : "cyan"}>{m.status.replace("_", " ")}</Tag></td>
                    </tr>
                  )))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
        <Panel title="Connects expenditure" pad={false}>
          {connects.length === 0 ? <div className="p-4 text-[12.5px] text-pw-muted">No Connects spent yet. Connects are recorded as an expense when you mark an approved proposal as submitted ({usd(w.settings.fees.upworkConnectUsd)} per Connect, configurable in Settings).</div> : (
            <ul className="divide-y divide-pw-line">
              {connects.map((e) => <li key={e.id} className="flex justify-between gap-2 px-4 py-1.5 text-[12.5px]"><span className="truncate">{e.description}</span><span className="tabular-nums">{usd(e.amountUsd)} <span className="text-[11px] text-pw-muted">{ago(e.at)}</span></span></li>)}
            </ul>
          )}
        </Panel>
      </div>

      <Panel title="Revenue reconciliation" action={<a href="/workforce/revenue" className="text-[12px] text-pw-cyan">Record a payment →</a>}>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <div className="mb-1 text-[10.5px] font-semibold uppercase tracking-wider text-pw-muted">Delivered, awaiting payment</div>
            {deliveredUnpaid.length === 0 ? <div className="text-[12.5px] text-pw-muted">Nothing outstanding.</div> : deliveredUnpaid.map((p) => (
              <div key={p.id} className="flex justify-between border-b border-pw-line/50 py-1 text-[12.5px]"><span className="truncate">{p.title}</span><span className="tabular-nums text-pw-amber">{usd(p.priceUsd)}</span></div>
            ))}
          </div>
          <div>
            <div className="mb-1 text-[10.5px] font-semibold uppercase tracking-wider text-pw-muted">Confirmed Upwork payments</div>
            {pays.length === 0 ? <div className="text-[12.5px] text-pw-muted">None recorded.</div> : pays.slice(0, 8).map((p) => (
              <div key={p.id} className="flex justify-between gap-2 border-b border-pw-line/50 py-1 text-[12.5px]"><span className="truncate font-mono text-[11px] text-pw-muted">{p.reference}</span><span className="tabular-nums text-pw-emerald">{usd(p.grossUsd)} <span className="text-pw-muted">− {usd(p.marketplaceFeeUsd)} fee</span></span></div>
            ))}
          </div>
        </div>
      </Panel>
    </div>
  );
}
