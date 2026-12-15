import Link from "next/link";
import { db } from "@/lib/db";
import { demoScope, keepDemo, type SP } from "@/lib/view";
import { TIER_LABEL } from "@/lib/engine/scoring";
import type { Company, LeadScore, Tier } from "@/lib/types";
import { Card, DemoTag, Empty, PageHeader, ScoreBadge, Stat, Table, td, usd } from "@/components/ui";
import { Bars } from "@/components/charts";
import { ActionButton } from "@/components/client";
import { DemoScope } from "@/components/demo-scope";

const MODEL = [
  ["Animation-service compatibility", 20], ["Buying intent", 20], ["Budget capacity", 15], ["Content opportunity", 15], ["Recurring revenue potential", 15], ["Decision-maker accessibility", 10], ["Research confidence", 5],
] as const;
const TIERS: [Tier, string][] = [["elite", "95–100"], ["immediate", "90–94"], ["high", "80–89"], ["qualified", "70–79"], ["nurture", "60–69"], ["low", "below 60"]];

export default async function ScoringPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const scope = await demoScope(sp);
  const [companies, scores] = await Promise.all([db.list<Company>("companies"), db.list<LeadScore>("lead_scores")]);
  const cos = keepDemo(companies, scope.include);
  const scoreBy = new Map(scores.map((s) => [s.companyId, s]));
  const scored = cos.filter((c) => c.score !== undefined).sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
  const dist = [0, 10, 20, 30, 40, 50, 60, 70, 80, 90].map((lo) => ({ band: `${lo}–${lo + 9 + (lo === 90 ? 1 : 0)}`, count: scored.filter((c) => (c.score ?? 0) >= lo && (c.score ?? 0) < (lo === 90 ? 101 : lo + 10)).length }));
  const keys = ["compatibility", "intent", "budget", "content", "recurring", "access", "confidence"] as const;
  return (
    <>
      <PageHeader title="Lead Scoring Center" sub="Deterministic 100-point model. Every point is backed by stored evidence; missing information scores zero and is listed as missing." actions={<ActionButton url="/api/agents/scoring" data={{ op: "start", wait: true }} tone="primary">Re-score all leads</ActionButton>} />
      <DemoScope scope={scope} />
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {TIERS.map(([t, range]) => <Stat key={t} label={`${TIER_LABEL[t]} (${range})`} value={cos.filter((c) => c.tier === t).length} />)}
      </div>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card title="Score distribution" className="xl:col-span-2">
          {scored.length ? <Bars data={dist} xKey="band" yKey="count" label="Leads" /> : <Empty>No scored leads.</Empty>}
        </Card>
        <Card title="Scoring model">
          <ul className="space-y-1.5 text-[13px]">
            {MODEL.map(([k, v]) => <li key={k} className="flex justify-between"><span>{k}</span><b className="num">{v}</b></li>)}
            <li className="flex justify-between border-t border-line pt-1.5 font-semibold"><span>Total</span><span className="num">100</span></li>
          </ul>
          <p className="mt-2 text-[11.5px] text-muted">Offering targets are never counted as budget. AI interpretations earn fewer points than verified facts.</p>
        </Card>
      </div>
      <Card dense title={`${scored.length} scored leads`} className="mt-4">
        {scored.length ? (
          <Table head={["Company", "Score", "Compat.", "Intent", "Budget", "Content", "Recurring", "Access", "Conf.", "Est. value", "Next action"]}>
            {scored.map((c) => {
              const s = scoreBy.get(c.id);
              const pts = (k: (typeof keys)[number]) => s?.breakdown.find((b) => b.key === k)?.points ?? "—";
              return (
                <tr key={c.id}>
                  <td className={td}><Link href={`/companies/${c.id}`} className="font-medium hover:text-blue-700">{c.name}</Link> <DemoTag demo={c.demo} /><div className="text-[11.5px] text-muted">{c.industry}</div></td>
                  <td className={td}><ScoreBadge score={c.score} tier={c.tier} /></td>
                  {keys.map((k) => <td key={k} className={`${td} num text-center`}>{pts(k)}</td>)}
                  <td className={`${td} num`}>{c.estimatedValueUsd ? `${usd(c.estimatedValueUsd)}*` : "—"}</td>
                  <td className={`${td} text-[12px]`}>{c.nextAction ?? "—"}</td>
                </tr>
              );
            })}
          </Table>
        ) : (
          <div className="p-4"><Empty>No leads scored yet.</Empty></div>
        )}
        <p className="px-4 py-2 text-[11.5px] text-muted">* estimate. Open a company to see the evidence behind each criterion.</p>
      </Card>
    </>
  );
}
