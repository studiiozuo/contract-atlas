"use client";
import { RotateCcw, Save } from "lucide-react";
import { useEffect, useState } from "react";
import { GroupedBars } from "@/components/charts";
import { Btn, Card, ErrorNote, Field, inputCls, Loading, Page, Stat, Table, Tag } from "@/components/ui";
import { api, fmtMoney, fmtNum, timeAgo, useApi } from "@/lib/api";

type Scenario = {
  episodes: { client: number; own: number }; labor_hours: number; revenue: Record<string, number>; speculative_revenue: number;
  costs: Record<string, number>; total_revenue: number; total_cost: number; profit_before_salary: number; salary_coverage_pct: number; effective_hourly: number;
};
type Model = {
  assumptions: Record<string, number>; implied_hourly_rate: number; unit_economics: Record<string, number>;
  booked: { episodes: number; revenue: number; direct_cost: number };
  break_even: { client_episodes_per_month_for_salary: number; client_episodes_per_month_for_fixed_costs: number; views_per_own_episode_to_cover_direct_cost: number; throughput_cap_episodes_per_month: number; feasible_within_throughput: boolean };
  season: { episodes: number; direct_cost: number; labor_hours: number; client_equivalent_value: number };
  scenarios: Record<"conservative" | "base" | "aggressive", Scenario>;
  notes: string[]; llm_spend_this_month: number; projections: { id: number; name: string; results: Record<string, unknown>; created_at: string }[];
};

const GROUPS: { title: string; keys: [string, string, string?][] }[] = [
  { title: "Production", keys: [["cost_per_episode", "Cost per episode ($)"], ["labor_hours_per_episode", "Labor hours per episode"], ["contractor_per_episode", "Contractor cost per episode ($)"], ["episodes_per_season", "Episodes per season", "15–20"]] },
  { title: "Client work", keys: [["client_revenue_per_episode", "Client revenue per episode ($)"], ["booked_client_episodes", "Booked (signed) client episodes", "the only real revenue"], ["planned_client_episodes_per_month", "Planned client episodes / month", "unsigned"]] },
  { title: "Founder & overhead", keys: [["founder_salary_target", "Salary target ($/yr)"], ["working_hours_per_year", "Working hours / year"], ["software_per_month", "Software ($/mo)"], ["marketing_per_month", "Marketing ($/mo)"]] },
  { title: "Own IP (speculative placeholders)", keys: [["own_seasons_per_year", "Own seasons / year"], ["views_per_episode", "Views per episode", "placeholder: replace with your data"], ["ad_rpm", "Ad RPM ($ per 1,000 views)", "placeholder"], ["sponsorship_per_season", "Sponsorship per season ($)"], ["merch_units_per_year", "Merch units / year"], ["merch_margin_per_unit", "Merch margin / unit ($)"], ["licensing_per_year", "Licensing ($/yr)"]] },
  { title: "Limits (agents respect these)", keys: [["monthly_budget_limit", "Monthly production budget ($)"], ["max_episodes_per_month", "Max episodes / month (throughput)"]] },
];

