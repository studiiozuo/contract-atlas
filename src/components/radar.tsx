"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { createColumnHelper, flexRender, getCoreRowModel, getSortedRowModel, useReactTable, type SortingState } from "@tanstack/react-table";
import { ArrowDown, ArrowUp, ExternalLink } from "lucide-react";
import type { OppRow } from "@/lib/rows";
import { Badge, Btn, ClassBadge, EligBadge, TierBadge, inputCls, cn } from "./ui";
import { date, daysUntil, money, pct, ago } from "@/lib/format";
import { api } from "./client-utils";

const col = createColumnHelper<OppRow>();

export interface RadarFilters {
  q: string;
  buyerType: string;
  branch: string;
  buyer: string;
  category: string;
  state: string;
  minValue: string;
  maxValue: string;
  maxCapital: string;
  naics: string;
  psc: string;
  contractType: string;
  setAside: string;
  deadlineDays: string;
  eligibility: string;
  tier: string;
  confidence: string;
  cls: string;
  hideClosed: boolean;
  hideSample: boolean;
}
const EMPTY: RadarFilters = { q: "", buyerType: "", branch: "", buyer: "", category: "", state: "", minValue: "", maxValue: "", maxCapital: "", naics: "", psc: "", contractType: "", setAside: "", deadlineDays: "", eligibility: "", tier: "", confidence: "", cls: "", hideClosed: true, hideSample: false };

const SORTS: Record<string, SortingState> = {
  "Highest opportunity score": [{ id: "score", desc: true }],
  "Highest estimated profit": [{ id: "profit", desc: true }],
  "Lowest working capital": [{ id: "peakWC", desc: false }],
  "Highest capital efficiency": [{ id: "capitalEfficiency", desc: true }],
  "Closest deadline": [{ id: "deadline", desc: false }],
  "Best capability alignment": [{ id: "capabilityRatio", desc: true }],
  "Newest opportunity": [{ id: "discoveredAt", desc: true }],
  "Highest contract value": [{ id: "publishedValue", desc: true }],
};

function matches(r: OppRow, f: RadarFilters) {
  const q = f.q.toLowerCase();
  if (q && !`${r.title} ${r.buyer} ${r.solicitationNumber ?? ""} ${r.naics ?? ""} ${r.category}`.toLowerCase().includes(q)) return false;
  if (f.buyerType && r.buyerType !== f.buyerType) return false;
  if (f.branch && r.militaryBranch !== f.branch) return false;
  if (f.buyer && !r.buyer.toLowerCase().includes(f.buyer.toLowerCase())) return false;
  if (f.category && !r.category.toLowerCase().includes(f.category.toLowerCase())) return false;
  if (f.state && r.state !== f.state.toUpperCase()) return false;
  if (f.minValue && (r.publishedValue ?? 0) < Number(f.minValue)) return false;
  if (f.maxValue && (r.publishedValue ?? 0) > Number(f.maxValue)) return false;
  if (f.maxCapital && r.peakWC > Number(f.maxCapital)) return false;
  if (f.naics && !(r.naics ?? "").startsWith(f.naics)) return false;
  if (f.psc && !(r.psc ?? "").startsWith(f.psc.toUpperCase())) return false;
  if (f.contractType && !(r.contractType ?? "").toLowerCase().includes(f.contractType.toLowerCase())) return false;
  if (f.setAside === "none" && r.setAside) return false;
  if (f.setAside && f.setAside !== "none" && r.setAside !== f.setAside) return false;
  if (f.deadlineDays) {
    const d = daysUntil(r.deadline);
    if (d === null || d < 0 || d > Number(f.deadlineDays)) return false;
  }
  if (f.eligibility && r.eligibility !== f.eligibility) return false;
  if (f.tier && r.tier !== f.tier) return false;
  if (f.confidence && r.confidenceLabel !== f.confidence) return false;
  if (f.cls && r.verificationClass !== f.cls) return false;
  if (f.hideClosed && (r.status === "closed" || r.status === "cancelled")) return false;
  if (f.hideSample && r.isSample) return false;
  return true;
}

