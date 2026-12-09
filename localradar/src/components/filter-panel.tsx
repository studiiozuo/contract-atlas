"use client";
import { useMemo, useState } from "react";
import { Bookmark, Check, ChevronDown, History, Loader2, Plus, Radar, RotateCcw, Square, Tag, Trash2, X } from "lucide-react";
import { useShallow } from "zustand/react/shallow";
import { get, set, useStore } from "@/lib/store/store";
import { CATEGORIES, GROUPS, PRESETS, getCategory } from "@/lib/categories";
import { RADIUS_OPTIONS_MI } from "@/lib/geo";
import { DEFAULT_FILTERS, type Filters } from "@/lib/types";
import { cancelScan, planRequests, requestScan } from "@/lib/agents/orchestrator";
import { useScoredRows } from "@/lib/store/selectors";
import { Button } from "./ui/button";
import { Input, Label } from "./ui/input";
import { Slider } from "./ui/slider";
import { Switch } from "./ui/switch";
import { Segmented } from "./ui/segmented";
import { Badge } from "./ui/badge";
import { Tip } from "./ui/tooltip";
import { LocationSearch } from "./location-search";
import { cn, timeAgo } from "@/lib/utils";

export function FilterPanel() {
  const { params, filters, scan, mode, maxReq } = useStore(
    useShallow((s) => ({ params: s.params, filters: s.filters, scan: s.scan, mode: s.mode, maxReq: s.usage?.limits.maxRequestsPerScan ?? 6 })),
  );
  const setParams = (p: Partial<typeof params>) => set((s) => ({ params: { ...s.params, ...p } }));
  const setFilters = (f: Partial<Filters>) => set((s) => ({ filters: { ...s.filters, ...f } }));
  const reqs = useMemo(() => planRequests(params, maxReq), [params, maxReq]);
  const running = scan.status === "running";

  return (
    <div className="scroll-thin flex h-full flex-col overflow-y-auto" data-testid="filter-panel">
      <Section title="Location">
        <LocationSearch />
        <p className="mt-1 truncate text-[11px] text-muted">
          Origin: <span className="text-fg">{params.locationLabel}</span>
        </p>
      </Section>

      <Section title="Search radius" aside={<span className="tabular text-xs text-radar">{params.radiusMiles} mi</span>}>
        <Slider
          aria-label="Search radius"
          min={0}
          max={RADIUS_OPTIONS_MI.length - 1}
          step={1}
          value={[Math.max(0, RADIUS_OPTIONS_MI.indexOf(params.radiusMiles as (typeof RADIUS_OPTIONS_MI)[number]))]}
          onValueChange={([i]) => setParams({ radiusMiles: RADIUS_OPTIONS_MI[i] })}
        />
        <div className="mt-1.5 grid grid-cols-7 gap-0.5">
          {RADIUS_OPTIONS_MI.map((r) => (
            <button
              key={r}
              onClick={() => setParams({ radiusMiles: r })}
              className={cn("rounded-md py-0.5 text-[11px] tabular", params.radiusMiles === r ? "bg-radar/15 text-radar" : "text-muted hover:text-fg")}
              data-testid={`radius-${r}`}
            >
              {r}
            </button>
          ))}
        </div>
      </Section>

      <Section title="Categories" aside={<span className="text-[11px] text-muted">{params.categoryIds.length + params.customKeywords.length} selected</span>}>
        <div className="mb-2 flex flex-wrap gap-1">
          {PRESETS.map((p) => (
            <button
              key={p.id}
              onClick={() => setParams({ categoryIds: p.categoryIds })}
              className="rounded-full border border-line px-2 py-0.5 text-[11px] text-muted transition hover:border-radar/50 hover:text-fg"
            >
              {p.label}
            </button>
          ))}
        </div>
        <CategoryPicker selected={params.categoryIds} onChange={(ids) => setParams({ categoryIds: ids })} />
        <SelectedChips />
        <CustomKeywords />
        <Subcategories filters={filters} setFilters={setFilters} />
      </Section>

      <div className="sticky bottom-0 z-10 border-y border-line bg-panel/95 p-3 backdrop-blur">
        {running ? (
          <Button variant="danger" className="w-full" size="lg" onClick={cancelScan} data-testid="cancel-scan">
            <Square /> Stop scan ({scan.tilesDone}/{scan.tilesTotal})
          </Button>
        ) : (
          <Button className="w-full" size="lg" onClick={() => void requestScan(get().params, { origin: "manual" })} data-testid="start-scan">
            {scan.status === "planning" ? <Loader2 className="animate-spin" /> : <Radar />} Start scan
          </Button>
        )}
        <p className="mt-1.5 text-center text-[11px] text-muted">
          {reqs.length} request{reqs.length === 1 ? "" : "s"} · {mode === "demo" ? "demo, no API cost" : "billed to your Google key"}
          {reqs.length > maxReq && <span className="text-amber"> · over {maxReq}/scan cap</span>}
        </p>
      </div>

      <Section title="Refine results" aside={<Badge variant="green">no API calls</Badge>}>
        <Field label="Minimum Google rating">
          <Segmented
            ariaLabel="Minimum rating"
            value={String(filters.minRating)}
            onChange={(v) => setFilters({ minRating: Number(v) })}
            options={[
              { value: "0", label: "Any" },
              { value: "3", label: "3+" },
              { value: "3.5", label: "3.5+" },
              { value: "4", label: "4+" },
              { value: "4.5", label: "4.5+" },
            ]}
          />
        </Field>
        <Field label="Minimum reviews">
          <Segmented
            ariaLabel="Minimum reviews"
            value={String(filters.minReviews)}
            onChange={(v) => setFilters({ minReviews: Number(v) })}
            options={[
              { value: "0", label: "Any" },
              { value: "10", label: "10+" },
              { value: "50", label: "50+" },
              { value: "100", label: "100+" },
            ]}
          />
        </Field>
        <Field label="Website">
          <Segmented
            ariaLabel="Website availability"
            value={filters.website}
            onChange={(v) => setFilters({ website: v })}
            options={[
              { value: "any", label: "Any" },
              { value: "listed", label: "Listed" },
              { value: "not_listed", label: "Not listed" },
            ]}
          />
        </Field>
        <Field label="Phone number">
          <Segmented
            ariaLabel="Phone availability"
            value={filters.phone}
            onChange={(v) => setFilters({ phone: v })}
            options={[
              { value: "any", label: "Any" },
              { value: "listed", label: "Listed" },
              { value: "not_listed", label: "Not listed" },
            ]}
          />
        </Field>
        <Field label="Operating status">
          <Segmented
            ariaLabel="Operating status"
            value={filters.status}
            onChange={(v) => setFilters({ status: v })}
            options={[
              { value: "any", label: "Any" },
              { value: "operational", label: "Operating" },
              { value: "closed", label: "Closed" },
            ]}
          />
        </Field>
        <label className="mb-3 flex items-center justify-between text-[12.5px]">
          <span>Open now (per Google hours)</span>
          <Switch checked={filters.openNow} onCheckedChange={(v) => setFilters({ openNow: v })} aria-label="Open now" />
        </label>
        <Field label={`Max distance · ${filters.maxDistanceMiles == null ? "any" : `${filters.maxDistanceMiles} mi`}`}>
          <Slider
            aria-label="Maximum distance"
            min={0.5}
            max={params.radiusMiles}
            step={0.5}
            value={[filters.maxDistanceMiles ?? params.radiusMiles]}
            onValueChange={([v]) => setFilters({ maxDistanceMiles: v >= params.radiusMiles ? null : v })}
          />
        </Field>
        <Field label={`Min priority score · ${filters.minPriority}`}>
          <Slider aria-label="Minimum priority score" min={0} max={100} step={5} value={[filters.minPriority]} onValueChange={([v]) => setFilters({ minPriority: v })} />
        </Field>
        <Button variant="ghost" size="sm" onClick={() => set({ filters: { ...DEFAULT_FILTERS } })} className="text-muted">
          <RotateCcw /> Reset filters
        </Button>
      </Section>

      <SavedSearches />
    </div>
  );
}

