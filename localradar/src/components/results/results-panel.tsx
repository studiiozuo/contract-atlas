"use client";
import { useEffect, useRef } from "react";
import { ArrowUpDown, Briefcase, Inbox, Radar } from "lucide-react";
import { useShallow } from "zustand/react/shallow";
import { set, setUI, useStore } from "@/lib/store/store";
import { useVisibleRows } from "@/lib/store/selectors";
import type { SortKey } from "@/lib/types";
import { NativeSelect } from "../ui/input";
import { Switch } from "../ui/switch";
import { Badge } from "../ui/badge";
import { BusinessCard } from "./business-card";
import { DetailPanel } from "./detail-panel";
import { AnimatePresence, motion } from "motion/react";

export function ResultsPanel() {
  const { query, sort, selectedId, hoveredId, detailOpen, refs, scan, total, pixelspun, campaigns, activeCampaignId, loadCardPhotos, mode } = useStore(
    useShallow((s) => ({
      query: s.query,
      sort: s.sort,
      selectedId: s.selectedId,
      hoveredId: s.hoveredId,
      detailOpen: s.detailOpen,
      refs: s.refs,
      scan: s.scan,
      total: s.businesses.length,
      pixelspun: s.pixelspun,
      campaigns: s.campaigns,
      activeCampaignId: s.activeCampaignId,
      loadCardPhotos: s.loadCardPhotos,
      mode: s.mode,
    })),
  );
  const rows = useVisibleRows(query);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!selectedId || detailOpen) return;
    document.getElementById(`card-${selectedId}`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [selectedId, detailOpen]);

  const selected = selectedId ? rows.find((r) => r.id === selectedId) : undefined;

  return (
    <div className="relative flex h-full flex-col" data-testid="results-panel">
      <AnimatePresence initial={false}>
        {detailOpen && selected ? (
          <motion.div key="detail" initial={{ x: 40, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: 40, opacity: 0 }} transition={{ duration: 0.18 }} className="absolute inset-0 z-10 bg-bg">
            <DetailPanel b={selected} />
          </motion.div>
        ) : null}
      </AnimatePresence>
      <div className="border-b border-line px-3 py-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-[13px] font-semibold">
            Businesses{" "}
            <span className="tabular font-normal text-muted" data-testid="results-count">
              {rows.length}
              {rows.length !== total && ` of ${total}`}
            </span>
          </h2>
          <label className="flex items-center gap-1.5 text-[11.5px] text-muted">
            <ArrowUpDown className="size-3.5" />
            <span className="sr-only">Sort by</span>
            <NativeSelect value={sort} onChange={(e) => set({ sort: e.target.value as SortKey })} className="h-7 w-auto py-0 text-[12px]" aria-label="Sort results" data-testid="sort-select">
              <option value="distance">Distance</option>
              <option value="priority">Priority score</option>
              <option value="rating">Rating</option>
              <option value="reviews">Review count</option>
              <option value="name">Name</option>
            </NativeSelect>
          </label>
        </div>
        <div className="mt-2 flex items-center gap-2 rounded-lg border border-line bg-panel-2 px-2 py-1.5">
          <Briefcase className="size-3.5 text-purple" />
          <span className="text-[12px] font-medium">PixelSpun mode</span>
          <Switch checked={pixelspun} onCheckedChange={(v) => set({ pixelspun: v })} aria-label="PixelSpun opportunity mode" className="ml-auto" />
        </div>
        {pixelspun && (
          <div className="mt-1.5 flex items-center gap-1.5">
            <NativeSelect value={activeCampaignId ?? ""} onChange={(e) => set({ activeCampaignId: e.target.value || null })} className="h-7 text-[12px]" aria-label="Active campaign">
              <option value="">No campaign — general criteria</option>
              {campaigns.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </NativeSelect>
            <button className="shrink-0 text-[11.5px] text-blue hover:underline" onClick={() => setUI({ settingsOpen: true, settingsTab: "campaigns" })}>
              Manage
            </button>
          </div>
        )}
      </div>
      <div ref={listRef} className="scroll-thin flex-1 space-y-1.5 overflow-y-auto p-2" role="list" aria-label="Business results">
        {scan.status === "running" && rows.length === 0 &&
          Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="flex gap-2.5 rounded-xl border border-line bg-panel p-2.5">
              <div className="skeleton size-14 rounded-lg" />
              <div className="flex-1 space-y-2 py-1">
                <div className="skeleton h-3 w-3/4 rounded" />
                <div className="skeleton h-2.5 w-1/2 rounded" />
                <div className="skeleton h-2.5 w-2/3 rounded" />
              </div>
            </div>
          ))}
        {scan.status !== "running" && total === 0 && (
          <div className="grid place-items-center px-6 py-14 text-center text-[13px] text-muted">
            <Radar className="mb-3 size-8 text-radar/70" />
            <p className="font-medium text-fg">No businesses yet</p>
            <p className="mt-1">Pick a location and categories, then press <b>Start scan</b> — or ask COMMANDER in plain English.</p>
            {mode === "demo" && <Badge variant="demo" className="mt-3">Demo mode — synthetic data, no API cost</Badge>}
          </div>
        )}
        {total > 0 && rows.length === 0 && (
          <div className="grid place-items-center px-6 py-10 text-center text-[13px] text-muted">
            <Inbox className="mb-2 size-6" />
            No results match the current filters.
          </div>
        )}
        {rows.map((b) => (
          <BusinessCard
            key={b.id}
            b={b}
            selected={b.id === selectedId}
            hovered={b.id === hoveredId}
            saved={!!refs[b.id]}
            favorite={!!refs[b.id]?.favorite}
            showPhotos={loadCardPhotos}
            onSelect={() => set({ selectedId: b.id, detailOpen: true })}
            onHover={(on) => set({ hoveredId: on ? b.id : null })}
          />
        ))}
      </div>
      {total > 0 && (
        <div className="border-t border-line px-3 py-1.5 text-[10.5px] text-muted">
          {scan.mode === "live" ? "Listing data © Google · retrieved " : "Synthetic demo records · generated "}
          {scan.finishedAt ? new Date(scan.finishedAt).toLocaleTimeString() : "now"}
        </div>
      )}
    </div>
  );
}
