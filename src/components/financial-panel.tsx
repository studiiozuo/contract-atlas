"use client";
// Interactive financial model: edits persist to the opportunity; scenario sliders recalc instantly client-side.
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { FinancialInputs, MoneyValue } from "@/lib/types";
import { buildFinancialModel, buildScenarios, type ScenarioAdjustments } from "@/lib/engine/financial";
import { money, pct } from "@/lib/format";
import { CashFlowChart } from "./charts";
import { Badge, Btn, inputCls } from "./ui";
import { api } from "./client-utils";

const FIELDS: [keyof FinancialInputs, string, "money" | "num" | "pct" | "days"][] = [
  ["units", "Units", "num"],
  ["unitPrice", "Bid price / unit", "money"],
  ["revenueOverride", "Revenue (services)", "money"],
  ["unitCost", "Supplier cost / unit (or total for services)", "money"],
  ["laborCost", "Labor", "money"],
  ["transportCost", "Transportation", "money"],
  ["insuranceCost", "Insurance", "money"],
  ["bondingCost", "Bonding", "money"],
  ["complianceCost", "Compliance", "money"],
  ["adminCost", "Administrative", "money"],
  ["contingencyPct", "Contingency (of direct)", "pct"],
  ["financingRateAnnual", "Financing rate (APR)", "pct"],
  ["pursuitCost", "Pursuit cost", "money"],
  ["awardProbability", "Award probability (estimate)", "pct"],
  ["durationMonths", "Performance months", "num"],
  ["supplierLeadTimeDays", "Supplier lead time", "days"],
  ["supplierDepositPct", "Supplier deposit", "pct"],
  ["supplierPaymentTermsDays", "Supplier terms", "days"],
  ["buyerPaymentTermsDays", "Buyer payment terms", "days"],
  ["invoiceLagDays", "Invoice lag", "days"],
];

