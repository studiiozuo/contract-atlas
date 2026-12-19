"use client";
import { useMemo, useState } from "react";
import { ActionButton, useAct } from "./act";
import { Bar, Empty, EstimateTag, Panel, Tag, btn, cx, input, td, th, usd, type PwTone } from "./ui";
import type { ScoreBreakdown } from "@/lib/pw/scoring";
import type { Opportunity, OpportunityCategory } from "@/lib/pw/types";

type Opp = Opportunity & { score: ScoreBreakdown };
const COMPLIANCE_TONE: Record<string, PwTone> = { cleared: "emerald", needs_review: "amber", blocked: "red" };
const COMPLIANCE_COLOR: Record<string, string> = { cleared: "#10b981", needs_review: "#f59e0b", blocked: "#f43f5e" };
const MKT: Record<string, string> = { fiverr: "Fiverr", upwork: "Upwork", pixelspun: "PixelSpun.com", direct: "Direct" };

function RadarViz({ opps, cats, selected, onSelect }: { opps: Opp[]; cats: OpportunityCategory[]; selected?: string; onSelect: (id: string) => void }) {
  const R = 140;
  const C = 160;
  return (
    <svg viewBox="0 0 320 320" className="mx-auto w-full max-w-[420px]" role="img" aria-label="Opportunity radar: closer to center means higher score">
      <defs>
        <radialGradient id="rg" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#8b5cf6" stopOpacity="0.18" />
          <stop offset="100%" stopColor="#07070b" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="sweep" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#22d3ee" stopOpacity="0" />
          <stop offset="100%" stopColor="#22d3ee" stopOpacity="0.35" />
        </linearGradient>
      </defs>
      <circle cx={C} cy={C} r={R} fill="url(#rg)" stroke="#24243a" />
      {[0.25, 0.5, 0.75].map((f) => <circle key={f} cx={C} cy={C} r={R * f} fill="none" stroke="#24243a" strokeDasharray="2 4" />)}
      {cats.map((c, i) => {
        const a = (i / cats.length) * Math.PI * 2 - Math.PI / 2;
        return <line key={c} x1={C} y1={C} x2={C + Math.cos(a) * R} y2={C + Math.sin(a) * R} stroke="#24243a" strokeWidth="0.6" />;
      })}
      {[100, 75, 50, 25].map((s, i) => <text key={s} x={C + 3} y={C - R * (1 - s / 100) - 2 + (i === 0 ? 10 : 0)} fontSize="7" fill="#8d8da8">{s}</text>)}
      <g style={{ transformOrigin: `${C}px ${C}px`, animation: "pw-sweep 6s linear infinite" }}>
        <path d={`M${C},${C} L${C + R},${C} A${R},${R} 0 0,0 ${C + R * Math.cos(-0.6)},${C + R * Math.sin(-0.6)} Z`} fill="url(#sweep)" />
        <line x1={C} y1={C} x2={C + R} y2={C} stroke="#22d3ee" strokeWidth="1" opacity="0.7" />
      </g>
      {opps.map((o, idx) => {
        const ci = Math.max(0, cats.indexOf(o.category));
        const jitter = ((idx * 53) % 100) / 100 - 0.5;
        const a = ((ci + 0.5 + jitter * 0.6) / cats.length) * Math.PI * 2 - Math.PI / 2;
        const s = o.score.eligible ? o.score.total : 0;
        const r = R * (1 - s / 100) * 0.92 + 6;
        const x = C + Math.cos(a) * r;
        const y = C + Math.sin(a) * r;
        const sel = o.id === selected;
        return (
          <g key={o.id} onClick={() => onSelect(o.id)} className="cursor-pointer" role="button" aria-label={`${o.title}, score ${s}`}>
            <title>{`${o.title} — ${s}/100 · ${o.complianceStatus}`}</title>
            <circle cx={x} cy={y} r={12} fill="transparent" />
            {sel && <circle cx={x} cy={y} r={9} fill="none" stroke="#ececf5" strokeWidth="1.2" />}
            <circle cx={x} cy={y} r={sel ? 5.5 : 4.5} fill={COMPLIANCE_COLOR[o.complianceStatus]} stroke="#0e0e16" strokeWidth="2">
              <animate attributeName="opacity" values="1;0.55;1" dur={`${2 + (idx % 3)}s`} repeatCount="indefinite" />
            </circle>
          </g>
        );
      })}
      <circle cx={C} cy={C} r="3" fill="#8b5cf6" />
    </svg>
  );
}