export default function Finance() {
  const saved = useApi<{ settings: Record<string, Record<string, number>> }>("/api/settings", { live: false });
  const [a, setA] = useState<Record<string, number> | null>(null);
  const [m, setM] = useState<Model | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [name, setName] = useState("");

  useEffect(() => {
    if (saved.data && !a) setA(saved.data.settings.financial_assumptions);
  }, [saved.data, a]);
  useEffect(() => {
    if (!a) return;
    const t = setTimeout(() => {
      api.post<Model>("/api/finance", a).then((r) => { setM(r); setErr(null); }).catch((e) => setErr((e as Error).message));
    }, 250);
    return () => clearTimeout(t);
  }, [a]);

  const sc = m?.scenarios;
  return (
    <Page
      title="Revenue Forecasts"
      subtitle="Booked revenue is kept separate from speculative revenue. Scenarios are arithmetic on your assumptions, not predictions; replace every placeholder with your own data."
      actions={
        <>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Scenario name" className={inputCls + " w-48"} />
          <Btn icon={<Save size={14} />} onClick={() => api.post("/api/finance/save", { name: name || undefined, overrides: a })} success="Scenario saved">Save scenario</Btn>
          <Btn icon={<Save size={14} />} variant="primary" onClick={() => api.put("/api/settings/financial_assumptions", a)} success="Saved as default assumptions (used for cost estimates and agent limits)">Set as defaults</Btn>
          <Btn icon={<RotateCcw size={14} />} variant="ghost" onClick={() => setA(saved.data!.settings.financial_assumptions)}>Reset</Btn>
        </>
      }
    >
      <ErrorNote error={err || saved.error} />
      {!a || !m || !sc ? <Loading /> : (
        <div className="grid gap-3 xl:grid-cols-[360px_1fr]">
          <Card title="Assumptions">
            <div className="space-y-4">
              {GROUPS.map((g) => (
                <div key={g.title}>
                  <div className="mb-1.5 text-[11px] font-medium tracking-wider text-ink-2 uppercase">{g.title}</div>
                  <div className="grid grid-cols-2 gap-2">
                    {g.keys.map(([k, label, hint]) => (
                      <Field key={k} label={label} hint={hint}>
                        <input type="number" step="any" value={a[k] ?? 0} onChange={(e) => setA({ ...a, [k]: Number(e.target.value) })} className={inputCls} />
                      </Field>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </Card>

          <div className="flex min-w-0 flex-col gap-3">
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <Stat label="Booked revenue" value={fmtMoney(m.booked.revenue)} hint={`${m.booked.episodes} signed episodes · real`} tone="radar" />
              <Stat label="Implied hourly rate" value={fmtMoney(m.implied_hourly_rate)} hint="Salary target ÷ working hours" />
              <Stat label="Client margin / episode" value={fmtMoney(m.unit_economics.client_margin_per_episode)} hint={`${fmtMoney(m.unit_economics.client_margin_per_labor_hour)} per labor hour`} />
              <Stat label="Season direct cost" value={fmtMoney(m.season.direct_cost)} hint={`${m.season.episodes} eps · ${m.season.labor_hours} labor hours`} />
            </div>
            <Card title="Break-even">
              <div className="grid gap-3 text-[13px] md:grid-cols-4">
                <div><div className="text-[11px] text-ink-2">Client eps / month to cover fixed costs</div><div className="tabular text-xl font-semibold">{m.break_even.client_episodes_per_month_for_fixed_costs}</div></div>
                <div><div className="text-[11px] text-ink-2">Client eps / month to also pay the salary</div><div className="tabular text-xl font-semibold">{m.break_even.client_episodes_per_month_for_salary}</div></div>
                <div><div className="text-[11px] text-ink-2">Throughput cap (eps / month)</div><div className="tabular text-xl font-semibold">{m.break_even.throughput_cap_episodes_per_month}</div>
                  <Tag tone={m.break_even.feasible_within_throughput ? "radar" : "warn"}>{m.break_even.feasible_within_throughput ? "feasible within cap" : "exceeds throughput cap"}</Tag></div>
                <div><div className="text-[11px] text-ink-2">Views per own episode to cover its direct cost</div><div className="tabular text-xl font-semibold">{fmtNum(m.break_even.views_per_own_episode_to_cover_direct_cost)}</div><div className="text-[11px] text-ink-3">at your RPM input</div></div>
              </div>
            </Card>
            <Card title="Annual scenarios: revenue vs cost (speculative)">
              <GroupedBars
                data={(["conservative", "base", "aggressive"] as const).map((k) => ({ name: k, revenue: sc[k].total_revenue, cost: sc[k].total_cost, profit: sc[k].profit_before_salary }))}
                series={[{ key: "revenue", label: "Revenue" }, { key: "cost", label: "Cost" }, { key: "profit", label: "Profit before salary" }]}
                format={(v) => fmtMoney(v)}
              />
            </Card>
            <Card title="Scenario detail" pad={false}>
              <Table>
                <thead><tr><th>Line</th><th className="text-right">Conservative</th><th className="text-right">Base</th><th className="text-right">Aggressive</th></tr></thead>
                <tbody>
                  {([
                    ["Client episodes (planned, unsigned)", (s: Scenario) => fmtNum(s.episodes.client)],
                    ["Own-IP episodes", (s: Scenario) => fmtNum(s.episodes.own)],
                    ["Labor hours", (s: Scenario) => fmtNum(s.labor_hours)],
                    ...Object.keys(sc.base.revenue).map((k) => [`Revenue: ${k.replaceAll("_", " ")}`, (s: Scenario) => fmtMoney(s.revenue[k])] as const),
                    ["of which speculative (ads, sponsorship, merch, licensing)", (s: Scenario) => fmtMoney(s.speculative_revenue)],
                    ...Object.keys(sc.base.costs).map((k) => [`Cost: ${k.replaceAll("_", " ")}`, (s: Scenario) => fmtMoney(s.costs[k])] as const),
                    ["Total revenue", (s: Scenario) => fmtMoney(s.total_revenue)],
                    ["Total cost", (s: Scenario) => fmtMoney(s.total_cost)],
                    ["Profit before salary", (s: Scenario) => fmtMoney(s.profit_before_salary)],
                    ["Salary coverage", (s: Scenario) => `${s.salary_coverage_pct}%`],
                    ["Effective hourly", (s: Scenario) => fmtMoney(s.effective_hourly, 2)],
                  ] as [string, (s: Scenario) => string][]).map(([label, f]) => (
                    <tr key={label}>
                      <td className="text-[12px] text-ink-2">{label}</td>
                      {(["conservative", "base", "aggressive"] as const).map((k) => <td key={k} className="tabular text-right">{f(sc[k])}</td>)}
                    </tr>
                  ))}
                </tbody>
              </Table>
            </Card>
            <div className="grid gap-3 md:grid-cols-2">
              <Card title="Read before using these numbers">
                <ul className="list-disc space-y-1 pl-5 text-[12px] text-ink-2">{m.notes.map((n) => <li key={n}>{n}</li>)}
                  <li>Metered LLM spend this month: {fmtMoney(m.llm_spend_this_month, 2)}.</li></ul>
              </Card>
              <Card title="Saved scenarios">
                {m.projections.length === 0 ? <p className="text-[12px] text-ink-2">None saved.</p> : (
                  <ul className="space-y-1 text-[12px]">
                    {m.projections.map((p) => {
                      const s = (p.results.scenarios ?? {}) as Record<string, Scenario>;
                      return <li key={p.id} className="flex justify-between gap-2"><span>{p.name} <span className="text-ink-3">{timeAgo(p.created_at)}</span></span><span className="tabular text-ink-2">base {fmtMoney(s.base?.total_revenue)}</span></li>;
                    })}
                  </ul>
                )}
              </Card>
            </div>
          </div>
        </div>
      )}
    </Page>
  );
}
