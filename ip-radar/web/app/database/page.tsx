"use client";
import { Eye, EyeOff, FolderPlus, Search } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Btn, Card, ErrorNote, inputCls, Loading, Page, ScoreBar, StatusBadge, StoryLink, Table, Tag } from "@/components/ui";
import { api, fmtMoney, fmtYear, useApi } from "@/lib/api";
import { useEvents } from "@/lib/events";
import type { Story } from "@/lib/types";

type ListResp = { total: number; page: number; page_size: number; items: Story[]; presets: Record<string, string>; categories: string[] };
type Collections = { items: { id: number; name: string; story_ids: number[]; count: number }[] };

export default function Database() {
  const [q, setQ] = useState("");
  const [qd, setQd] = useState("");
  const [status, setStatus] = useState<string[]>([]);
  const [category, setCategory] = useState("");
  const [preset, setPreset] = useState("");
  const [minScore, setMinScore] = useState("");
  const [maxCost, setMaxCost] = useState("");
  const [yearFrom, setYearFrom] = useState("");
  const [yearTo, setYearTo] = useState("");
  const [watch, setWatch] = useState(false);
  const [collection, setCollection] = useState("");
  const [sort, setSort] = useState("overall_score");
  const [order, setOrder] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);
  const [sel, setSel] = useState<Set<number>>(new Set());
  const [newCol, setNewCol] = useState("");
  const { toast } = useEvents();

  useEffect(() => {
    const t = setTimeout(() => setQd(q), 300);
    return () => clearTimeout(t);
  }, [q]);
  useEffect(() => setPage(1), [qd, status, category, preset, minScore, maxCost, yearFrom, yearTo, watch, collection, sort, order]);

  const path = useMemo(() => {
    const p = new URLSearchParams();
    if (qd) p.set("q", qd);
    if (status.length) p.set("status", status.join(","));
    if (category) p.set("category", category);
    if (preset) p.set("preset", preset);
    if (minScore) p.set("min_score", minScore);
    if (maxCost) p.set("max_cost", maxCost);
    if (yearFrom) p.set("year_from", yearFrom);
    if (yearTo) p.set("year_to", yearTo);
    if (watch) p.set("watchlist", "true");
    if (collection) p.set("collection_id", collection);
    p.set("sort", sort);
    p.set("order", order);
    p.set("page", String(page));
    p.set("page_size", "50");
    return "/api/stories?" + p.toString();
  }, [qd, status, category, preset, minScore, maxCost, yearFrom, yearTo, watch, collection, sort, order, page]);

  const { data, error, loading, reload } = useApi<ListResp>(path);
  const cols = useApi<Collections>("/api/collections");
  const pages = data ? Math.max(1, Math.ceil(data.total / data.page_size)) : 1;

  const sortBy = (k: string) => {
    if (sort === k) setOrder(order === "desc" ? "asc" : "desc");
    else {
      setSort(k);
      setOrder(k === "title" || k === "est_production_cost" ? "asc" : "desc");
    }
  };
  const Th = ({ k, children }: { k: string; children: React.ReactNode }) => (
    <th className="cursor-pointer select-none hover:text-ink" onClick={() => sortBy(k)}>
      {children} {sort === k && !preset ? (order === "desc" ? "↓" : "↑") : ""}
    </th>
  );

  return (
    <Page title="IP Database" subtitle={`${data?.total ?? "…"} stories with provenance. Filter, sort, save collections, and open any record for its full research file.`}>
      <ErrorNote error={error} />
      <Card className="mb-3">
        <div className="mb-3 flex flex-wrap gap-1.5">
          <button onClick={() => setPreset("")} className={`rounded-md border px-2 py-1 text-[12px] ${!preset ? "border-radar/60 bg-radar/10 text-radar" : "border-line text-ink-2"}`}>All</button>
          {Object.entries(data?.presets ?? {}).map(([k, v]) => (
            <button key={k} onClick={() => setPreset(preset === k ? "" : k)} className={`rounded-md border px-2 py-1 text-[12px] ${preset === k ? "border-radar/60 bg-radar/10 text-radar" : "border-line text-ink-2 hover:text-ink"}`}>
              {v}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2 md:grid-cols-4 xl:grid-cols-8">
          <div className="relative col-span-2">
            <Search size={14} className="absolute top-2.5 left-2.5 text-ink-3" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Title, author or synopsis" className={inputCls + " w-full pl-8"} />
          </div>
          <select value={category} onChange={(e) => setCategory(e.target.value)} className={inputCls}>
            <option value="">All categories</option>
            {(data?.categories ?? []).map((c) => <option key={c}>{c}</option>)}
          </select>
          <input value={minScore} onChange={(e) => setMinScore(e.target.value)} placeholder="Min score" type="number" className={inputCls} />
          <input value={maxCost} onChange={(e) => setMaxCost(e.target.value)} placeholder="Max season cost $" type="number" className={inputCls} />
          <input value={yearFrom} onChange={(e) => setYearFrom(e.target.value)} placeholder="Published from" type="number" className={inputCls} />
          <input value={yearTo} onChange={(e) => setYearTo(e.target.value)} placeholder="Published to" type="number" className={inputCls} />
          <select value={collection} onChange={(e) => setCollection(e.target.value)} className={inputCls}>
            <option value="">No collection filter</option>
            {(cols.data?.items ?? []).map((c) => <option key={c.id} value={c.id}>{c.name} ({c.count})</option>)}
          </select>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {(["GREEN", "YELLOW", "RED", "GREY"] as const).map((s) => (
            <button key={s} onClick={() => setStatus((x) => (x.includes(s) ? x.filter((y) => y !== s) : [...x, s]))} className={`rounded-md border px-1 py-0.5 ${status.includes(s) ? "border-ink-2" : "border-transparent opacity-70"}`} aria-pressed={status.includes(s)}>
              <StatusBadge status={s} compact />
            </button>
          ))}
          <label className="ml-2 flex items-center gap-1.5 text-[12px] text-ink-2">
            <input type="checkbox" checked={watch} onChange={(e) => setWatch(e.target.checked)} /> Watchlist only
          </label>
          <div className="ml-auto flex items-center gap-2">
            {sel.size > 0 && <span className="text-[12px] text-ink-2">{sel.size} selected</span>}
            <input value={newCol} onChange={(e) => setNewCol(e.target.value)} placeholder="New collection name" className={inputCls + " w-48"} />
            <Btn
              size="sm" icon={<FolderPlus size={13} />} disabled={!newCol.trim()}
              onClick={async () => {
                await api.post("/api/collections", { name: newCol.trim(), story_ids: [...sel] });
                setNewCol("");
                cols.reload();
              }}
              success="Collection saved"
            >
              Save {sel.size ? "selection" : "empty"}
            </Btn>
            {sel.size > 0 && (cols.data?.items.length ?? 0) > 0 && (
              <select
                className={inputCls}
                value=""
                onChange={async (e) => {
                  try {
                    await api.post(`/api/collections/${e.target.value}/add`, { story_ids: [...sel] });
                    toast("ok", "Added to collection");
                    cols.reload();
                  } catch (err) {
                    toast("error", (err as Error).message);
                  }
                }}
              >
                <option value="">Add to…</option>
                {cols.data!.items.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            )}
          </div>
        </div>
      </Card>

      <Card pad={false}>
        {loading && !data ? <Loading /> : (
          <Table>
            <thead>
              <tr>
                <th className="w-8">
                  <input type="checkbox" aria-label="Select all on page" checked={!!data?.items.length && data.items.every((s) => sel.has(s.id))}
                    onChange={(e) => setSel(e.target.checked ? new Set([...sel, ...(data?.items ?? []).map((s) => s.id)]) : new Set())} />
                </th>
                <Th k="title">Story</Th>
                <Th k="copyright_status">Copyright</Th>
                <Th k="overall_score">Score</Th>
                <Th k="original_pub_year">Published</Th>
                <th>Categories</th>
                <th>Audience</th>
                <Th k="franchise_potential">Franchise</Th>
                <Th k="merch_potential">Merch</Th>
                <Th k="est_production_cost">Season cost</Th>
                <th>Stage</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {data?.items.map((s) => (
                <tr key={s.id}>
                  <td>
                    <input type="checkbox" aria-label={`Select ${s.title}`} checked={sel.has(s.id)}
                      onChange={(e) => { const n = new Set(sel); if (e.target.checked) n.add(s.id); else n.delete(s.id); setSel(n); }} />
                  </td>
                  <td className="max-w-[300px]">
                    <StoryLink id={s.id} title={s.title} demo={s.is_demo} />
                    <div className="truncate text-[11px] text-ink-3">{s.author ?? "Unknown author"}{s.author_death ? ` (d. ${fmtYear(s.author_death)})` : ""}</div>
                  </td>
                  <td><StatusBadge status={s.copyright_status} confidence={s.copyright_confidence} compact /></td>
                  <td><ScoreBar value={s.overall_score} provisional={s.score_provisional} /></td>
                  <td className="tabular">{fmtYear(s.pub_year)}</td>
                  <td className="max-w-[200px]"><div className="flex flex-wrap gap-1">{s.categories.slice(0, 2).map((c) => <Tag key={c}>{c}</Tag>)}</div></td>
                  <td className="text-[12px] text-ink-2">{s.audiences.join(", ")}</td>
                  <td className="tabular">{s.franchise_potential ?? "—"}</td>
                  <td className="tabular">{s.merch_potential ?? "—"}</td>
                  <td className="tabular">{fmtMoney(s.est_production_cost)}</td>
                  <td className="text-[11px] text-ink-2">{s.pipeline_stage.replaceAll("_", " ").toLowerCase()}</td>
                  <td>
                    <button
                      title={s.watchlist ? "Remove from watchlist" : "Add to watchlist"}
                      onClick={async () => { await api.post(`/api/stories/${s.id}/actions/watchlist`); reload(); }}
                      className={s.watchlist ? "text-radar" : "text-ink-3 hover:text-ink"}
                    >
                      {s.watchlist ? <Eye size={15} /> : <EyeOff size={15} />}
                    </button>
                  </td>
                </tr>
              ))}
              {data && data.items.length === 0 && (
                <tr><td colSpan={12} className="py-8 text-center text-ink-2">No stories match these filters.</td></tr>
              )}
            </tbody>
          </Table>
        )}
        <div className="flex items-center justify-between border-t border-line px-4 py-2 text-[12px] text-ink-2">
          <span>{data?.total ?? 0} results · page {page} of {pages}</span>
          <div className="flex gap-2">
            <Btn size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Btn>
            <Btn size="sm" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</Btn>
          </div>
        </div>
      </Card>
    </Page>
  );
}
