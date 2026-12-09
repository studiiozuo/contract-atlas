"use client";
import { useRef } from "react";
import { useStore } from "@/lib/store/store";
import { RADIUS_OPTIONS_MI, METERS_PER_MILE } from "@/lib/geo";

/**
 * Radar drawn in screen space over either map. Sweep animation only runs while a scan
 * is actually in flight; the highlighted sector is the sub-area SCOUT is querying now.
 */
export function RadarOverlay({
  cx,
  cy,
  rPx,
  mpp,
  tile,
  onRadius,
}: {
  cx: number;
  cy: number;
  rPx: number;
  /** metres per pixel at the current zoom */
  mpp: number;
  tile?: { x: number; y: number; r: number } | null;
  onRadius?: (miles: number) => void;
}) {
  const scan = useStore((s) => s.scan);
  const radiusMi = useStore((s) => s.params.radiusMiles);
  const running = scan.status === "running";
  const drag = useRef<{ startX: number; startR: number } | null>(null);
  if (!Number.isFinite(cx) || !Number.isFinite(rPx) || rPx <= 0) return null;
  const rings = [0.25, 0.5, 0.75, 1];
  const size = rPx * 2 + 40;

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden data-testid="radar-overlay" data-scanning={running ? "true" : "false"}>
      <svg className="absolute" style={{ left: cx - size / 2, top: cy - size / 2, width: size, height: size }} viewBox={`${-size / 2} ${-size / 2} ${size} ${size}`}>
        <defs>
          <radialGradient id="lr-fill">
            <stop offset="0%" stopColor="var(--radar)" stopOpacity="0.10" />
            <stop offset="100%" stopColor="var(--radar)" stopOpacity="0.02" />
          </radialGradient>
          <linearGradient id="lr-sweep" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="var(--radar)" stopOpacity="0" />
            <stop offset="100%" stopColor="var(--radar)" stopOpacity="0.38" />
          </linearGradient>
        </defs>
        <circle r={rPx} fill="url(#lr-fill)" stroke="var(--radar)" strokeOpacity={0.75} strokeWidth={1.5} />
        {rings.slice(0, 3).map((f) => (
          <circle key={f} r={rPx * f} fill="none" stroke="var(--radar)" strokeOpacity={0.22} strokeDasharray="3 5" />
        ))}
        <line x1={-rPx} x2={rPx} y1={0} y2={0} stroke="var(--radar)" strokeOpacity={0.12} />
        <line y1={-rPx} y2={rPx} x1={0} x2={0} stroke="var(--radar)" strokeOpacity={0.12} />
        {rings.map((f) =>
          rPx * f > 40 ? (
            <text key={`t${f}`} x={4} y={-rPx * f - 3} fontSize={10} fill="var(--radar)" fillOpacity={0.7} fontFamily="var(--font-mono)">
              {((radiusMi * f) % 1 === 0 ? radiusMi * f : (radiusMi * f).toFixed(1)).toString()} mi
            </text>
          ) : null,
        )}
        {running && (
          <g style={{ transformOrigin: "0 0", animation: "radar-spin 2.6s linear infinite" }}>
            <path d={`M0 0 L${rPx} 0 A${rPx} ${rPx} 0 0 0 ${rPx * Math.cos(-0.9)} ${rPx * Math.sin(-0.9)} Z`} fill="url(#lr-sweep)" />
            <line x1={0} y1={0} x2={rPx} y2={0} stroke="var(--radar)" strokeWidth={1.6} strokeOpacity={0.85} />
          </g>
        )}
        <circle r={4} fill="var(--radar)" />
        <circle r={9} fill="none" stroke="var(--radar)" strokeOpacity={0.5} style={{ transformOrigin: "0 0", animation: "ping-soft 2s ease-out infinite" }} />
      </svg>
      {tile && running && (
        <div
          className="absolute rounded-full border-2 border-blue/80 bg-blue/10 shadow-[0_0_24px_rgb(56_189_248/0.35)] transition-all duration-300"
          style={{ left: tile.x - tile.r, top: tile.y - tile.r, width: tile.r * 2, height: tile.r * 2 }}
        />
      )}
      {onRadius && !running && (
        <div
          role="slider"
          aria-label="Drag to change search radius"
          aria-valuenow={radiusMi}
          aria-valuemin={1}
          aria-valuemax={30}
          tabIndex={0}
          title="Drag to change radius"
          className="pointer-events-auto absolute grid size-5 cursor-ew-resize place-items-center rounded-full border-2 border-radar bg-panel shadow-lg"
          style={{ left: cx + rPx - 10, top: cy - 10 }}
          onKeyDown={(e) => {
            const i = RADIUS_OPTIONS_MI.indexOf(radiusMi as (typeof RADIUS_OPTIONS_MI)[number]);
            if (e.key === "ArrowRight" || e.key === "ArrowUp") onRadius(RADIUS_OPTIONS_MI[Math.min(RADIUS_OPTIONS_MI.length - 1, i + 1)]);
            if (e.key === "ArrowLeft" || e.key === "ArrowDown") onRadius(RADIUS_OPTIONS_MI[Math.max(0, i - 1)]);
          }}
          onPointerDown={(e) => {
            e.stopPropagation();
            (e.target as HTMLElement).setPointerCapture(e.pointerId);
            drag.current = { startX: e.clientX, startR: rPx };
          }}
          onPointerMove={(e) => {
            if (!drag.current) return;
            const px = Math.max(8, drag.current.startR + (e.clientX - drag.current.startX));
            const mi = (px * mpp) / METERS_PER_MILE;
            const snapped = RADIUS_OPTIONS_MI.reduce((b, r) => (Math.abs(r - mi) < Math.abs(b - mi) ? r : b), RADIUS_OPTIONS_MI[0] as number);
            if (snapped !== radiusMi) onRadius(snapped);
          }}
          onPointerUp={() => (drag.current = null)}
        >
          <span className="size-1.5 rounded-full bg-radar" />
        </div>
      )}
    </div>
  );
}