function Detail({ o, agents }: { o: Opp; agents: Record<string, string> }) {
  const { run, busy, error } = useAct();
  const [note, setNote] = useState("");
  const p = o.score.profit;
  const row = (k: React.ReactNode, v: React.ReactNode) => (
    <div className="flex justify-between gap-3 border-b border-pw-line/60 py-1 text-[12.5px]"><span className="flex items-center gap-1 text-pw-muted">{k}</span><span className="text-right tabular-nums">{v}</span></div>
  );
  return (
    <div className="space-y-3">
      <div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Tag tone="cyan">{MKT[o.marketplace]}</Tag>
          <Tag tone={COMPLIANCE_TONE[o.complianceStatus]}>{o.complianceStatus.replace("_", " ")}</Tag>
          {o.saved && <Tag tone="violet">Saved</Tag>}
          {o.status !== "new" && <Tag>{o.status}</Tag>}
        </div>
        <h3 className="mt-1.5 font-display text-[16px] font-semibold leading-snug">{o.title}</h3>
      </div>
      <div className="flex items-end gap-4">
        <div>
          <div className="text-[10.5px] uppercase tracking-wider text-pw-muted">Opportunity score</div>
          <div className={cx("font-display text-[30px] font-bold tabular-nums", o.score.eligible ? "text-pw-violet-hi" : "text-pw-red")}>{o.score.total}<span className="text-[14px] text-pw-muted">/100</span></div>
        </div>
        <div>
          <div className="text-[10.5px] uppercase tracking-wider text-pw-muted">Confidence</div>
          <div className="font-display text-[20px] font-semibold tabular-nums">{o.score.confidence}%</div>
        </div>
      </div>
      {o.score.gate && <div className="rounded-lg border border-pw-red/40 bg-pw-red/10 px-3 py-2 text-[12px] text-pw-red">Ineligible: {o.score.gate} {o.score.raw > 0 && `(pre-gate score ${o.score.raw})`}</div>}
      <div className="space-y-1.5">
        {o.score.parts.map((pt) => (
          <div key={pt.key}>
            <div className="flex justify-between text-[11.5px]"><span>{pt.label}</span><span className="tabular-nums text-pw-muted">{pt.points.toFixed(1)} / {pt.max}</span></div>
            <Bar value={pt.points / pt.max} tone="violet" />
            <div className="text-[11px] text-pw-muted">{pt.reason}</div>
          </div>
        ))}
      </div>
      <div>
        {row("Budget", usd(o.budgetUsd))}
        {row("Required skills", o.skills.length ? o.skills.join(", ") : "—")}
        {row(<>Est. completion time <EstimateTag /></>, `${o.estHours} h`)}
        {row(<>Est. API cost <EstimateTag /></>, usd(p.apiCostUsd))}
        {row(<>Est. marketplace fees <EstimateTag /></>, usd(p.marketplaceFeeUsd))}
        {row("Est. human review cost", usd(p.reviewCostUsd))}
        {p.acquisitionCostUsd > 0 && row("Est. Connects cost", usd(p.acquisitionCostUsd))}
        {row(<>Est. profit <EstimateTag /></>, <span className={p.profitUsd > 0 ? "text-pw-emerald" : "text-pw-red"}>{usd(p.profitUsd)} ({Math.round(p.marginPct * 100)}%)</span>)}
        {row("Assigned agents", o.assignedAgents.length ? o.assignedAgents.map((a) => agents[a] ?? a).join("; ") : "—")}
        {row("Source", o.source.replace("_", " "))}
        {row("Listing", o.listingUrl ? <a href={o.listingUrl} target="_blank" rel="noopener noreferrer" className="text-pw-cyan hover:underline">Open original ↗</a> : "—")}
      </div>
      <div>
        <div className="text-[10.5px] font-semibold uppercase tracking-wider text-pw-muted">Client requirements</div>
        <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[12.5px]">{o.clientRequirements.map((r) => <li key={r}>{r}</li>)}</ul>
      </div>
      <div>
        <div className="text-[10.5px] font-semibold uppercase tracking-wider text-pw-muted">Compliance (GROK-003 Sentinel)</div>
        {o.complianceNotes.length ? <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[12px] text-pw-amber">{o.complianceNotes.map((n) => <li key={n}>{n}</li>)}</ul> : <div className="mt-1 text-[12px] text-pw-emerald">No issues detected</div>}
      </div>
      <div className="flex flex-wrap gap-2 border-t border-pw-line pt-3">
        <ActionButton action="draft_proposal" input={{ id: o.id }} variant="primary" title={o.complianceStatus !== "cleared" ? "Compliance must be cleared first" : "Queue a proposal draft — it goes to the Approval Center, never submitted automatically"}>
          {o.complianceStatus === "cleared" ? "Draft proposal" : "Draft proposal (compliance not cleared)"}
        </ActionButton>
        <ActionButton action="opportunity_update" input={{ id: o.id, saved: !o.saved }}>{o.saved ? "Unsave" : "Save"}</ActionButton>
        {o.status !== "dismissed" && <ActionButton action="opportunity_update" input={{ id: o.id, status: "dismissed" }}>Dismiss</ActionButton>}
      </div>
      {o.complianceStatus === "needs_review" && (
        <div className="rounded-lg border border-pw-amber/40 bg-pw-amber/5 p-3">
          <div className="text-[12px] font-semibold text-pw-amber">Human compliance review</div>
          <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} className={cx(input, "mt-2")} placeholder="Review note (required) — e.g. client confirmed AI-assisted work is acceptable" />
          <div className="mt-2 flex gap-2">
            <button disabled={busy || note.length < 5} className={cx(btn.base, btn.success)} onClick={() => run("compliance_override", { id: o.id, status: "cleared", note })}>Clear</button>
            <button disabled={busy || note.length < 5} className={cx(btn.base, btn.danger)} onClick={() => run("compliance_override", { id: o.id, status: "blocked", note })}>Block</button>
          </div>
          {error && <div className="mt-1 text-[11px] text-pw-red">{error}</div>}
        </div>
      )}
    </div>
  );
}