function Section({ title, aside, children }: { title: string; aside?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="border-b border-line px-3 py-3">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">{title}</h3>
        {aside}
      </div>
      {children}
    </section>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="mb-3">
      <div className="mb-1 text-[12px] text-muted">{label}</div>
      {children}
    </div>
  );
}

function CategoryPicker({ selected, onChange }: { selected: string[]; onChange: (ids: string[]) => void }) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const list = CATEGORIES.filter((c) => !q || c.label.toLowerCase().includes(q.toLowerCase()) || c.types.some((t) => t.includes(q.toLowerCase())));
  const toggle = (id: string) => onChange(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]);
  return (
    <div className="rounded-lg border border-line bg-panel-2">
      <button onClick={() => setOpen((o) => !o)} className="flex w-full items-center justify-between px-2.5 py-1.5 text-[12.5px]" aria-expanded={open} data-testid="category-toggle">
        <span className="flex items-center gap-1.5">
          <Tag className="size-3.5 text-muted" /> Browse category library
        </span>
        <ChevronDown className={cn("size-3.5 text-muted transition", open && "rotate-180")} />
      </button>
      {open && (
        <div className="border-t border-line p-1.5">
          <Input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search categories…" className="mb-1.5 h-7" aria-label="Search categories" data-testid="category-search" />
          <div className="scroll-thin max-h-64 overflow-y-auto pr-0.5">
            {GROUPS.filter((g) => g.id !== "custom").map((g) => {
              const items = list.filter((c) => c.group === g.id);
              if (!items.length) return null;
              return (
                <div key={g.id} className="mb-1">
                  <div className="flex items-center gap-1.5 px-1 py-1 text-[10.5px] font-semibold uppercase tracking-wider text-muted">
                    <span className="size-1.5 rounded-full" style={{ background: g.color }} />
                    {g.label}
                  </div>
                  {items.map((c) => (
                    <button
                      key={c.id}
                      onClick={() => toggle(c.id)}
                      className="flex w-full items-center gap-2 rounded-md px-1.5 py-1 text-left text-[12.5px] hover:bg-bg-2"
                      role="checkbox"
                      aria-checked={selected.includes(c.id)}
                      data-testid={`cat-${c.id}`}
                    >
                      <span className={cn("grid size-3.5 place-items-center rounded border", selected.includes(c.id) ? "border-radar bg-radar text-black" : "border-line")}>
                        {selected.includes(c.id) && <Check className="size-2.5" strokeWidth={3} />}
                      </span>
                      <span className="flex-1">{c.label}</span>
                      <Tip content={c.method === "type" ? `Official place type: ${c.types.join(", ")}` : `No official place type — scoped text search: “${c.text}”`}>
                        <span className={cn("rounded px-1 text-[9.5px] uppercase", c.method === "type" ? "bg-blue/10 text-blue" : "bg-amber/10 text-amber")}>{c.method === "type" ? "type" : "text"}</span>
                      </Tip>
                    </button>
                  ))}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function SelectedChips() {
  const ids = useStore((s) => s.params.categoryIds);
  const hidden = useStore((s) => s.filters.hiddenCategories);
  const rows = useScoredRows();
  if (!ids.length) return <p className="mt-2 text-[11px] text-amber">No categories selected.</p>;
  return (
    <div className="mt-2 flex flex-wrap gap-1" aria-label="Selected categories (click the dot to hide on map)">
      {ids.map((id) => {
        const c = getCategory(id)!;
        const n = rows.filter((r) => r.categoryId === id).length;
        const isHidden = hidden.includes(id);
        return (
          <span key={id} className={cn("inline-flex items-center gap-1 rounded-full border border-line bg-panel py-0.5 pl-1 pr-1.5 text-[11.5px]", isHidden && "opacity-50")}>
            <Tip content={isHidden ? "Show on map & list" : "Hide on map & list"}>
              <button
                aria-label={`${isHidden ? "Show" : "Hide"} ${c.label}`}
                onClick={() => set((s) => ({ filters: { ...s.filters, hiddenCategories: isHidden ? s.filters.hiddenCategories.filter((x) => x !== id) : [...s.filters.hiddenCategories, id] } }))}
                className="grid size-4 place-items-center"
              >
                <span className="size-2.5 rounded-full ring-2 ring-transparent" style={{ background: isHidden ? "transparent" : c.color, border: `1.5px solid ${c.color}` }} />
              </button>
            </Tip>
            {c.label}
            {n > 0 && <span className="tabular text-muted">{n}</span>}
            <button aria-label={`Remove ${c.label}`} onClick={() => set((s) => ({ params: { ...s.params, categoryIds: s.params.categoryIds.filter((x) => x !== id) } }))} className="text-muted hover:text-fg">
              <X className="size-3" />
            </button>
          </span>
        );
      })}
    </div>
  );
}

function CustomKeywords() {
  const kws = useStore((s) => s.params.customKeywords);
  const [v, setV] = useState("");
  const add = () => {
    const k = v.trim();
    if (k.length < 2) return;
    set((s) => ({ params: { ...s.params, customKeywords: [...new Set([...s.params.customKeywords, k])].slice(0, 4) } }));
    setV("");
  };
  return (
    <div className="mt-2">
      <div className="flex gap-1.5">
        <Input value={v} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()} placeholder="Custom keyword, e.g. taco trucks" className="h-7 text-[12px]" aria-label="Custom keyword" />
        <Button variant="secondary" size="icon-sm" onClick={add} aria-label="Add keyword">
          <Plus />
        </Button>
      </div>
      {kws.length > 0 && (
        <div className="mt-1.5 flex flex-wrap gap-1">
          {kws.map((k) => (
            <Badge key={k} variant="amber">
              “{k}” · text search
              <button aria-label={`Remove ${k}`} onClick={() => set((s) => ({ params: { ...s.params, customKeywords: s.params.customKeywords.filter((x) => x !== k) } }))}>
                <X />
              </button>
            </Badge>
          ))}
        </div>
      )}
    </div>
  );
}

function Subcategories({ filters, setFilters }: { filters: Filters; setFilters: (f: Partial<Filters>) => void }) {
  const ids = useStore((s) => s.params.categoryIds);
  const subs = ids.flatMap((id) => getCategory(id)?.subtypes ?? []);
  if (!subs.length) return null;
  return (
    <div className="mt-3">
      <div className="mb-1 text-[12px] text-muted">Subcategory (filters results)</div>
      <div className="flex flex-wrap gap-1">
        {subs.map((s) => {
          const on = filters.subcategories.includes(s.type);
          return (
            <button
              key={s.type}
              onClick={() => setFilters({ subcategories: on ? filters.subcategories.filter((x) => x !== s.type) : [...filters.subcategories, s.type] })}
              className={cn("rounded-full border px-2 py-0.5 text-[11px]", on ? "border-blue/50 bg-blue/10 text-blue" : "border-line text-muted")}
            >
              {s.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function SavedSearches() {
  const { saved, history } = useStore(useShallow((s) => ({ saved: s.savedSearches, history: s.history })));
  const [name, setName] = useState("");
  const save = () => {
    const s = get();
    const n = name.trim() || `${s.params.locationLabel} · ${s.params.radiusMiles} mi`;
    set({ savedSearches: [{ id: crypto.randomUUID(), name: n, params: s.params, filters: s.filters, at: new Date().toISOString() }, ...s.savedSearches].slice(0, 30) });
    setName("");
  };
  return (
    <Section title="Saved & recent">
      <div className="mb-2 flex gap-1.5">
        <Input value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && save()} placeholder="Name this configuration" className="h-7 text-[12px]" aria-label="Saved search name" />
        <Button variant="secondary" size="sm" onClick={save} data-testid="save-search">
          <Bookmark /> Save
        </Button>
      </div>
      {saved.map((s) => (
        <div key={s.id} className="group flex items-center gap-1.5 rounded-md px-1 py-1 text-[12.5px] hover:bg-panel">
          <Bookmark className="size-3.5 text-blue" />
          <button className="min-w-0 flex-1 truncate text-left" onClick={() => set({ params: s.params, filters: s.filters, mapCenter: s.params.center })}>
            {s.name}
          </button>
          <button aria-label={`Delete ${s.name}`} className="opacity-0 group-hover:opacity-100" onClick={() => set((st) => ({ savedSearches: st.savedSearches.filter((x) => x.id !== s.id) }))}>
            <Trash2 className="size-3.5 text-muted" />
          </button>
        </div>
      ))}
      {history.length > 0 && <Label className="mt-2 block">Recent scans</Label>}
      {history.slice(0, 6).map((h, i) => (
        <button key={i} className="flex w-full items-center gap-1.5 rounded-md px-1 py-1 text-left text-[12px] text-muted hover:bg-panel hover:text-fg" onClick={() => set({ params: h.params, mapCenter: h.params.center })}>
          <History className="size-3.5" />
          <span className="min-w-0 flex-1 truncate">
            {h.label} · {h.params.radiusMiles} mi · {h.results}
          </span>
          {h.mode === "demo" && <span className="text-[9px] text-amber">DEMO</span>}
          <span className="text-[10px]">{timeAgo(h.at)}</span>
        </button>
      ))}
    </Section>
  );
}
