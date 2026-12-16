"use client";
import { useCallback, useEffect, useState } from "react";
import { Bot, Plus, SlidersHorizontal } from "lucide-react";
import { FundingHeader } from "./header";
import { LeadDrawer, LeadsSection } from "./leads";
import { DealDrawer, PipelineSection } from "./pipeline";
import { AddLeadSheet, AgentsSheet, SetupSheet } from "./sheets";
import { cn, markHydrated, type S } from "./kit";

export function FundingApp({ initial }: { initial: S }) {
  const [s, setS] = useState(initial);
  const [tab, setTab] = useState<"pipeline" | "leads">("pipeline");
  const [leadId, setLeadId] = useState<string | null>(null);
  const [dealId, setDealId] = useState<string | null>(null);
  const [sheet, setSheet] = useState<"add" | "setup" | "agents" | null>(null);
  const [toast, setToast] = useState<{ m: string; err?: boolean } | null>(null);

  const refresh = useCallback(async () => {
    const r = await fetch("/api/funding/state", { cache: "no-store" });
    if (r.ok) setS(await r.json());
  }, []);
  const notify = useCallback((m: string, err?: boolean) => {
    setToast({ m, err });
    setTimeout(() => setToast(null), err ? 6000 : 2500);
  }, []);
  const [, setTick] = useState(0);
  useEffect(() => {
    markHydrated();
    setTick(1); // re-render with relative times
  }, []);
  useEffect(() => {
    const t = setInterval(() => document.visibilityState === "visible" && refresh(), 30_000);
    return () => clearInterval(t);
  }, [refresh]);

  const lead = s.leads.find((l) => l.id === leadId) ?? null;
  const deal = s.deals.find((d) => d.id === dealId) ?? null;
  const agentsWarn = s.missingIntegrations.length > 0 || s.agents.some((a) => a.last?.status === "failed");

  return (
    <div className="dark min-h-dvh bg-bg text-fg">
      <div className="sticky top-0 z-20 border-b border-line bg-bg/95 pt-[env(safe-area-inset-top)] backdrop-blur">
        <div className="flex h-12 items-center gap-2 px-3">
          <div className="min-w-0 flex-1">
            <div className="truncate text-[15px] font-semibold tracking-tight">Bathtub CEOs <span className="font-normal text-muted">· Funding</span></div>
          </div>
          <button onClick={() => setSheet("agents")} className="relative rounded-md p-2 text-muted hover:text-fg" aria-label="Agents">
            <Bot size={19} />
            {agentsWarn && <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-warn" />}
          </button>
          <button onClick={() => setSheet("setup")} className="rounded-md p-2 text-muted hover:text-fg" aria-label="Raise setup"><SlidersHorizontal size={19} /></button>
          <button onClick={() => setSheet("add")} className="flex items-center gap-1 rounded-md bg-accent px-2.5 py-1.5 text-[13px] font-medium text-white"><Plus size={15} />Lead</button>
        </div>
      </div>
      <FundingHeader m={s.metrics} />
      <nav className="sticky top-12 z-[15] flex border-b border-line bg-bg/95 backdrop-blur" aria-label="Sections">
        {([["pipeline", "Closing Pipeline", s.deals.filter((d) => !d.archived).length], ["leads", "Funding Leads", s.leads.filter((l) => l.status !== "disqualified").length]] as const).map(([k, label, n]) => (
          <button key={k} onClick={() => { setTab(k); window.scrollTo({ top: 0 }); }} aria-current={tab === k ? "page" : undefined} className={cn("flex-1 border-b-2 py-3 text-[14px] font-medium", tab === k ? "border-accent text-fg" : "border-transparent text-muted")}>
            {label} <span className="num text-[12px] text-muted">{n}</span>
          </button>
        ))}
      </nav>
      <main className="mx-auto max-w-[1600px] pb-[env(safe-area-inset-bottom)]">
        {tab === "pipeline" ? (
          <PipelineSection s={s} refresh={refresh} notify={notify} openLead={setLeadId} openDeal={setDealId} />
        ) : (
          <LeadsSection s={s} refresh={refresh} notify={notify} openLead={setLeadId} />
        )}
      </main>
      {lead && <LeadDrawer key={lead.id} lead={lead} s={s} refresh={refresh} notify={notify} onClose={() => setLeadId(null)} />}
      {deal && !lead && <DealDrawer key={deal.id} deal={deal} s={s} refresh={refresh} notify={notify} onClose={() => setDealId(null)} openLead={(id) => setLeadId(id)} />}
      {sheet === "add" && <AddLeadSheet onClose={() => setSheet(null)} refresh={refresh} notify={notify} />}
      {sheet === "setup" && <SetupSheet s={s} onClose={() => setSheet(null)} refresh={refresh} notify={notify} />}
      {sheet === "agents" && <AgentsSheet s={s} onClose={() => setSheet(null)} refresh={refresh} notify={notify} />}
      {toast && (
        <div role="status" className={cn("fixed inset-x-3 bottom-[max(1rem,env(safe-area-inset-bottom))] z-[60] mx-auto max-w-md rounded-md px-3 py-2.5 text-[13.5px] shadow-lg", toast.err ? "bg-neg text-white" : "bg-fg text-bg")}>{toast.m}</div>
      )}
    </div>
  );
}