export function Radar({ rows, preset, initialQuery }: { rows: OppRow[]; preset?: Partial<RadarFilters>; initialQuery?: string }) {
  const router = useRouter();
  const [f, setF] = useState<RadarFilters>({ ...EMPTY, ...preset, q: initialQuery ?? "" });
  const [sorting, setSorting] = useState<SortingState>(SORTS["Highest opportunity score"]);
  const [selected, setSelected] = useState<string[]>([]);
  const [saved, setSaved] = useState<{ id: string; name: string; query: Record<string, unknown> }[]>([]);
  const [showMore, setShowMore] = useState(false);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    api<typeof saved>("/api/saved-searches").then(setSaved).catch(() => {});
  }, []);

  const data = useMemo(() => rows.filter((r) => matches(r, f)), [rows, f]);
  const set = (k: keyof RadarFilters) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  const act = async (fn: () => Promise<unknown>, done: string) => {
    try {
      setMsg("Working…");
      await fn();
      setMsg(done);
      router.refresh();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
    }
  };

  const columns = useMemo(
    () => [
      col.display({
        id: "sel",
        header: "",
        cell: ({ row }) => (
          <input type="checkbox" aria-label="Select for comparison" checked={selected.includes(row.original.id)} onChange={(e) => setSelected((s) => (e.target.checked ? [...s, row.original.id].slice(-4) : s.filter((x) => x !== row.original.id)))} />
        ),
      }),
      col.accessor("score", { header: "Score", cell: (c) => <TierBadge tier={c.row.original.tier} score={c.getValue()} /> }),
      col.accessor("confidence", { header: "Conf.", cell: (c) => <Badge tone={c.row.original.confidenceLabel === "High" ? "pos" : c.row.original.confidenceLabel === "Medium" ? "warn" : "neutral"}>{c.row.original.confidenceLabel}</Badge> }),
      col.accessor("title", {
        header: "Contract",
        cell: (c) => (
          <div className="min-w-[240px] max-w-[360px]">
            <Link href={`/opportunities/${c.row.original.id}`} className="line-clamp-1 font-medium hover:text-accent">{c.getValue()}</Link>
            <div className="flex items-center gap-1 text-[10.5px] text-muted">
              <ClassBadge value={c.row.original.verificationClass} sample={c.row.original.isSample} />
              {c.row.original.solicitationNumber && <span>{c.row.original.solicitationNumber}</span>}
              {c.row.original.restricted && <Badge tone="neg">restricted</Badge>}
            </div>
          </div>
        ),
      }),
      col.accessor("buyer", { header: "Buyer", cell: (c) => <div className="line-clamp-2 max-w-[180px]">{c.getValue()}{c.row.original.militaryBranch ? <span className="text-muted"> · {c.row.original.militaryBranch}</span> : null}</div> }),
      col.accessor("category", { header: "Category", cell: (c) => <span className="line-clamp-1 max-w-[140px]">{c.getValue()}{c.row.original.naics ? <span className="text-muted"> · {c.row.original.naics}</span> : null}</span> }),
      col.accessor("publishedValue", { header: "Contract value", sortUndefined: "last", cell: (c) => <span className="num" title={c.row.original.publishedBasis}>{money(c.getValue(), true)}</span> }),
      col.accessor("revenue", { header: "Est. revenue", cell: (c) => <span className="num">{money(c.getValue(), true)}</span> }),
      col.accessor("profit", { header: "Est. profit", sortUndefined: "last", cell: (c) => <span className={cn("num", c.getValue() === null ? "text-muted" : c.getValue()! >= 0 ? "text-pos" : "text-neg")}>{money(c.getValue(), true)}{!c.row.original.quoteVerified && c.row.original.revenue > 0 ? <span title="No verified supplier quote" className="text-warn">*</span> : null}</span> }),
      col.accessor("peakWC", { header: "Working capital", cell: (c) => <span className="num">{money(c.getValue(), true)}</span> }),
      col.accessor("capitalEfficiency", { header: "Cap. eff.", sortUndefined: "last", cell: (c) => <span className="num">{pct(c.getValue())}</span> }),
      col.accessor("eligibility", { header: "Eligibility", cell: (c) => <EligBadge value={c.getValue()} /> }),
      col.accessor("deadline", {
        header: "Deadline",
        sortUndefined: "last",
        cell: (c) => {
          const d = daysUntil(c.getValue());
          return <span suppressHydrationWarning className={cn("whitespace-nowrap", d !== null && d >= 0 && d <= 7 && "text-warn", d !== null && d < 0 && "text-muted line-through")}>{date(c.getValue())}{d !== null && d >= 0 ? <span suppressHydrationWarning className="text-muted"> ({d}d)</span> : null}</span>;
        },
      }),
      col.accessor("competition", { header: "Competition", cell: (c) => <Badge tone={c.getValue() === "low" ? "pos" : c.getValue() === "high" ? "neg" : c.getValue() === "medium" ? "warn" : "neutral"}>{c.getValue()}</Badge> }),
      col.accessor("source", {
        header: "Source",
        cell: (c) =>
          c.row.original.sourceUrl ? (
            <a href={c.row.original.sourceUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-accent">
              {c.getValue()} <ExternalLink size={10} />
            </a>
          ) : (
            <span className="text-muted">{c.getValue()}</span>
          ),
      }),
      col.accessor("lastVerifiedAt", { header: "Verified", cell: (c) => <span suppressHydrationWarning className="whitespace-nowrap text-muted">{ago(c.getValue())}</span> }),
      col.accessor("recommendation", { header: "Recommended action", enableSorting: false, cell: (c) => <span className="line-clamp-2 max-w-[220px] text-[11px] text-muted" title={c.row.original.gates.join("\n")}>{c.getValue()}</span> }),
      col.display({
        id: "actions",
        header: "",
        cell: ({ row }) => <RowActions row={row.original} onAct={act} />,
      }),
      // hidden sort keys
      col.accessor("capabilityRatio", { header: "", enableHiding: true }),
      col.accessor("discoveredAt", { header: "", enableHiding: true }),
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [selected],
  );

  const table = useReactTable({
    data,
    columns,
    state: { sorting, columnVisibility: { capabilityRatio: false, discoveredAt: false } },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });

  const sel = (label: string, k: keyof RadarFilters, opts: [string, string][]) => (
    <select value={String(f[k])} onChange={set(k)} className={cn(inputCls, "w-auto")} aria-label={label}>
      <option value="">{label}</option>
      {opts.map(([v, l]) => (
        <option key={v} value={v}>{l}</option>
      ))}
    </select>
  );
  const txt = (label: string, k: keyof RadarFilters, w = "w-24") => <input value={String(f[k])} onChange={set(k)} placeholder={label} className={cn(inputCls, w)} />;
  const sortName = Object.entries(SORTS).find(([, v]) => v[0]?.id === sorting[0]?.id && v[0]?.desc === sorting[0]?.desc)?.[0] ?? "";

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-1.5 rounded-md border border-line bg-panel p-2">
        <input value={f.q} onChange={set("q")} placeholder="Search title, buyer, solicitation #, NAICS" className={cn(inputCls, "w-64")} />
        {!preset?.buyerType && sel("Government level", "buyerType", [["federal", "Federal"], ["defense", "Defense"], ["state", "State"], ["municipal", "Municipal"], ["corporate", "Corporate"], ["international", "International"]])}
        {sel("Score tier", "tier", ["S", "A", "B", "C", "D", "F"].map((t) => [t, `${t} tier`]))}
        {sel("Eligibility", "eligibility", [["eligible", "Eligible"], ["likely_eligible", "Likely eligible"], ["unverified", "Unverified"], ["ineligible", "Ineligible"]])}
        {sel("Confidence", "confidence", [["High", "High"], ["Medium", "Medium"], ["Low", "Low"]])}
        {sel("Class", "cls", [["verified_open", "Verified open"], ["prospect_lead", "Unverified lead"], ["supplier_registration", "Supplier program"], ["predicted", "Prediction"]])}
        {sel("Deadline", "deadlineDays", [["7", "≤ 7 days"], ["14", "≤ 14 days"], ["30", "≤ 30 days"], ["60", "≤ 60 days"]])}
        <Btn variant="ghost" onClick={() => setShowMore(!showMore)}>{showMore ? "Fewer filters" : "More filters"}</Btn>
        <select value={sortName} onChange={(e) => setSorting(SORTS[e.target.value])} className={cn(inputCls, "ml-auto w-auto")} aria-label="Sort">
          {Object.keys(SORTS).map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        {showMore && (
          <div className="flex w-full flex-wrap gap-1.5 border-t border-line pt-2">
            {sel("Military branch", "branch", ["Army", "Navy", "Air Force", "Marine Corps", "Space Force", "DLA", "DISA", "DoD (other)"].map((b) => [b, b]))}
            {txt("Buyer / corporation", "buyer", "w-40")}
            {txt("Industry / category", "category", "w-36")}
            {txt("State (TX)", "state", "w-20")}
            {txt("Min value $", "minValue")}
            {txt("Max value $", "maxValue")}
            {txt("Max capital $", "maxCapital")}
            {txt("NAICS", "naics", "w-20")}
            {txt("PSC", "psc", "w-16")}
            {txt("Contract type", "contractType")}
            {sel("Set-aside", "setAside", [["none", "Full & open"], ["SBA", "Small business"], ["8A", "8(a)"], ["HZC", "HUBZone"], ["SDVOSBC", "SDVOSB"], ["WOSB", "WOSB"], ["EDWOSB", "EDWOSB"]])}
            <label className="flex items-center gap-1 text-xs"><input type="checkbox" checked={f.hideClosed} onChange={(e) => setF({ ...f, hideClosed: e.target.checked })} /> Hide closed</label>
            <label className="flex items-center gap-1 text-xs"><input type="checkbox" checked={f.hideSample} onChange={(e) => setF({ ...f, hideSample: e.target.checked })} /> Hide sample</label>
            <Btn variant="ghost" onClick={() => setF({ ...EMPTY, ...preset })}>Reset</Btn>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="text-muted">{data.length} of {rows.length}</span>
        <select
          className={cn(inputCls, "w-auto")}
          value=""
          onChange={(e) => {
            const s = saved.find((x) => x.id === e.target.value);
            if (s) setF({ ...EMPTY, ...(s.query as Partial<RadarFilters>) });
          }}
          aria-label="Saved searches"
        >
          <option value="">Saved searches ({saved.length})</option>
          {saved.map((s) => (
            <option key={s.id} value={s.id}>{s.name}</option>
          ))}
        </select>
        <Btn
          onClick={() => {
            const name = prompt("Name this search profile");
            if (name) api("/api/saved-searches", "POST", { name, query: f }).then(() => api<typeof saved>("/api/saved-searches").then(setSaved));
          }}
        >
          Save search
        </Btn>
        <Btn disabled={selected.length < 2} onClick={() => router.push(`/compare?ids=${selected.join(",")}`)}>Compare ({selected.length})</Btn>
        {msg && <span className="text-muted">{msg}</span>}
      </div>

      <div className="overflow-x-auto rounded-md border border-line bg-panel">
        <table className="w-full text-xs">
          <thead className="sticky top-0 bg-panel">
            {table.getHeaderGroups().map((hg) => (
              <tr key={hg.id} className="border-b border-line text-left text-[10.5px] uppercase tracking-wide text-muted">
                {hg.headers.map((h) => (
                  <th key={h.id} className="whitespace-nowrap px-2 py-1.5">
                    {h.column.getCanSort() && h.column.id !== "sel" ? (
                      <button className="inline-flex items-center gap-0.5 uppercase hover:text-fg" onClick={h.column.getToggleSortingHandler()}>
                        {flexRender(h.column.columnDef.header, h.getContext())}
                        {h.column.getIsSorted() === "asc" ? <ArrowUp size={10} /> : h.column.getIsSorted() === "desc" ? <ArrowDown size={10} /> : null}
                      </button>
                    ) : (
                      flexRender(h.column.columnDef.header, h.getContext())
                    )}
                  </th>
                ))}
              </tr>
            ))}
          </thead>
          <tbody>
            {table.getRowModel().rows.map((r) => (
              <tr key={r.id} className={cn("border-b border-line/60 align-top hover:bg-panel-2", !r.original.actionable && "opacity-80")}>
                {r.getVisibleCells().map((c) => (
                  <td key={c.id} className="px-2 py-1.5">{flexRender(c.column.columnDef.cell, c.getContext())}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {!data.length && <div className="p-6 text-center text-xs text-muted">No opportunities match. Adjust filters or run a scout agent.</div>}
      </div>
      <p className="text-[10.5px] text-muted">* Profit estimate without a verified supplier quotation. Hover a recommendation to see its gates.</p>
    </div>
  );
}

function RowActions({ row, onAct }: { row: OppRow; onAct: (fn: () => Promise<unknown>, done: string) => void }) {
  const [open, setOpen] = useState(false);
  const item = (label: string, fn: () => void) => (
    <button
      className="block w-full px-2.5 py-1 text-left text-xs hover:bg-panel-2"
      onClick={() => {
        setOpen(false);
        fn();
      }}
    >
      {label}
    </button>
  );
  const run = (agentId: string, task: string, label: string) => onAct(() => api("/api/agents/run", "POST", { agentId, task, input: { opportunityId: row.id }, queue: true }), `${label} queued`);
  return (
    <div className="relative">
      <Btn variant="ghost" onClick={() => setOpen(!open)}>⋯</Btn>
      {open && (
        <div className="absolute right-0 z-10 mt-1 w-52 rounded border border-line bg-panel py-1 shadow-lg" onMouseLeave={() => setOpen(false)}>
          {item("Analyze opportunity", () => run("risk-intel", "analyze", "Analysis"))}
          {item(row.saved ? "Unsave" : "Save opportunity", () => onAct(() => api(`/api/opportunities/${row.id}`, "PATCH", { saved: !row.saved }), "Saved"))}
          {item("Find fulfillment partners", () => run("supplier-intel", "discover", "Supplier discovery"))}
          {item("Create financial model", () => (window.location.href = `/opportunities/${row.id}#financial`))}
          {item("Generate proposal draft", () => run("proposal-architect", "draft", "Proposal draft"))}
          {item("Add to pipeline", () => onAct(() => api(`/api/opportunities/${row.id}`, "PATCH", { pipelineStage: "Initial screening" }), "Added to pipeline"))}
          {row.sourceUrl && item("Open original solicitation", () => window.open(row.sourceUrl, "_blank", "noopener"))}
        </div>
      )}
    </div>
  );
}
