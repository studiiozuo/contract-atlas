"use client";
import { useCallback, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Crosshair, Radar, Square, Expand, Layers, LocateFixed, Minus, PanelLeft, PanelRight, Plus, Satellite, Shrink, Map as MapIcon, ScanSearch, X } from "lucide-react";
import { useShallow } from "zustand/react/shallow";
import { get, set, setUI, useStore } from "@/lib/store/store";
import { useVisibleRows } from "@/lib/store/selectors";
import { haversine, milesToMeters } from "@/lib/geo";
import { getCategory } from "@/lib/categories";
import { cancelScan, requestScan, searchThisArea } from "@/lib/agents/orchestrator";
import type { LatLng } from "@/lib/types";
import { Button } from "../ui/button";
import { Tip } from "../ui/tooltip";
import { GoogleMapView } from "./google-map-view";
import { SchematicMap } from "./schematic-map";
import { CommandBar } from "./command-bar";
import { ScanHud } from "./scan-hud";
import { SelectedPreview } from "./selected-preview";
import { useIsDesktop } from "../use-media";
import { cn } from "@/lib/utils";

const MAPS_KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY ?? "";

export function MapArea() {
  const query = useStore((s) => s.query);
  const rows = useVisibleRows(query);
  const [failed, setFailed] = useState(false);
  const [clickAt, setClickAt] = useState<{ ll: LatLng; x: number; y: number } | null>(null);
  const onMapClick = useCallback((ll: LatLng, pt: { x: number; y: number }) => {
    set({ selectedId: null });
    setClickAt({ ll, ...pt });
  }, []);
  const onFail = useCallback(() => setFailed(true), []);
  const useGoogle = !!MAPS_KEY && !failed;

  return (
    <div id="lr-map-host" className="absolute inset-0 overflow-hidden" data-testid="map-host" data-map-engine={useGoogle ? "google" : "schematic"}>
      {useGoogle ? <GoogleMapView apiKey={MAPS_KEY} rows={rows} onMapClick={onMapClick} onFail={onFail} /> : <SchematicMap rows={rows} onMapClick={onMapClick} />}
      {failed && (
        <div className="absolute left-1/2 top-16 z-20 -translate-x-1/2 rounded-lg border border-amber/40 bg-panel px-3 py-2 text-xs text-amber shadow">
          Google Maps failed to load (check the browser key&apos;s API and referrer restrictions). Showing the schematic map.
        </div>
      )}
      <CommandBar />
      <ScanHud />
      <MapControls google={useGoogle} />
      <SearchAreaButton />
      <Legend />
      <SelectedPreview />
      <MobileScanButton />
      <AnimatePresence>
        {clickAt && (
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            className="absolute z-20 flex -translate-x-1/2 items-center gap-1 rounded-lg border border-line bg-panel p-1 shadow-xl"
            style={{ left: clickAt.x, top: clickAt.y + 12 }}
          >
            <Button
              size="sm"
              onClick={() => {
                set((s) => ({ params: { ...s.params, center: clickAt.ll, locationLabel: `Pin ${clickAt.ll.lat.toFixed(4)}, ${clickAt.ll.lng.toFixed(4)}` } }));
                setClickAt(null);
              }}
              data-testid="set-center-here"
            >
              <Crosshair /> Set search center here
            </Button>
            <Button size="icon-sm" variant="ghost" onClick={() => setClickAt(null)} aria-label="Dismiss">
              <X />
            </Button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function MapControls({ google }: { google: boolean }) {
  const { ui } = useStore(useShallow((s) => ({ ui: s.ui })));
  const desktop = useIsDesktop();
  const btn = "grid size-8 place-items-center rounded-lg border border-line bg-panel/90 text-fg shadow backdrop-blur hover:bg-panel-2 [&_svg]:size-4";
  return (
    <div className="absolute right-2.5 top-16 z-10 flex flex-col gap-1.5 lg:top-2.5">
      {desktop && !ui.fullscreen && (
        <>
          <Tip content="Toggle filters ([)" side="left">
            <button className={btn} onClick={() => setUI({ leftOpen: !ui.leftOpen })} aria-label="Toggle filter panel">
              <PanelLeft />
            </button>
          </Tip>
          <Tip content="Toggle results (])" side="left">
            <button className={btn} onClick={() => setUI({ rightOpen: !ui.rightOpen })} aria-label="Toggle results panel">
              <PanelRight />
            </button>
          </Tip>
        </>
      )}
      <Tip content={ui.fullscreen ? "Exit full-screen map (F)" : "Full-screen map (F)"} side="left">
        <button className={btn} onClick={() => setUI({ fullscreen: !ui.fullscreen })} aria-label="Toggle full-screen map" data-testid="fullscreen-toggle">
          {ui.fullscreen ? <Shrink /> : <Expand />}
        </button>
      </Tip>
      <Tip content={google ? (ui.mapType === "roadmap" ? "Satellite view (M)" : "Map view (M)") : "Satellite needs a Google Maps key"} side="left">
        <button className={cn(btn, !google && "opacity-50")} onClick={() => google && setUI({ mapType: ui.mapType === "roadmap" ? "satellite" : "roadmap" })} aria-label="Toggle map type" aria-disabled={!google}>
          {ui.mapType === "roadmap" ? <Satellite /> : <MapIcon />}
        </button>
      </Tip>
      <div className="mt-1 flex flex-col overflow-hidden rounded-lg border border-line bg-panel/90 shadow">
        <button className="grid size-8 place-items-center hover:bg-panel-2" onClick={() => window.dispatchEvent(new CustomEvent("lr-zoom", { detail: 1 }))} aria-label="Zoom in" data-testid="zoom-in">
          <Plus className="size-4" />
        </button>
        <button className="grid size-8 place-items-center border-t border-line hover:bg-panel-2" onClick={() => window.dispatchEvent(new CustomEvent("lr-zoom", { detail: -1 }))} aria-label="Zoom out">
          <Minus className="size-4" />
        </button>
      </div>
      <Tip content="Recenter on search origin (C)" side="left">
        <button className={btn} onClick={() => setUI({ recenterNonce: ui.recenterNonce + 1 })} aria-label="Recenter map" data-testid="recenter">
          <LocateFixed />
        </button>
      </Tip>
    </div>
  );
}

function SearchAreaButton() {
  const { mapCenter, center, radius, running, zoom } = useStore(
    useShallow((s) => ({ mapCenter: s.mapCenter, center: s.params.center, radius: s.params.radiusMiles, running: s.scan.status === "running", zoom: s.mapZoom })),
  );
  const moved = haversine(mapCenter, center) > milesToMeters(radius) * 0.35;
  return (
    <AnimatePresence>
      {moved && !running && zoom > 8 && (
        <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} className="absolute left-1/2 top-[68px] z-10 -translate-x-1/2">
          <Button variant="secondary" size="sm" className="rounded-full shadow-lg" onClick={searchThisArea} data-testid="search-this-area">
            <ScanSearch /> Search this area
          </Button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function Legend() {
  const all = useStore((s) => s.businesses);
  const hidden = useStore((s) => s.filters.hiddenCategories);
  const [open, setOpen] = useState(true);
  const counts = new Map<string, number>();
  for (const b of all) if (b.categoryId) counts.set(b.categoryId, (counts.get(b.categoryId) ?? 0) + 1);
  if (!counts.size) return null;
  return (
    <div className="absolute bottom-[4.25rem] left-3 z-10 max-w-[min(18rem,calc(100%-1.5rem))] lg:bottom-3 rounded-xl border border-line bg-panel/90 p-2 text-[11.5px] shadow-lg backdrop-blur" data-testid="legend">
      <button onClick={() => setOpen((o) => !o)} className="flex w-full items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-muted" aria-expanded={open}>
        <Layers className="size-3.5" /> Categories on map
      </button>
      {open && (
        <div className="mt-1.5 flex flex-wrap gap-1">
          {[...counts].map(([id, n]) => {
            const c = getCategory(id);
            const off = hidden.includes(id);
            return (
              <button
                key={id}
                onClick={() => set((s) => ({ filters: { ...s.filters, hiddenCategories: off ? s.filters.hiddenCategories.filter((x) => x !== id) : [...s.filters.hiddenCategories, id] } }))}
                className={cn("flex items-center gap-1 rounded-full border border-line px-1.5 py-0.5", off && "opacity-40")}
                aria-pressed={!off}
                aria-label={`${off ? "Show" : "Hide"} ${c?.label ?? id}`}
              >
                <span className="size-2 rounded-full" style={{ background: c?.color ?? "#94a3b8" }} />
                {c?.label ?? id} <span className="tabular text-muted">{n}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** Small screens: the filter panel lives in another tab, so keep a scan button on the map. */
function MobileScanButton() {
  const desktop = useIsDesktop();
  const scan = useStore((s) => s.scan);
  const selected = useStore((s) => !!s.selectedId);
  if (desktop || selected) return null;
  const running = scan.status === "running";
  return (
    <Button
      size="lg"
      variant={running ? "danger" : "default"}
      className={cn("absolute bottom-4 left-1/2 z-20 -translate-x-1/2 rounded-full px-5 shadow-xl shadow-black/40 transition-none", running && "border border-danger/60 bg-panel hover:bg-panel-2")}
      onClick={() => (running ? cancelScan() : void requestScan(get().params, { origin: "manual" }))}
      data-testid="mobile-scan"
      data-running={running}
    >
      {running ? <Square /> : <Radar />} {running ? `Stop (${scan.tilesDone}/${scan.tilesTotal})` : "Scan this radius"}
    </Button>
  );
}
