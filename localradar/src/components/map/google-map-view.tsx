"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { APIProvider, AdvancedMarker, ColorScheme, Map, useMap, useApiLoadingStatus, APILoadingStatus } from "@vis.gl/react-google-maps";
import { MarkerClusterer, type Marker, type Renderer } from "@googlemaps/markerclusterer";
import { get, set, useStore } from "@/lib/store/store";
import type { Row } from "@/lib/store/selectors";
import { getCategory } from "@/lib/categories";
import { metersPerPixel, milesToMeters, zoomForRadius } from "@/lib/geo";
import type { LatLng } from "@/lib/types";
import { MarkerDot } from "./marker-dot";
import { RadarOverlay } from "./radar-overlay";
import { useNow } from "../use-now";

const MAP_ID = process.env.NEXT_PUBLIC_GOOGLE_MAP_ID || "DEMO_MAP_ID";

export function GoogleMapView({ apiKey, rows, onMapClick, onFail }: { apiKey: string; rows: Row[]; onMapClick: (p: LatLng, pt: { x: number; y: number }) => void; onFail: () => void }) {
  const theme = useStore((s) => s.theme);
  const mapType = useStore((s) => s.ui.mapType);
  const [initial] = useState(() => ({ center: get().params.center, zoom: zoomForRadius(get().params.center.lat, milesToMeters(get().params.radiusMiles)) }));
  return (
    <APIProvider apiKey={apiKey} onError={onFail}>
      <FailureWatch onFail={onFail} />
      <Map
        id="lr-map"
        mapId={MAP_ID}
        defaultCenter={initial.center}
        defaultZoom={initial.zoom}
        colorScheme={theme === "dark" ? ColorScheme.DARK : ColorScheme.LIGHT}
        mapTypeId={mapType === "satellite" ? "hybrid" : "roadmap"}
        gestureHandling="greedy"
        disableDefaultUI
        clickableIcons={false}
        className="absolute inset-0"
        onCameraChanged={(e) => set({ mapCenter: e.detail.center, mapZoom: e.detail.zoom })}
        onClick={(e) => {
          const ll = e.detail.latLng;
          const dom = e.domEvent as MouseEvent | undefined;
          const host = document.getElementById("lr-map-host")?.getBoundingClientRect();
          if (ll && dom && host) onMapClick(ll, { x: dom.clientX - host.left, y: dom.clientY - host.top });
        }}
      >
        <ClusteredMarkers rows={rows} />
      </Map>
      <CameraSync />
      <GoogleRadar />
    </APIProvider>
  );
}

function FailureWatch({ onFail }: { onFail: () => void }) {
  const status = useApiLoadingStatus();
  useEffect(() => {
    if (status === APILoadingStatus.FAILED || status === APILoadingStatus.AUTH_FAILURE) onFail();
  }, [status, onFail]);
  return null;
}

/** Pan to a new search origin or to the business selected in the list. */
function CameraSync() {
  const map = useMap("lr-map");
  const center = useStore((s) => s.params.center);
  const radius = useStore((s) => s.params.radiusMiles);
  const selectedId = useStore((s) => s.selectedId);
  const recenterNonce = useStore((s) => s.ui.recenterNonce);
  useEffect(() => {
    if (!map) return;
    map.panTo(center);
    map.setZoom(zoomForRadius(center.lat, milesToMeters(radius), Math.min(map.getDiv().clientWidth, map.getDiv().clientHeight) / 2.4));
  }, [map, center, radius, recenterNonce]);
  useEffect(() => {
    if (!map) return;
    const onZoom = (e: Event) => map.setZoom((map.getZoom() ?? 12) + ((e as CustomEvent<number>).detail > 0 ? 1 : -1));
    window.addEventListener("lr-zoom", onZoom);
    return () => window.removeEventListener("lr-zoom", onZoom);
  }, [map]);
  useEffect(() => {
    if (!map || !selectedId) return;
    const b = get().businesses.find((x) => x.id === selectedId);
    if (b) {
      map.panTo(b.location);
      if ((map.getZoom() ?? 0) < 14) map.setZoom(14);
    }
  }, [map, selectedId]);
  return null;
}