function ImportForm({ categories }: { categories: Record<string, string> }) {
  const { run, busy, error } = useAct();
  const [f, setF] = useState({ marketplace: "upwork", title: "", category: "website_development", budgetUsd: "", estHours: "", description: "", reqs: "", listingUrl: "", skills: "", paymentVerified: false, rating: "", hires: "" });
  const [msg, setMsg] = useState("");
  const set = (k: string, v: string | boolean) => setF((x) => ({ ...x, [k]: v }));
  return (
    <form
      className="grid gap-2 sm:grid-cols-2"
      onSubmit={async (e) => {
        e.preventDefault();
        const r = await run<{ score: ScoreBreakdown }>("import_opportunity", {
          marketplace: f.marketplace, title: f.title, category: f.category, budgetUsd: Number(f.budgetUsd), estHours: Number(f.estHours), description: f.description,
          clientRequirements: f.reqs.split("\n").map((x) => x.trim()).filter(Boolean), listingUrl: f.listingUrl, skills: f.skills.split(",").map((x) => x.trim()).filter(Boolean),
          clientSignals: { paymentVerified: f.paymentVerified, ...(f.rating && { rating: Number(f.rating) }), ...(f.hires && { hires: Number(f.hires) }) },
        });
        if (r) { setMsg(`Imported — score ${r.score.total}/100${r.score.gate ? ` (${r.score.gate})` : ""}`); setF((x) => ({ ...x, title: "", description: "", reqs: "", listingUrl: "", budgetUsd: "", estHours: "" })); }
      }}
    >
      <select aria-label="Marketplace" className={input} value={f.marketplace} onChange={(e) => set("marketplace", e.target.value)}>
        {Object.entries(MKT).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
      </select>
      <select aria-label="Category" className={input} value={f.category} onChange={(e) => set("category", e.target.value)}>
        {Object.entries(categories).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
      </select>
      <input required className={cx(input, "sm:col-span-2")} placeholder="Listing title" value={f.title} onChange={(e) => set("title", e.target.value)} />
      <input required type="number" min="0" step="any" className={input} placeholder="Budget (USD)" value={f.budgetUsd} onChange={(e) => set("budgetUsd", e.target.value)} />
      <input required type="number" min="0.5" step="any" className={input} placeholder="Estimated hours" value={f.estHours} onChange={(e) => set("estHours", e.target.value)} />
      <textarea className={cx(input, "sm:col-span-2")} rows={3} placeholder="Description (pasted from the listing)" value={f.description} onChange={(e) => set("description", e.target.value)} />
      <textarea className={cx(input, "sm:col-span-2")} rows={3} placeholder="Client requirements — one per line" value={f.reqs} onChange={(e) => set("reqs", e.target.value)} />
      <input className={input} placeholder="Required skills, comma separated" value={f.skills} onChange={(e) => set("skills", e.target.value)} />
      <input className={input} placeholder="Original listing URL" value={f.listingUrl} onChange={(e) => set("listingUrl", e.target.value)} />
      <input type="number" min="0" max="5" step="0.1" className={input} placeholder="Client rating (optional)" value={f.rating} onChange={(e) => set("rating", e.target.value)} />
      <input type="number" min="0" className={input} placeholder="Client past hires (optional)" value={f.hires} onChange={(e) => set("hires", e.target.value)} />
      <label className="flex items-center gap-2 text-[12.5px] sm:col-span-2"><input type="checkbox" checked={f.paymentVerified} onChange={(e) => set("paymentVerified", e.target.checked)} />Client payment method verified (as shown on the listing)</label>
      <div className="flex items-center gap-3 sm:col-span-2">
        <button disabled={busy} className={cx(btn.base, btn.primary)}>{busy ? "Importing…" : "Import & score"}</button>
        {msg && <span className="text-[12px] text-pw-emerald">{msg}</span>}
        {error && <span className="text-[12px] text-pw-red">{error}</span>}
      </div>
    </form>
  );
}

export function RadarClient({ opps, agents, categories, initialId }: { opps: Opp[]; agents: Record<string, string>; categories: Record<string, string>; initialId?: string }) {
  const cats = Object.keys(categories) as OpportunityCategory[];
  const [q, setQ] = useState("");
  const [mkt, setMkt] = useState("");
  const [cat, setCat] = useState("");
  const [comp, setComp] = useState("");
  const [min, setMin] = useState(0);
  const [savedOnly, setSavedOnly] = useState(false);
  const [showDismissed, setShowDismissed] = useState(false);
  const [sel, setSel] = useState<string | undefined>(initialId ?? opps[0]?.id);
  const list = useMemo(
    () =>
      opps.filter(
        (o) =>
          (!q || `${o.title} ${o.description} ${o.skills.join(" ")} ${o.clientRequirements.join(" ")}`.toLowerCase().includes(q.toLowerCase())) &&
          (!mkt || o.marketplace === mkt) && (!cat || o.category === cat) && (!comp || o.complianceStatus === comp) &&
          o.score.total >= min && (!savedOnly || o.saved) && (showDismissed || o.status !== "dismissed"),
      ),
    [opps, q, mkt, cat, comp, min, savedOnly, showDismissed],
  );
  const selected = opps.find((o) => o.id === sel);
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1fr_400px]">
        <div className="space-y-4">
          <Panel title="Radar" action={<span className="flex gap-2 text-[10.5px] text-pw-muted"><span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-pw-emerald" />Cleared</span><span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-pw-amber" />Review</span><span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-pw-red" />Blocked</span></span>}>
            {opps.length === 0 ? <Empty title="No opportunities yet">Import a listing below, or load demonstration data from the Command Center.</Empty> : (
              <div className="grid items-center gap-4 md:grid-cols-[1fr_220px]">
                <RadarViz opps={list} cats={cats} selected={sel} onSelect={setSel} />
                <div className="text-[11.5px] text-pw-muted">
                  <p>Distance from center = opportunity score (center = 100). Sector = category. Blocked opportunities sit on the outer ring (score 0).</p>
                  <div className="mt-2 grid grid-cols-2 gap-x-2 gap-y-0.5">{cats.map((c) => <span key={c} className="truncate">· {categories[c]}</span>)}</div>
                </div>
              </div>
            )}
          </Panel>
          <Panel title={`Opportunities (${list.length})`} pad={false}>
            <div className="grid gap-2 border-b border-pw-line p-3 sm:grid-cols-3 lg:grid-cols-6">
              <input className={cx(input, "sm:col-span-3 lg:col-span-2")} placeholder="Search title, skills, requirements…" value={q} onChange={(e) => setQ(e.target.value)} />
              <select aria-label="Filter by marketplace" className={input} value={mkt} onChange={(e) => setMkt(e.target.value)}><option value="">All marketplaces</option>{Object.entries(MKT).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
              <select aria-label="Filter by category" className={input} value={cat} onChange={(e) => setCat(e.target.value)}><option value="">All categories</option>{cats.map((c) => <option key={c} value={c}>{categories[c]}</option>)}</select>
              <select aria-label="Filter by compliance" className={input} value={comp} onChange={(e) => setComp(e.target.value)}><option value="">Any compliance</option><option value="cleared">Cleared</option><option value="needs_review">Needs review</option><option value="blocked">Blocked</option></select>
              <label className="flex items-center gap-2 whitespace-nowrap text-[12px] text-pw-muted">Min score <span className="w-16 shrink-0"><input type="number" min={0} max={100} value={min} onChange={(e) => setMin(Number(e.target.value))} className={input} /></span></label>
              <label className="flex items-center gap-2 text-[12px]"><input type="checkbox" checked={savedOnly} onChange={(e) => setSavedOnly(e.target.checked)} />Saved only</label>
              <label className="flex items-center gap-2 text-[12px]"><input type="checkbox" checked={showDismissed} onChange={(e) => setShowDismissed(e.target.checked)} />Show dismissed</label>
            </div>
            <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Scrollable table">
              <table className="w-full min-w-[640px] text-[12.5px]">
                <thead><tr className="border-b border-pw-line"><th className={th}>Score</th><th className={th}>Opportunity</th><th className={th}>Market</th><th className={th}>Budget</th><th className={th}>Est. profit</th><th className={th}>Compliance</th></tr></thead>
                <tbody>
                  {list.map((o) => (
                    <tr key={o.id} onClick={() => setSel(o.id)} className={cx("cursor-pointer border-b border-pw-line/50 hover:bg-pw-panel2", o.id === sel && "bg-pw-violet/10")}>
                      <td className={cx(td, "font-display font-semibold tabular-nums", o.score.eligible ? "text-pw-violet-hi" : "text-pw-red")}>{o.score.total}</td>
                      <td className={td}><div className="font-medium">{o.title}</div><div className="text-[11px] text-pw-muted">{categories[o.category]}{o.saved ? " · saved" : ""}{o.status === "dismissed" ? " · dismissed" : ""}</div></td>
                      <td className={td}>{MKT[o.marketplace]}</td>
                      <td className={cx(td, "tabular-nums")}>{usd(o.budgetUsd)}</td>
                      <td className={cx(td, "tabular-nums", o.score.profit.profitUsd > 0 ? "text-pw-emerald" : "text-pw-red")}>{usd(o.score.profit.profitUsd)}</td>
                      <td className={td}><Tag tone={COMPLIANCE_TONE[o.complianceStatus]}>{o.complianceStatus.replace("_", " ")}</Tag></td>
                    </tr>
                  ))}
                  {list.length === 0 && <tr><td colSpan={6} className="px-3 py-6 text-center text-pw-muted">No opportunities match these filters.</td></tr>}
                </tbody>
              </table>
            </div>
          </Panel>
        </div>
        <Panel title="Opportunity detail" className="xl:sticky xl:top-20 xl:self-start">
          {selected ? <Detail key={selected.id} o={selected} agents={agents} /> : <div className="text-[12.5px] text-pw-muted">Select an opportunity on the radar or in the table.</div>}
        </Panel>
      </div>
      <Panel title="Manual import — authorized path" action={<Tag tone="cyan">No scraping</Tag>}>
        <p className="mb-3 text-[12px] text-pw-muted">Paste a listing you viewed yourself on the marketplace. PixelSpun never logs in to marketplaces, scrapes, or bypasses CAPTCHAs. The Compliance Officer screens every import before it is scored.</p>
        <ImportForm categories={categories} />
      </Panel>
    </div>
  );
}
