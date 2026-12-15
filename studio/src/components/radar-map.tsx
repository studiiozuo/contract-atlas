"use client";
// Global Lead Radar map. Companies are plotted at approximate city/state/country centroids only.
import { geoNaturalEarth1, geoPath } from "d3-geo";
import { feature, mesh } from "topojson-client";
import type { Topology, GeometryCollection } from "topojson-specification";
import world from "world-atlas/countries-110m.json";
import Link from "next/link";
import { useMemo, useState } from "react";

export interface MapPoint {
  id: string;
  name: string;
  score?: number;
  lat: number;
  lng: number;
  color: string;
  industry: string;
  place: string;
  precision: string;
  demo?: boolean;
}

const W = 960;
const H = 500;

export function RadarMap({ points }: { points: MapPoint[] }) {
  const [hover, setHover] = useState<MapPoint | null>(null);
  const { land, borders, project } = useMemo(() => {
    const topo = world as unknown as Topology<{ countries: GeometryCollection }>;
    const countries = feature(topo, topo.objects.countries);
    const projection = geoNaturalEarth1().fitExtent([[4, 4], [W - 4, H - 4]], { type: "Sphere" });
    const path = geoPath(projection);
    return {
      land: path(countries) ?? "",
      borders: path(mesh(topo, topo.objects.countries, (a, b) => a !== b)) ?? "",
      project: (lng: number, lat: number) => projection([lng, lat]) ?? [0, 0],
    };
  }, []);
  const sorted = [...points].sort((a, b) => (a.score ?? 0) - (b.score ?? 0)); // high scores drawn on top
  return (
    <div className="relative w-full">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full rounded-lg bg-slate-50" role="img" aria-label={`World map with ${points.length} plotted leads`}>
        <path d={land} fill="#e2e8f0" />
        <path d={borders} fill="none" stroke="#ffffff" strokeWidth={0.6} />
        {sorted.map((p) => {
          const [x, y] = project(p.lng, p.lat);
          const r = 4 + Math.max(0, ((p.score ?? 0) - 50) / 12);
          return (
            <Link key={p.id} href={`/companies/${p.id}`} onMouseEnter={() => setHover(p)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(p)} onBlur={() => setHover(null)} aria-label={`${p.name}, score ${p.score ?? "unscored"}`}>
              <circle cx={x} cy={y} r={r + 8} fill="transparent" />
              <circle cx={x} cy={y} r={r} fill={p.color} fillOpacity={0.85} stroke="#fff" strokeWidth={2} />
            </Link>
          );
        })}
      </svg>
      {hover && (
        <div className="pointer-events-none absolute left-2 top-2 rounded-lg border border-line bg-white/95 px-3 py-2 text-[12px] shadow-md">
          <div className="font-semibold">{hover.name} {hover.demo && <span className="text-red-600">(DEMO)</span>}</div>
          <div className="text-muted">{hover.industry}</div>
          <div className="text-muted">{hover.place} <span className="text-[11px]">({hover.precision}-level position)</span></div>
          <div className="num mt-0.5">Score: <b>{hover.score ?? "unscored"}</b></div>
        </div>
      )}
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11.5px] text-muted">
        {[["#16a34a", "90–100 Elite/Immediate"], ["#2563eb", "80–89 High"], ["#ca8a04", "70–79 Qualified"], ["#ea580c", "60–69 Nurture"], ["#94a3b8", "Below 60 / unscored"]].map(([c, l]) => (
          <span key={l} className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: c }} />
            {l}
          </span>
        ))}
      </div>
    </div>
  );
}
