"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { clsx } from "clsx";
import type { Package, Settings } from "@/lib/types";
import { api, btn, inputCls, labelCls, Spinner } from "./client";

type S = Omit<Settings, "id" | "updatedAt" | "workflowApproved" | "workflowApprovedAt" | "aiModel">;
const list = (s: string) => s.split(",").map((x) => x.trim()).filter(Boolean);

// Defined at module scope so inputs keep focus between renders.
function F({ label, children, help, wide }: { label: string; children: React.ReactNode; help?: string; wide?: boolean }) {
  return (
    <label className={clsx("block", wide && "sm:col-span-2")}><span className={labelCls}>{label}</span>{children}{help && <span className="mt-0.5 block text-[11.5px] text-muted">{help}</span>}</label>
  );
}

export function SettingsForm({ initial, industries }: { initial: Settings; industries: string[] }) {
  const router = useRouter();
  const [s, setS] = useState<S>(() => {
    const { id: _a, updatedAt: _b, workflowApproved: _c, workflowApprovedAt: _d, aiModel: _e, ...rest } = initial;
    void _a; void _b; void _c; void _d; void _e;
    return rest;
  });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const set = <K extends keyof S>(k: K, v: S[K]) => setS((p) => ({ ...p, [k]: v }));
  const setPkg = (i: number, patch: Partial<Package>) => set("packages", s.packages.map((p, j) => (j === i ? { ...p, ...patch } : p)));
  return (
    <form
      className="space-y-6"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setMsg(null);
        try {
          await api("/api/settings", "PATCH", s);
          setMsg({ ok: true, t: "Settings saved" });
          router.refresh();
        } catch (e2) {
          setMsg({ ok: false, t: e2 instanceof Error ? e2.message : String(e2) });
        } finally {
          setBusy(false);
        }
      }}
    >
      <section id="studio">
        <h3 className="mb-2 text-[14px] font-semibold">Studio & sender identity</h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <F label="Studio name"><input className={inputCls} value={s.studioName} onChange={(e) => set("studioName", e.target.value)} /></F>
          <F label="Website"><input className={inputCls} value={s.website} onChange={(e) => set("website", e.target.value)} /></F>
          <F label="Sender name"><input className={inputCls} value={s.senderName} onChange={(e) => set("senderName", e.target.value)} /></F>
          <F label="Sender email" help="Must be on a domain verified with your email provider"><input type="email" className={inputCls} value={s.senderEmail} onChange={(e) => set("senderEmail", e.target.value)} /></F>
          <F label="Reply-to email"><input type="email" className={inputCls} value={s.replyTo} onChange={(e) => set("replyTo", e.target.value)} /></F>
          <F label="Postal address" help="Required in commercial email (e.g. CAN-SPAM). Included in every email footer."><input className={inputCls} value={s.postalAddress} onChange={(e) => set("postalAddress", e.target.value)} /></F>
        </div>
      </section>

      <section id="budget">
        <h3 className="mb-2 text-[14px] font-semibold">Cost controls</h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <F label="Monthly API budget (USD)"><input type="number" min={0} className={inputCls} value={s.monthlyBudgetUsd} onChange={(e) => set("monthlyBudgetUsd", Number(e.target.value))} /></F>
          <F label="Daily paid-call limit"><input type="number" min={0} className={inputCls} value={s.dailyPaidCallLimit} onChange={(e) => set("dailyPaidCallLimit", Number(e.target.value))} /></F>
          <F label="Search cache (hours)" help="Identical searches inside this window are served from cache at no cost"><input type="number" min={0} className={inputCls} value={s.searchCacheHours} onChange={(e) => set("searchCacheHours", Number(e.target.value))} /></F>
          <F label="Re-research interval (days)" help="Prevents duplicate research on the same company"><input type="number" min={1} className={inputCls} value={s.researchRefreshDays} onChange={(e) => set("researchRefreshDays", Number(e.target.value))} /></F>
          <label className="flex items-center gap-2 text-[13px] sm:col-span-2"><input type="checkbox" checked={s.suspendOptionalWhenOverBudget} onChange={(e) => set("suspendOptionalWhenOverBudget", e.target.checked)} /> Suspend optional paid tasks automatically when over 80% of budget</label>
        </div>
      </section>

      <section id="packages">
        <h3 className="mb-2 text-[14px] font-semibold">Packages</h3>
        <div className="space-y-3">
          {s.packages.map((p, i) => (
            <div key={p.id} className="grid grid-cols-2 gap-2 rounded-lg border border-line p-3 sm:grid-cols-6">
              <F label="Name"><input className={inputCls} value={p.name} onChange={(e) => setPkg(i, { name: e.target.value })} /></F>
              <F label="Price (USD)"><input type="number" className={inputCls} value={p.priceUsd} onChange={(e) => setPkg(i, { priceUsd: Number(e.target.value) })} /></F>
              <F label="Est. cost (USD)"><input type="number" className={inputCls} value={p.estCostUsd} onChange={(e) => setPkg(i, { estCostUsd: Number(e.target.value) })} /></F>
              <F label="Episodes"><input type="number" className={inputCls} value={p.episodes} onChange={(e) => setPkg(i, { episodes: Number(e.target.value) })} /></F>
              <F label="Seconds / episode"><input type="number" className={inputCls} value={p.episodeSeconds} onChange={(e) => setPkg(i, { episodeSeconds: Number(e.target.value) })} /></F>
              <F label="Revisions"><input type="number" className={inputCls} value={p.revisions} onChange={(e) => setPkg(i, { revisions: Number(e.target.value) })} /></F>
              <div className="col-span-2 sm:col-span-6"><F label="Included items (one per line)"><textarea rows={3} className={inputCls} value={p.items.join("\n")} onChange={(e) => setPkg(i, { items: e.target.value.split("\n").map((x) => x.trim()).filter(Boolean) })} /></F></div>
              <label className="col-span-2 flex items-center gap-2 text-[12.5px] sm:col-span-6"><input type="checkbox" checked={!!p.priceIsFloor} onChange={(e) => setPkg(i, { priceIsFloor: e.target.checked })} /> Price is a starting point (“+”)</label>
            </div>
          ))}
        </div>
      </section>

      <section id="workflow">
        <h3 className="mb-2 text-[14px] font-semibold">Daily workflow</h3>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {(["discovered", "qualified", "highPriority", "concepts", "proposals"] as const).map((k) => (
            <F key={k} label={`Target: ${k === "highPriority" ? "high-priority" : k}`}><input type="number" min={0} className={inputCls} value={s.dailyTargets[k]} onChange={(e) => set("dailyTargets", { ...s.dailyTargets, [k]: Number(e.target.value) })} /></F>
          ))}
        </div>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <F label="Schedule (cron, UTC)" help="Only runs after you approve the recurring workflow in Agent Operations"><input className={inputCls} value={s.workflowSchedule} onChange={(e) => set("workflowSchedule", e.target.value)} /></F>
          <F label="Follow-up days after contact" help="Comma separated, e.g. 3, 7, 14"><input className={inputCls} defaultValue={s.followUpDays.join(", ")} onBlur={(e) => set("followUpDays", list(e.target.value).map(Number).filter((n) => n > 0))} /></F>
        </div>
      </section>

      <section id="discovery">
        <h3 className="mb-2 text-[14px] font-semibold">Discovery defaults</h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <F label="Countries (comma separated)"><input className={inputCls} defaultValue={s.discovery.countries.join(", ")} onBlur={(e) => set("discovery", { ...s.discovery, countries: list(e.target.value) })} /></F>
          <F label="Company sizes (comma separated)"><input className={inputCls} defaultValue={s.discovery.sizes.join(", ")} onBlur={(e) => set("discovery", { ...s.discovery, sizes: list(e.target.value) })} /></F>
          <F label="Keywords (comma separated)" wide><input className={inputCls} defaultValue={s.discovery.keywords.join(", ")} onBlur={(e) => set("discovery", { ...s.discovery, keywords: list(e.target.value) })} /></F>
        </div>
        <div className="mt-2">
          <span className={labelCls}>Target industries</span>
          <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-[13px]">
            {industries.map((ind) => (
              <label key={ind} className="flex items-center gap-1.5">
                <input type="checkbox" checked={s.discovery.industries.includes(ind)} onChange={(e) => set("discovery", { ...s.discovery, industries: e.target.checked ? [...s.discovery.industries, ind] : s.discovery.industries.filter((x) => x !== ind) })} />
                {ind}
              </label>
            ))}
          </div>
        </div>
      </section>

      <div className="sticky bottom-16 z-10 flex items-center gap-3 rounded-xl border border-line bg-white/95 p-3 shadow-sm backdrop-blur lg:bottom-4">
        <button type="submit" disabled={busy} className={clsx(btn.base, btn.primary)}>{busy && <Spinner />}Save settings</button>
        {msg && <span className={msg.ok ? "text-[13px] text-emerald-700" : "text-[13px] text-red-600"}>{msg.t}</span>}
      </div>
    </form>
  );
}
