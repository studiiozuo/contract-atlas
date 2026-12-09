"use client";
import { useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { toast } from "sonner";
import { Save, ShieldAlert } from "lucide-react";
import { useStore, set } from "@/lib/store/store";
import { api } from "@/lib/agents/api";
import { formatUsd, SKU_PRICES } from "@/lib/pricing";
import type { BudgetSettings, UsageSnapshot } from "@/lib/types";
import { Button } from "../ui/button";
import { Input, Label } from "../ui/input";
import { Progress } from "../ui/progress";
import { ChartTooltip } from "../chart-tooltip";

export function BudgetTab() {
  const usage = useStore((s) => s.usage);
  const [form, setForm] = useState<BudgetSettings | null>(usage?.limits ?? null);
  const [saving, setSaving] = useState(false);
  if (!usage || !form) return <p className="p-5 text-sm text-muted">Loading usage…</p>;
  const save = async () => {
    setSaving(true);
    try {
      const snap = await api<UsageSnapshot>("/api/budget", { body: form });
      set({ usage: snap });
      toast.success("Budget saved");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSaving(false);
    }
  };
  const daily = usage.daily.map((d) => ({ ...d, day: d.date.slice(5) }));
  return (
    <div className="space-y-5 p-5" data-testid="budget-tab">
      <div className="flex gap-2 rounded-lg border border-amber/40 bg-amber/10 p-3 text-[12.5px] text-amber">
        <ShieldAlert className="size-4 shrink-0" />
        <p>
          These are <b>application estimates</b> based on Google&apos;s list prices, not provider billing limits. Google may bill differently (free monthly usage, taxes, other apps using the same key). Set hard quotas and billing alerts in Google Cloud as well — see below.
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Meter label="Today" used={usage.today.cost} limit={usage.limits.dailyBudget} requests={usage.today.requests} />
        <Meter label="This month" used={usage.month.cost} limit={usage.limits.monthlyBudget} requests={usage.month.requests} />
      </div>
      <div>
        <Label>Estimated cost, last 14 days</Label>
        <div className="mt-2 h-40" role="img" aria-label="Daily estimated API cost for the last 14 days">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={daily} margin={{ top: 4, right: 4, left: -18, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="var(--border)" strokeOpacity={0.6} />
              <XAxis dataKey="day" tick={{ fill: "var(--muted)", fontSize: 10 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fill: "var(--muted)", fontSize: 10 }} axisLine={false} tickLine={false} tickFormatter={(v: number) => `$${v.toFixed(2)}`} />
              <Tooltip cursor={{ fill: "var(--panel-2)" }} content={<ChartTooltip format={(v) => formatUsd(v)} />} />
              <Bar dataKey="cost" name="Estimated cost" fill="var(--blue)" radius={[4, 4, 0, 0]} maxBarSize={22} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
      {Object.keys(usage.bySku).length > 0 && (
        <table className="w-full text-[12px]">
          <caption className="mb-1 text-left text-[11px] uppercase tracking-wider text-muted">This month by SKU</caption>
          <thead className="text-muted">
            <tr>
              <th className="text-left font-normal">SKU</th>
              <th className="text-right font-normal">Requests</th>
              <th className="text-right font-normal">Est. cost</th>
            </tr>
          </thead>
          <tbody>
            {Object.entries(usage.bySku).map(([sku, v]) => (
              <tr key={sku} className="border-t border-line">
                <td className="py-1">{SKU_PRICES[sku]?.label ?? sku}</td>
                <td className="tabular text-right">{v.requests}</td>
                <td className="tabular text-right">{formatUsd(v.cost)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <NumField label="Daily budget (USD)" value={form.dailyBudget} step={1} onChange={(v) => setForm({ ...form, dailyBudget: v })} testid="daily-budget" />
        <NumField label="Monthly budget (USD)" value={form.monthlyBudget} step={5} onChange={(v) => setForm({ ...form, monthlyBudget: v })} testid="monthly-budget" />
        <NumField label="Max requests per scan" value={form.maxRequestsPerScan} step={1} onChange={(v) => setForm({ ...form, maxRequestsPerScan: Math.round(v) })} testid="max-requests" />
        <NumField label="Throttle between requests (ms)" value={form.throttleMs} step={50} onChange={(v) => setForm({ ...form, throttleMs: Math.round(v) })} />
      </div>
      <p className="text-[11.5px] text-muted">
        Scans that would exceed the remaining daily or monthly estimate, or the per-scan request cap, stop for your approval. Duplicate requests within 10 minutes are served from memory at no cost. No scan ever runs unattended. Ledger storage: <b>{usage.store}</b>
        {usage.store === "memory" && " (resets on restart — configure Supabase for persistent tracking)"}.
      </p>
      <Button onClick={() => void save()} disabled={saving} data-testid="save-budget">
        <Save /> Save budget
      </Button>
      <div className="rounded-lg border border-line bg-panel-2 p-3 text-[12.5px]">
        <p className="mb-1.5 font-semibold">Hard limits in Google Cloud (recommended)</p>
        <ol className="list-decimal space-y-1 pl-5 text-muted">
          <li>
            Google Cloud Console → <b>Billing → Budgets &amp; alerts</b> → Create budget (e.g. $25/month) with email alerts at 50%, 90% and 100%.
          </li>
          <li>
            <b>APIs &amp; Services → Places API (New) → Quotas</b> → lower “Requests per day” (e.g. 300) and “Requests per minute”. Do the same for Geocoding API and Maps JavaScript API.
          </li>
          <li>Budgets alert but don&apos;t stop spending — quotas are the hard stop.</li>
        </ol>
      </div>
    </div>
  );
}

function Meter({ label, used, limit, requests }: { label: string; used: number; limit: number; requests: number }) {
  const pct = limit ? used / limit : 0;
  return (
    <div className="rounded-lg border border-line bg-panel-2 p-3">
      <div className="flex items-baseline justify-between text-[12px]">
        <span className="text-muted">{label}</span>
        <span className="tabular text-[11px] text-muted">{requests} requests</span>
      </div>
      <div className="tabular my-1 text-[20px] font-semibold">
        {formatUsd(used)} <span className="text-[12px] font-normal text-muted">of ${limit}</span>
      </div>
      <Progress value={pct} color={pct > 0.9 ? "var(--danger)" : pct > 0.7 ? "var(--amber)" : "var(--radar)"} />
    </div>
  );
}

function NumField({ label, value, onChange, step, testid }: { label: string; value: number; onChange: (v: number) => void; step: number; testid?: string }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[12px] text-muted">{label}</span>
      <Input type="number" min={0} step={step} value={value} onChange={(e) => onChange(Number(e.target.value) || 0)} data-testid={testid} />
    </label>
  );
}