const clusterRenderer: Renderer = {
  render: ({ count, position }) => {
    const el = document.createElement("div");
    const size = Math.min(48, 24 + Math.log2(count) * 5);
    el.style.cssText = `width:${size}px;height:${size}px;border-radius:999px;display:grid;place-items:center;font:600 11px var(--font-sans);color:#e2e8f0;background:rgb(20 31 45 / .92);border:1.5px solid #22C55E;box-shadow:0 0 16px rgb(34 197 94 / .45)`;
    el.textContent = String(count);
    return new google.maps.marker.AdvancedMarkerElement({ position, content: el, zIndex: 1000 + count, title: `${count} businesses — click to zoom` });
  },
};

function ClusteredMarkers({ rows }: { rows: Row[] }) {
  const map = useMap();
  const selectedId = useStore((s) => s.selectedId);
  const hoveredId = useStore((s) => s.hoveredId);
  const newIds = useStore((s) => s.newIds);
  const [markers, setMarkers] = useState<Record<string, Marker>>({});
  const clusterer = useMemo(() => (map ? new MarkerClusterer({ map, renderer: clusterRenderer }) : null), [map]);

  useEffect(() => {
    if (!clusterer) return;
    clusterer.clearMarkers();
    clusterer.addMarkers(Object.values(markers));
  }, [clusterer, markers]);
  useEffect(() => () => clusterer?.setMap(null), [clusterer]);

  const setRef = useCallback((m: Marker | null, key: string) => {
    setMarkers((prev) => {
      if ((m && prev[key] === m) || (!m && !prev[key])) return prev;
      if (m) return { ...prev, [key]: m };
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }, []);

  const now = useNow(500, Object.keys(newIds).length > 0);
  return (
    <>
      {rows.map((b) => {
        const cat = b.categoryId ? getCategory(b.categoryId) : undefined;
        return (
          <AdvancedMarker
            key={b.id}
            position={b.location}
            ref={(m) => setRef(m, b.id)}
            title={b.name}
            zIndex={b.id === selectedId ? 2000 : undefined}
            onClick={() => set((s) => ({ selectedId: b.id, detailOpen: false, ui: { ...s.ui, rightOpen: true } }))}
            onMouseEnter={() => set({ hoveredId: b.id })}
            onMouseLeave={() => set({ hoveredId: null })}
          >
            <MarkerDot
              color={cat?.color ?? "#94a3b8"}
              selected={b.id === selectedId}
              hovered={b.id === hoveredId}
              fresh={!!newIds[b.id] && now - newIds[b.id] < 2500}
              closed={b.status !== "OPERATIONAL"}
              priority={b.score.score >= 80}
              label={b.name}
            />
          </AdvancedMarker>
        );
      })}
    </>
  );
}

function GoogleRadar() {
  const map = useMap("lr-map");
  const center = useStore((s) => s.params.center);
  const radius = useStore((s) => s.params.radiusMiles);
  const tile = useStore((s) => s.scan.activeTile);
  const [geom, setGeom] = useState<{ cx: number; cy: number; rPx: number; mpp: number; tile: { x: number; y: number; r: number } | null } | null>(null);

  useEffect(() => {
    if (!map) return;
    const compute = () => {
      const proj = map.getProjection();
      const bounds = map.getBounds();
      const zoom = map.getZoom();
      if (!proj || !bounds || zoom == null) return;
      const scale = 2 ** zoom;
      const ne = bounds.getNorthEast();
      const sw = bounds.getSouthWest();
      const nw = proj.fromLatLngToPoint(new google.maps.LatLng(ne.lat(), sw.lng()))!;
      const toPx = (p: LatLng) => {
        const w = proj.fromLatLngToPoint(new google.maps.LatLng(p.lat, p.lng))!;
        let dx = w.x - nw.x;
        if (dx < 0) dx += 256;
        return { x: dx * scale, y: (w.y - nw.y) * scale };
      };
      const c = toPx(center);
      const mpp = metersPerPixel(center.lat, zoom);
      const t = tile ? toPx(tile.center) : null;
      setGeom({ cx: c.x, cy: c.y, rPx: milesToMeters(radius) / mpp, mpp, tile: t && tile ? { ...t, r: tile.radiusM / mpp } : null });
    };
    compute();
    const l = map.addListener("bounds_changed", compute);
    return () => l.remove();
  }, [map, center, radius, tile]);

  if (!geom) return null;
  return <RadarOverlay {...geom} onRadius={(mi) => set((s) => ({ params: { ...s.params, radiusMiles: mi } }))} />;
}