export function FinancialPanel({ oppId, inputs, published }: { oppId: string; inputs: FinancialInputs; published?: MoneyValue }) {
  const router = useRouter();
  const [inp, setInp] = useState<FinancialInputs>(inputs);
  const [adj, setAdj] = useState<ScenarioAdjustments>({});
  const [dirty, setDirty] = useState(false);
  const [msg, setMsg] = useState("");
  const model = useMemo(() => buildFinancialModel(inp, published, adj), [inp, published, adj]);
  const scen = useMemo(() => buildScenarios(inp, published), [inp, published]);

  const setField = (k: keyof FinancialInputs, raw: string, kind: string) => {
    const v = raw === "" ? undefined : kind === "pct" ? Number(raw) / 100 : Number(raw);
    setInp({ ...inp, [k]: v });
    setDirty(true);
  };
  const slider = (label: string, k: keyof ScenarioAdjustments, min: number, max: number, step: number, fmt: (v: number) => string) => (
    <label className="block text-[11px]">
      <div className="flex justify-between text-muted">
        <span>{label}</span>
        <span className="num text-fg">{fmt(Number(adj[k] ?? (k === "awardProbability" ? inp.awardProbability : k === "financingRateAnnual" ? inp.financingRateAnnual : 0)))}</span>
      </div>
      <input type="range" min={min} max={max} step={step} value={Number(adj[k] ?? (k === "awardProbability" ? inp.awardProbability : k === "financingRateAnnual" ? inp.financingRateAnnual : 0))} onChange={(e) => setAdj({ ...adj, [k]: Number(e.target.value) })} className="w-full accent-[var(--accent)]" />
    </label>
  );
  const signed = (v: number) => `${v > 0 ? "+" : ""}${Math.round(v * 100)}%`;

  return (
    <div className="grid gap-3 lg:grid-cols-[300px_1fr]">
      <div className="space-y-1.5">
        <div className="text-[10.5px] uppercase tracking-wider text-muted">Inputs</div>
        {FIELDS.map(([k, label, kind]) => {
          const v = inp[k] as number | undefined;
          return (
            <label key={k} className="flex items-center justify-between gap-2 text-[11px]">
              <span className="text-muted">{label}</span>
              <input type="number" step="any" value={v === undefined ? "" : kind === "pct" ? +(v * 100).toFixed(2) : v} onChange={(e) => setField(k, e.target.value, kind)} className={`${inputCls} num w-24 text-right`} />
            </label>
          );
        })}
        <label className="flex items-center gap-1.5 text-[11px]">
          <input type="checkbox" checked={inp.supplierQuoteVerified} onChange={(e) => { setInp({ ...inp, supplierQuoteVerified: e.target.checked }); setDirty(true); }} />
          Supplier cost backed by a written quotation
        </label>
        <input value={inp.awardProbabilityBasis ?? ""} onChange={(e) => { setInp({ ...inp, awardProbabilityBasis: e.target.value }); setDirty(true); }} placeholder="Basis for award probability" className={inputCls} />
        <div className="flex items-center gap-2 pt-1">
          <Btn
            variant="primary"
            disabled={!dirty}
            onClick={async () => {
              setMsg("Saving…");
              try {
                await api(`/api/opportunities/${oppId}`, "PATCH", { financial: inp });
                setDirty(false);
                setMsg("Saved; score updated");
                router.refresh();
              } catch (e) {
                setMsg(e instanceof Error ? e.message : "Error");
              }
            }}
          >
            Save inputs
          </Btn>
          <span className="text-[11px] text-muted">{msg}</span>
        </div>
      </div>

      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[
            ["Revenue", money(model.revenue), model.revenueBasis],
            ["Gross profit", money(model.grossProfit), pct(model.grossMargin, 1)],
            ["Contribution profit", money(model.contributionProfit), pct(model.contributionMargin, 1)],
            ["Peak working capital", money(model.peakWorkingCapital), `month ${model.maxCashExposureMonth}`],
            ["Expected value", money(model.expectedValue), `profit × ${pct(model.awardProbability)} − pursuit`],
            ["Capital efficiency", pct(model.capitalEfficiency), "profit ÷ peak capital"],
            ["Break-even", model.breakEvenMonth === null ? "beyond horizon" : `month ${model.breakEvenMonth}`, "cumulative cash ≥ 0"],
            ["Cash conversion", `${model.cashConversionCycleDays} days`, "approx."],
          ].map(([l, v, s]) => (
            <div key={l} className="rounded border border-line px-2 py-1.5">
              <div className="text-[10px] uppercase tracking-wider text-muted">{l}</div>
              <div className="num text-sm font-semibold">{v}</div>
              <div className="line-clamp-1 text-[10px] text-muted">{s}</div>
            </div>
          ))}
        </div>
        {model.flags.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {model.flags.map((f) => <Badge key={f} tone="warn">{f}</Badge>)}
          </div>
        )}
        <div className="grid gap-3 md:grid-cols-[1fr_220px]">
          <div>
            <div className="text-[10.5px] uppercase tracking-wider text-muted">Cumulative cash position (scenario)</div>
            <CashFlowChart data={model.cashFlow} />
          </div>
          <div className="space-y-2">
            <div className="text-[10.5px] uppercase tracking-wider text-muted">Scenario adjustments</div>
            {slider("Supplier prices", "supplierPricePct", -0.3, 0.5, 0.01, signed)}
            {slider("Bid price", "bidPricePct", -0.3, 0.3, 0.01, signed)}
            {slider("Shipping", "shippingPct", -0.5, 1, 0.05, signed)}
            {slider("Labor", "laborPct", -0.3, 0.5, 0.01, signed)}
            {slider("Payment delay (days)", "paymentDelayDays", 0, 120, 5, (v) => `+${v}d`)}
            {slider("Financing APR", "financingRateAnnual", 0, 0.4, 0.01, (v) => pct(v))}
            {slider("Award probability", "awardProbability", 0, 1, 0.01, (v) => pct(v))}
            <Btn variant="ghost" onClick={() => setAdj({})}>Reset scenario</Btn>
          </div>
        </div>
        <div>
          <div className="text-[10.5px] uppercase tracking-wider text-muted">Conservative / base / optimistic (saved inputs)</div>
          <table className="mt-1 w-full text-xs">
            <thead className="text-left text-muted">
              <tr><th /><th className="text-right">Conservative</th><th className="text-right">Base</th><th className="text-right">Optimistic</th></tr>
            </thead>
            <tbody className="num">
              {([["Revenue", "revenue"], ["Contribution profit", "contributionProfit"], ["Peak working capital", "peakWorkingCapital"], ["Expected value", "expectedValue"]] as const).map(([l, k]) => (
                <tr key={k} className="border-t border-line/60">
                  <td className="py-1 text-muted">{l}</td>
                  <td className="text-right">{money(scen.conservative[k])}</td>
                  <td className="text-right">{money(scen.base[k])}</td>
                  <td className="text-right">{money(scen.optimistic[k])}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-1 text-[10.5px] text-muted">Conservative: supplier +10%, bid −5%, payment +30d, shipping +20%, labor +10%, probability ×0.6. Optimistic: the reverse, probability ×1.4. Probability is an analyst assumption, not a validated statistic.</p>
        </div>
      </div>
    </div>
  );
}
