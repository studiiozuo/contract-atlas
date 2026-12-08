import { db } from "@/lib/db";
import type { AwardRecord, Opportunity } from "@/lib/types";
import { Badge, Card, Empty, PageHeader } from "@/components/ui";
import { HBar, VBar } from "@/components/charts";
import { RunAgentButton } from "@/components/run-agent-button";
import { date, money } from "@/lib/format";
import Link from "next/link";

export const dynamic = "force-dynamic";

type Snapshot = {
  generatedAt: string;
  naics: string[];
  overTime: { fiscalYear: string; amount: number }[];
  agencies: { name: string; amount: number }[];
  recipients: { name: string; amount: number }[];
  states: { name: string; code?: string; amount: number }[];
  forecast: { fiscalYear: string; amount: number } | null;
};

export default async function Awards() {
  const [awards, snap, opps] = await Promise.all([db.list<AwardRecord>("awards"), db.get<Snapshot & { id: string }>("settings", "market-snapshot"), db.list<Opportunity>("opportunities")]);
  const predictions = opps.filter((o) => o.verificationClass === "predicted" && !o.isSample);
  const sorted = [...awards].sort((a, b) => b.amount - a.amount);
  const total = awards.reduce((a, r) => a + r.amount, 0);
  const byRecipient = new Map<string, number>();
  for (const a of awards) byRecipient.set(a.recipient, (byRecipient.get(a.recipient) ?? 0) + a.amount);
  const top5Share = total ? [...byRecipient.values()].sort((a, b) => b - a).slice(0, 5).reduce((a, b) => a + b, 0) / total : 0;
  const durations = awards.filter((a) => a.startDate && a.endDate).map((a) => (new Date(a.endDate!).getTime() - new Date(a.startDate!).getTime()) / (30.4 * 86_400_000));
  const medianDur = durations.length ? durations.sort((a, b) => a - b)[Math.floor(durations.length / 2)] : null;
  const maxState = Math.max(1, ...(snap?.states ?? []).map((s) => s.amount));
  return (
    <div className="space-y-3">
      <PageHeader title="Award & Market Intelligence" sub="Historical federal contract awards from USAspending.gov. Historical data, never proof of an open solicitation. Forecasts are labelled predictions.">
        <RunAgentButton agentId="award-intel" task="awards" label="Refresh awards" />
        <RunAgentButton agentId="market-forecast" task="trends" label="Refresh market trends" />
      </PageHeader>
      <div className="grid gap-3 xl:grid-cols-3">
        <Card title={`Spending by fiscal year${snap ? ` (NAICS ${snap.naics.join(", ") || "all"})` : ""}`}>
          {snap?.overTime.length ? (
            <>
              <VBar forecastKey data={[...snap.overTime.map((r) => ({ name: `FY${r.fiscalYear}`, value: r.amount })), ...(snap.forecast ? [{ name: `FY${snap.forecast.fiscalYear} (pred.)`, value: snap.forecast.amount, forecast: true }] : [])]} />
              <div className="text-[10.5px] text-muted">Dashed bar = linear-trend prediction (low confidence). Latest FY is partial. Updated {date(snap.generatedAt)}.</div>
            </>
          ) : <Empty>Run Market Forecasting.</Empty>}
        </Card>
        <Card title="Top purchasing agencies">{snap?.agencies.length ? <HBar valueFormat="money" data={snap.agencies.slice(0, 8).map((a) => ({ name: a.name.replace("Department of", "Dept."), value: a.amount }))} /> : <Empty>No data</Empty>}</Card>
        <Card title="Award concentration (top recipients)">{snap?.recipients.length ? <HBar valueFormat="money" data={snap.recipients.slice(0, 8).map((a) => ({ name: a.name, value: a.amount }))} /> : <Empty>No data</Empty>}</Card>
      </div>
      <div className="grid gap-3 xl:grid-cols-3">
        <Card title="Agency / geography heatmap (by state)">
          {snap?.states.length ? (
            <div className="grid grid-cols-3 gap-1 sm:grid-cols-5">
              {snap.states.map((s) => (
                <div key={s.name} title={`${s.name}: ${money(s.amount)}`} className="rounded px-1.5 py-1 text-[10.5px]" style={{ background: `color-mix(in srgb, var(--series-1) ${Math.round(10 + (s.amount / maxState) * 75)}%, var(--panel))`, color: s.amount / maxState > 0.5 ? "white" : "var(--text)" }}>
                  <div className="font-medium">{s.code ?? s.name.slice(0, 12)}</div>
                  <div className="num">{money(s.amount, true)}</div>
                </div>
              ))}
            </div>
          ) : <Empty>No data</Empty>}
        </Card>
        <Card title="Award statistics (stored records)">
          <ul className="space-y-1 text-xs">
            <li>Awards stored: <b>{awards.length}</b></li>
            <li>Total value: <b>{money(total, true)}</b></li>
            <li>Median award: <b>{money(sorted[Math.floor(sorted.length / 2)]?.amount, true)}</b></li>
            <li>Median duration: <b>{medianDur ? `${medianDur.toFixed(1)} months` : "—"}</b></li>
            <li>Top-5 recipient share: <b>{Math.round(top5Share * 100)}%</b> {top5Share > 0.6 && <Badge tone="warn">concentrated</Badge>}</li>
          </ul>
        </Card>
        <Card title={`Potential upcoming renewals (${predictions.length}) — predictions`}>
          {predictions.length ? (
            <ul className="max-h-60 space-y-1 overflow-y-auto text-xs">
              {predictions.slice(0, 20).map((p) => <li key={p.id}><Link href={`/opportunities/${p.id}`} className="hover:text-accent">{p.title}</Link> <span className="text-muted">· {p.buyer}</span></li>)}
            </ul>
          ) : <Empty>Run Award Intelligence to find period-of-performance end dates.</Empty>}
        </Card>
      </div>
      <Card title="Largest historical awards" dense>
        <div className="max-h-[420px] overflow-auto">
          <table className="w-full text-xs">
            <thead className="sticky top-0 bg-panel text-left text-[10.5px] uppercase text-muted">
              <tr className="border-b border-line"><th className="px-3 py-1.5">Recipient</th><th>Agency</th><th>NAICS</th><th className="text-right">Amount</th><th>Period</th><th>Description</th><th>Source</th></tr>
            </thead>
            <tbody>
              {sorted.slice(0, 200).map((a) => (
                <tr key={a.id} className="border-b border-line/60">
                  <td className="px-3 py-1">{a.recipient}</td>
                  <td>{a.agency}</td>
                  <td>{a.naics}</td>
                  <td className="num text-right">{money(a.amount, true)}</td>
                  <td className="whitespace-nowrap">{date(a.startDate)} → {date(a.endDate)}</td>
                  <td className="max-w-[280px]"><span className="line-clamp-1">{a.description}</span></td>
                  <td><a href={a.sourceUrl} target="_blank" rel="noreferrer" className="text-accent">USAspending</a></td>
                </tr>
              ))}
            </tbody>
          </table>
          {!awards.length && <p className="p-3 text-xs text-muted">No awards stored yet.</p>}
        </div>
      </Card>
    </div>
  );
}
