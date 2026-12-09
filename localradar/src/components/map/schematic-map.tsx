"use client";
/**
 * Lightweight vector map used when no Google Maps browser key is configured (demo mode).
 * It draws a Web-Mercator graticule, reference city labels and the same markers/radar as
 * the Google map. It is clearly labelled as a schematic, not a street map.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { get, set, useStore } from "@/lib/store/store";
import type { Row } from "@/lib/store/selectors";
import { getCategory } from "@/lib/categories";
import { metersPerPixel, milesToMeters, zoomForRadius } from "@/lib/geo";
import { GAZETTEER } from "@/lib/gazetteer";
import type { LatLng } from "@/lib/types";
import { MarkerDot } from "./marker-dot";
import { RadarOverlay } from "./radar-overlay";
import { useNow } from "../use-now";

const TILE = 256;
const project = (p: LatLng, z: number) => {
  const ws = TILE * 2 ** z;
  const s = Math.sin((Math.max(-85, Math.min(85, p.lat)) * Math.PI) / 180);
  return { x: ((p.lng + 180) / 360) * ws, y: (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * ws };
};
const unproject = (x: number, y: number, z: number): LatLng => {
  const ws = TILE * 2 ** z;
  const lng = (x / ws) * 360 - 180;
  const n = Math.PI - (2 * Math.PI * y) / ws;
  return { lat: (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n))), lng };
};

function niceStep(raw: number) {
  const p = 10 ** Math.floor(Math.log10(raw));
  const f = raw / p;
  return (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * p;
}

export function SchematicMap({ rows, onMapClick }: { rows: Row[]; onMapClick: (p: LatLng, pt: { x: number; y: number }) => void }) {
  const host = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 800, h: 600 });
  const [view, setView] = useState(() => ({ center: get().mapCenter, zoom: zoomForRadius(get().params.center.lat, milesToMeters(get().params.radiusMiles)) }));
  const params = useStore((s) => s.params);
  const selectedId = useStore((s) => s.selectedId);
  const hoveredId = useStore((s) => s.hoveredId);
  const newIds = useStore((s) => s.newIds);
  const tile = useStore((s) => s.scan.activeTile);
  const recenterNonce = useStore((s) => s.ui.recenterNonce);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ moved: number; pinch?: number } | null>(null);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // New origin / radius / recenter → fit the search circle.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- syncing view to external store changes
    setView({ center: params.center, zoom: zoomForRadius(params.center.lat, milesToMeters(params.radiusMiles), Math.min(size.w, size.h) / 2.4) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.center, params.radiusMiles, recenterNonce]);

  useEffect(() => {
    if (!selectedId) return;
    const b = get().businesses.find((x) => x.id === selectedId);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- pan to the card selected in the list
    if (b) setView((v) => ({ center: b.location, zoom: Math.max(v.zoom, 14) }));
  }, [selectedId]);

  useEffect(() => {
    const t = setTimeout(() => set({ mapCenter: view.center, mapZoom: view.zoom }), 120);
    return () => clearTimeout(t);
  }, [view]);


  const c = project(view.center, view.zoom);
  const toScreen = (p: LatLng) => {
    const w = project(p, view.zoom);
    return { x: w.x - c.x + size.w / 2, y: w.y - c.y + size.h / 2 };
  };
  const toLatLng = (x: number, y: number) => unproject(c.x + x - size.w / 2, c.y + y - size.h / 2, view.zoom);

  const zoomAt = (factor: number, px = size.w / 2, py = size.h / 2) =>
    setView((v) => {
      const z = Math.max(3, Math.min(19, v.zoom + Math.log2(factor)));
      const cc = project(v.center, v.zoom);
      const anchor = unproject(cc.x + px - size.w / 2, cc.y + py - size.h / 2, v.zoom);
      const a2 = project(anchor, z);
      return { zoom: z, center: unproject(a2.x - (px - size.w / 2), a2.y - (py - size.h / 2), z) };
    });

  useEffect(() => {
    const onZoom = (e: Event) => zoomAt((e as CustomEvent<number>).detail > 0 ? 1.6 : 0.625);
    window.addEventListener("lr-zoom", onZoom);
    return () => window.removeEventListener("lr-zoom", onZoom);
  });

  // Graticule
  const grid = useMemo(() => {
    const tl = unproject(c.x - size.w / 2, c.y - size.h / 2, view.zoom);
    const br = unproject(c.x + size.w / 2, c.y + size.h / 2, view.zoom);
    const step = niceStep(((br.lng - tl.lng) / size.w) * 110);
    const lines: { x1: number; y1: number; x2: number; y2: number; major: boolean }[] = [];
    for (let lng = Math.ceil(tl.lng / step) * step; lng <= br.lng; lng += step) {
      const x = project({ lat: 0, lng }, view.zoom).x - c.x + size.w / 2;
      lines.push({ x1: x, y1: 0, x2: x, y2: size.h, major: Math.round(lng / step) % 5 === 0 });
    }
    for (let lat = Math.ceil(br.lat / step) * step; lat <= tl.lat; lat += step) {
      const y = project({ lat, lng: 0 }, view.zoom).y - c.y + size.h / 2;
      lines.push({ x1: 0, y1: y, x2: size.w, y2: y, major: Math.round(lat / step) % 5 === 0 });
    }
    return lines;
  }, [c.x, c.y, size.w, size.h, view.zoom]);

  // Screen-space clustering
  const items = useMemo(() => {
    const cell = view.zoom >= 16 ? 0 : 40;
    const out: { key: string; x: number; y: number; rows: Row[] }[] = [];
    const buckets = new Map<string, { x: number; y: number; rows: Row[] }>();
    for (const r of rows) {
      const p = toScreen(r.location);
      if (p.x < -40 || p.y < -40 || p.x > size.w + 40 || p.y > size.h + 40) continue;
      if (!cell || r.id === selectedId) {
        out.push({ key: r.id, x: p.x, y: p.y, rows: [r] });
        continue;
      }
      const k = `${Math.floor(p.x / cell)}:${Math.floor(p.y / cell)}`;
      const b = buckets.get(k);
      if (b) {
        b.rows.push(r);
        b.x += (p.x - b.x) / b.rows.length;
        b.y += (p.y - b.y) / b.rows.length;
      } else buckets.set(k, { x: p.x, y: p.y, rows: [r] });
    }
    for (const [k, b] of buckets) out.push({ key: b.rows.length === 1 ? b.rows[0].id : `c${k}`, ...b });
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, view, size, selectedId]);

  const centerPx = toScreen(params.center);
  const mpp = metersPerPixel(params.center.lat, view.zoom);
  const tilePx = tile ? { ...toScreen(tile.center), r: tile.radiusM / mpp } : null;
  const now = useNow(500, Object.keys(newIds).length > 0);

  return (
    <div
      id="lr-map-host-schematic"
      ref={host}
      className="absolute inset-0 cursor-grab touch-none select-none overflow-hidden bg-[var(--map-bg)] active:cursor-grabbing"
      data-testid="schematic-map"
      onWheel={(e) => {
        const r = host.current!.getBoundingClientRect();
        zoomAt(e.deltaY < 0 ? 1.25 : 0.8, e.clientX - r.left, e.clientY - r.top);
      }}
      onPointerDown={(e) => {
        if ((e.target as HTMLElement).closest("[data-marker]")) return;
        host.current!.setPointerCapture(e.pointerId);
        pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        gesture.current = { moved: 0 };
      }}
      onPointerMove={(e) => {
        const prev = pointers.current.get(e.pointerId);
        if (!prev || !gesture.current) return;
        const pts = [...pointers.current.values()];
        if (pts.length === 2) {
          const other = pts.find((p) => p !== prev)!;
          const d0 = Math.hypot(prev.x - other.x, prev.y - other.y);
          const d1 = Math.hypot(e.clientX - other.x, e.clientY - other.y);
          pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          if (d0 > 0) zoomAt(d1 / d0);
          gesture.current.moved += 10;
          return;
        }
        const dx = e.clientX - prev.x;
        const dy = e.clientY - prev.y;
        pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        gesture.current.moved += Math.abs(dx) + Math.abs(dy);
        setView((v) => {
          const cc = project(v.center, v.zoom);
          return { ...v, center: unproject(cc.x - dx, cc.y - dy, v.zoom) };
        });
      }}
      onPointerUp={(e) => {
        pointers.current.delete(e.pointerId);
        const g = gesture.current;
        if (pointers.current.size === 0) gesture.current = null;
        if (g && g.moved < 5) {
          const r = host.current!.getBoundingClientRect();
          const x = e.clientX - r.left;
          const y = e.clientY - r.top;
          onMapClick(toLatLng(x, y), { x, y });
        }
      }}
      onPointerCancel={(e) => pointers.current.delete(e.pointerId)}
    >
      <svg className="absolute inset-0" width={size.w} height={size.h} aria-hidden>
        {grid.map((l, i) => (
          <line key={i} x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2} stroke="var(--map-grid)" strokeWidth={l.major ? 1.2 : 0.7} />
        ))}
        {GAZETTEER.map((g) => {
          const p = toScreen(g.location);
          if (p.x < -60 || p.y < -20 || p.x > size.w + 60 || p.y > size.h + 20) return null;
          return (
            <g key={g.name} opacity={0.75}>
              <circle cx={p.x} cy={p.y} r={2.5} fill="var(--muted)" />
              <text x={p.x + 6} y={p.y + 4} fontSize={11} fill="var(--muted)" fontFamily="var(--font-sans)">
                {g.name}
              </text>
            </g>
          );
        })}
      </svg>
      <RadarOverlay cx={centerPx.x} cy={centerPx.y} rPx={milesToMeters(params.radiusMiles) / mpp} mpp={mpp} tile={tilePx} onRadius={(mi) => set((s) => ({ params: { ...s.params, radiusMiles: mi } }))} />
      {items.map((it) =>
        it.rows.length > 1 ? (
          <button
            key={it.key}
            data-marker
            className="absolute grid -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-[1.5px] border-radar bg-panel/90 text-[11px] font-semibold shadow-[0_0_16px_rgb(34_197_94/0.4)] transition hover:scale-110"
            style={{ left: it.x, top: it.y, width: Math.min(46, 22 + Math.log2(it.rows.length) * 5), height: Math.min(46, 22 + Math.log2(it.rows.length) * 5) }}
            onClick={() => zoomAt(2, it.x, it.y)}
            aria-label={`${it.rows.length} businesses — zoom in`}
            data-testid="map-cluster"
          >
            {it.rows.length}
          </button>
        ) : (
          <button
            key={it.key}
            data-marker
            className="absolute -translate-x-1/2 -translate-y-1/2 p-1"
            style={{ left: it.x, top: it.y, zIndex: it.key === selectedId ? 5 : 2 }}
            onClick={() => set((s) => ({ selectedId: it.rows[0].id, detailOpen: false, ui: { ...s.ui, rightOpen: true } }))}
            onMouseEnter={() => set({ hoveredId: it.rows[0].id })}
            onMouseLeave={() => set({ hoveredId: null })}
            aria-label={`Select ${it.rows[0].name}`}
            data-testid="map-marker"
            data-id={it.rows[0].id}
          >
            <MarkerDot
              color={(it.rows[0].categoryId && getCategory(it.rows[0].categoryId)?.color) || "#94a3b8"}
              selected={it.rows[0].id === selectedId}
              hovered={it.rows[0].id === hoveredId}
              fresh={!!newIds[it.rows[0].id] && now - newIds[it.rows[0].id] < 2500}
              closed={it.rows[0].status !== "OPERATIONAL"}
              priority={it.rows[0].score.score >= 80}
              label={it.rows[0].name}
            />
          </button>
        ),
      )}
      <div className="pointer-events-none absolute bottom-2 right-2 hidden rounded-md lg:block bg-panel/80 px-2 py-1 text-[10px] text-muted">
        Schematic map · add a Google Maps key for streets & satellite
      </div>
    </div>
  );
}
