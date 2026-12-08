import Link from "next/link";
import { listScored, getActiveProfile } from "@/lib/services";
import { toRow } from "@/lib/rows";
import { Badge, Card, PageHeader, SampleBanner, Stat, TierBadge } from "@/components/ui";
import { ProfitVsCapital } from "@/components/charts";
import { money, pct } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function Financial() {
  const [scored, profile] = await Promise.all([listScored((o) => o.status !== "closed" && o.status !== "cancelled"), getActiveProfile()]);
  const rows = scored.map(toRow).filter((r) => r.revenue > 0);
  const ranked = [...rows].filter((r) => r.capitalEfficiency !== null && (r.profit ?? 0) > 0).sort((a, b) => (b.capitalEfficiency ?? 0) - (a.capitalEfficiency ?? 0));
  const actionable = rows.filter((r) => r.actionable);
  const totalEV = actionable.reduce((a, r) => a + (r.expectedValue ?? 0), 0);
  const noQuote = rows.filter((r) => !r.quoteVerified).length;
  return (
    <div className="space-y-3">
      <PageHeader title="Financial Intelligence" sub="Contracts ranked by capital efficiency (contribution profit ÷ peak working capital), not by size." />
      <SampleBanner show={rows.some((r) => r.isSample)} />
      <div className="grid grid-cols-2 gap-2 md:grid-cols-5">
        <Stat label="Modelled opportunities" value={rows.length} />
        <Stat label="Without verified quotes" value={noQuote} tone={noQuote ? "warn" : undefined} sub="estimates only" />
        <Stat label="Expected value (actionable)" value={money(totalEV, true)} tone={totalEV >= 0 ? "pos" : "neg"} sub="Σ profit × prob − pursuit" />
        <Stat label="Available cash" value={money(profile.availableCash, true)} />
        <Stat label="Max working capital" value={money(profile.maxWorkingCapital, true)} sub="hard gate in scoring" />
      </div>
      <Card title="Profit vs peak working capital">
        <ProfitVsCapital cashLine={profile.availableCash} height={320} points={rows.filter((r) => r.profit !== null).map((r) => ({ id: r.id, title: r.title, peakWC: Math.round(r.peakWC), profit: Math.round(r.profit!), score: r.score, actionable: r.actionable }))} />
      </Card>
      <Card title="Capital efficiency ranking" dense>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="text-left text-[10.5px] uppercase text-muted">
              <tr className="border-b border-line">
                <th className="px-3 py-1.5">#</th><th>Opportunity</th><th>Score</th><th className="text-right">Revenue</th><th className="text-right">Contribution</th><th className="text-right">Margin</th><th className="text-right">Peak capital</th><th className="text-right">Capital efficiency</th><th className="text-right">Expected value</th><th className="px-2">Quote</th>
              </tr>
            </thead>
            <tbody>
              {ranked.map((r, i) => (
                <tr key={r.id} className="border-b border-line/60 hover:bg-panel-2">
                  <td className="px-3 py-1.5 text-muted">{i + 1}</td>
                  <td className="max-w-[320px]"><Link href={`/opportunities/${r.id}#financial`} className="line-clamp-1 hover:text-accent">{r.title}</Link>{!r.actionable && <span className="text-[10.5px] text-warn">gated / not verified</span>}</td>
                  <td><TierBadge tier={r.tier} score={r.score} /></td>
                  <td className="num text-right">{money(r.revenue, true)}</td>
                  <td className="num text-right text-pos">{money(r.profit, true)}</td>
                  <td className="num text-right">{pct(r.revenue && r.profit !== null ? r.profit / r.revenue : null, 1)}</td>
                  <td className="num text-right">{money(r.peakWC, true)}</td>
                  <td className="num text-right font-semibold">{pct(r.capitalEfficiency)}</td>
                  <td className={`num text-right ${(r.expectedValue ?? 0) >= 0 ? "" : "text-neg"}`}>{money(r.expectedValue, true)}</td>
                  <td className="px-2">{r.quoteVerified ? <Badge tone="pos">verified</Badge> : <Badge tone="warn">estimate</Badge>}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!ranked.length && <p className="p-3 text-xs text-muted">No profitable modelled opportunities yet. Enter units, prices and costs on an opportunity’s financial panel.</p>}
        </div>
      </Card>
    </div>
  );
}
