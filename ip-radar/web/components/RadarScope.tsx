"use client";
import { motion } from "framer-motion";
import Link from "next/link";
import { useMemo, useState } from "react";
import { fmtYear } from "@/lib/api";
import { STATUS, type Status } from "@/lib/theme";

export type RadarPoint = {
  id: number; title: string; score: number | null; status: string; category: string; categories: string[]; year: number | null;
  cost: number | null; discovered_at: string; source: string | null; is_demo: boolean;
};

const SIZE = 560;
const C = SIZE / 2;
const R = C - 78;
const ringR = (score: number) => R * (0.08 + 0.82 * (1 - score / 100));

/** Deterministic jitter so a story keeps its position between renders. */
function hash(n: number) {
  let x = (n * 2654435761) >>> 0;
  x ^= x >>> 16;
  return (x % 1000) / 1000;
}

function Glyph({ status, x, y, s, active }: { status: string; x: number; y: number; s: number; active: boolean }) {
  const st = (status in STATUS ? status : "GREY") as Status;
  const c = STATUS[st].color;
  const ring = active ? 2.5 : 0;
  // 2px surface ring keeps overlapping marks distinct.
  if (st === "GREEN") return <circle cx={x} cy={y} r={s / 2} fill={c} stroke="#15181c" strokeWidth={2 + ring} />;
  if (st === "YELLOW") {
    const h = s / 2 + 0.8;
    return <path d={`M${x} ${y - h} L${x + h} ${y} L${x} ${y + h} L${x - h} ${y}Z`} fill={c} stroke="#15181c" strokeWidth={2 + ring} />;
  }
  if (st === "RED") {
    const h = s / 2 - 0.5;
    return (
      <g>
        <path d={`M${x - h} ${y - h} L${x + h} ${y + h} M${x + h} ${y - h} L${x - h} ${y + h}`} stroke="#15181c" strokeWidth={6} strokeLinecap="round" />
        <path d={`M${x - h} ${y - h} L${x + h} ${y + h} M${x + h} ${y - h} L${x - h} ${y + h}`} stroke={c} strokeWidth={2.4} strokeLinecap="round" />
      </g>
    );
  }
  return <circle cx={x} cy={y} r={s / 2 - 1} fill="#15181c" stroke={c} strokeWidth={1.8} />;
}

/**
 * Radar of real discovery records. Angle = category sector; distance from centre = 100 − score (best opportunities near the
 * centre); unscored records sit on the outer ring. Shape and colour = copyright status. New arrivals ping.
 */
export function RadarScope({
  points, categories, scanning, fresh, filter,
}: { points: RadarPoint[]; categories: string[]; scanning: boolean; fresh: Set<number>; filter: Set<string> }) {
  const [hover, setHover] = useState<number | null>(null);
  const cats = useMemo(() => {
    const used = categories.filter((c) => points.some((p) => p.category === c));
    return used.length ? used : categories.slice(0, 8);
  }, [categories, points]);
  const sector = (2 * Math.PI) / Math.max(1, cats.length);

  const placed = useMemo(
    () =>
      points.map((p) => {
        const ci = Math.max(0, cats.indexOf(p.category));
        const a = -Math.PI / 2 + ci * sector + sector * (0.12 + 0.76 * hash(p.id));
        const d = p.score === null ? 0.94 + 0.04 * hash(p.id + 7) : 0.08 + 0.82 * (1 - p.score / 100);
        return { ...p, x: C + Math.cos(a) * R * d, y: C + Math.sin(a) * R * d };
      }),
    [points, cats, sector],
  );
  const hp = placed.find((p) => p.id === hover);

  return (
    <div className="relative mx-auto w-full max-w-[720px]">
      <svg viewBox={`-70 0 ${SIZE + 140} ${SIZE}`} className="w-full" role="img" aria-label="Discovery radar: stories by category and score">
        <defs>
          <radialGradient id="scope" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#123222" />
            <stop offset="100%" stopColor="#0d1411" />
          </radialGradient>
          <linearGradient id="sweep" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#3ddc84" stopOpacity="0" />
            <stop offset="100%" stopColor="#3ddc84" stopOpacity="0.28" />
          </linearGradient>
        </defs>
        <circle cx={C} cy={C} r={R} fill="url(#scope)" stroke="#1f6f45" strokeWidth={1.2} />
        {[75, 50, 25].map((sc) => (
          <g key={sc}>
            <circle cx={C} cy={C} r={ringR(sc)} fill="none" stroke="#1f6f45" strokeOpacity={0.55} strokeDasharray="2 4" />
            <text x={C + 4} y={C - ringR(sc) - 3} fill="#4f9c72" fontSize={9}>score {sc}</text>
          </g>
        ))}
        {cats.map((c, i) => {
          const a = -Math.PI / 2 + i * sector;
          const mid = a + sector / 2;
          const lx = C + Math.cos(mid) * (R + 14);
          const ly = C + Math.sin(mid) * (R + 14);
          const anchor = Math.abs(Math.cos(mid)) < 0.08 ? "middle" : Math.cos(mid) > 0 ? "start" : "end";
          return (
            <g key={c}>
              <line x1={C} y1={C} x2={C + Math.cos(a) * R} y2={C + Math.sin(a) * R} stroke="#1f6f45" strokeOpacity={0.6} />
              <text x={lx} y={ly} fill="#9c9c9c" fontSize={10} textAnchor={anchor} dominantBaseline="middle">
                {c}
              </text>
            </g>
          );
        })}
        {scanning && (
          <motion.g
            style={{ originX: `${C}px`, originY: `${C}px` }}
            animate={{ rotate: 360 }}
            transition={{ duration: 4, ease: "linear", repeat: Infinity }}
          >
            <path d={`M${C} ${C} L${C + R} ${C} A${R} ${R} 0 0 0 ${C + Math.cos(-0.5) * R} ${C + Math.sin(-0.5) * R} Z`} fill="url(#sweep)" />
            <line x1={C} y1={C} x2={C + R} y2={C} stroke="#3ddc84" strokeOpacity={0.8} strokeWidth={1.2} />
          </motion.g>
        )}
        <circle cx={C} cy={C} r={3} fill="#3ddc84" />
        {placed.map((p) => {
          const dim = filter.size > 0 && !filter.has(p.status);
          return (
            <g key={p.id} opacity={dim ? 0.12 : 1}>
              {fresh.has(p.id) && (
                <motion.circle
                  cx={p.x} cy={p.y} r={6} fill="none" stroke="#3ddc84" strokeWidth={1.5}
                  initial={{ r: 4, opacity: 1 }} animate={{ r: 22, opacity: 0 }} transition={{ duration: 1.6, repeat: 3 }}
                />
              )}
              <Glyph status={p.status} x={p.x} y={p.y} s={9} active={hover === p.id} />
              {/* Hit target larger than the mark. */}
              <Link href={`/story/${p.id}`}>
                <circle
                  cx={p.x} cy={p.y} r={11} fill="transparent" className="cursor-pointer"
                  onMouseEnter={() => setHover(p.id)} onMouseLeave={() => setHover(null)}
                  aria-label={`${p.title}: ${p.status}, score ${p.score ?? "not scored"}`}
                />
              </Link>
            </g>
          );
        })}
      </svg>
      {hp && (
        <div
          className="pointer-events-none absolute z-10 w-64 rounded-lg border border-line-2 bg-surface/95 px-3 py-2 text-[12px] shadow-xl"
          style={{ left: `${((hp.x + 70) / (SIZE + 140)) * 100}%`, top: `${(hp.y / SIZE) * 100}%`, transform: "translate(12px, 12px)" }}
        >
          <div className="font-medium text-ink">{hp.title}</div>
          <div className="mt-1 grid grid-cols-2 gap-x-3 gap-y-0.5 text-ink-2">
            <span>Status</span>
            <span className="text-ink">{hp.status}</span>
            <span>Score</span>
            <span className="tabular text-ink">{hp.score?.toFixed(1) ?? "not scored"}</span>
            <span>First published</span>
            <span className="text-ink">{fmtYear(hp.year)}</span>
            <span>Category</span>
            <span className="text-ink">{hp.category}</span>
            <span>Source</span>
            <span className="text-ink">{hp.source ?? "—"}</span>
          </div>
          {hp.is_demo && <div className="mt-1 text-[10px] font-bold text-warn">DEMO DATA</div>}
        </div>
      )}
    </div>
  );
}

export function RadarLegend({ counts, filter, toggle }: { counts: Record<string, number>; filter: Set<string>; toggle: (s: string) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {(Object.keys(STATUS) as Status[]).map((s) => (
        <button
          key={s}
          onClick={() => toggle(s)}
          aria-pressed={filter.has(s)}
          className={`flex items-center gap-2 rounded-md border px-2 py-1 text-[12px] ${filter.size === 0 || filter.has(s) ? "border-line-2 text-ink" : "border-line text-ink-3"}`}
        >
          <svg width={12} height={12} viewBox="0 0 12 12" aria-hidden>
            <Glyph status={s} x={6} y={6} s={9} active={false} />
          </svg>
          {s} · {STATUS[s].short}
          <span className="tabular text-ink-2">{counts[s] ?? 0}</span>
        </button>
      ))}
    </div>
  );
}

