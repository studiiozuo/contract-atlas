"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Maximize2, Minimize2, ZoomIn, ZoomOut, Columns2, RotateCcw } from "lucide-react";
import { cn } from "../ui";
import type { VersionView } from "./types";

export interface Slide { key: string; label: string; url: string; kind: "artwork" | "mockup" | "video"; checker?: boolean }

export function slidesFor(v?: VersionView): Slide[] {
  if (!v) return [];
  const u = v.urls;
  const s: Slide[] = [];
  if (v.artworkUrl) s.push({ key: "art", label: "Artwork (transparent)", url: v.artworkUrl, kind: "artwork", checker: true });
  if (u.front) s.push({ key: "front", label: "Front mockup", url: u.front, kind: "mockup" });
  if (u.back) s.push({ key: "back", label: "Back mockup", url: u.back, kind: "mockup" });
  if (u.closeup) s.push({ key: "closeup", label: "Close-up", url: u.closeup, kind: "mockup" });
  if (u.flat) s.push({ key: "flat", label: "Product image (white)", url: u.flat, kind: "mockup" });
  for (const c of u.colors) s.push({ key: `c${c.hex}`, label: `Colour ${c.hex}`, url: c.url, kind: "mockup" });
  u.lifestyle.forEach((url, i) => s.push({ key: `l${i}`, label: `Lifestyle ${i + 1}`, url, kind: "mockup" }));
  u.videos.forEach((url, i) => s.push({ key: `v${i}`, label: `Video ${i + 1}`, url, kind: "video" }));
  return s;
}

/** Zoom (wheel / buttons / pinch-less), pan (drag), fullscreen, carousel with keyboard arrows. */
export function Viewer({ slides, index, onIndex, compare, className }: { slides: Slide[]; index: number; onIndex: (i: number) => void; compare?: { label: string; slide?: Slide }; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [z, setZ] = useState(1);
  const [p, setP] = useState({ x: 0, y: 0 });
  const [fs, setFs] = useState(false);
  const drag = useRef<{ x: number; y: number; px: number; py: number } | null>(null);
  const slide = slides[index];
  const reset = useCallback(() => {
    setZ(1);
    setP({ x: 0, y: 0 });
  }, []);
  useEffect(reset, [index, reset]);
  useEffect(() => {
    const onFs = () => setFs(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest("input,textarea,select")) return;
      if (e.key === "ArrowRight") onIndex((index + 1) % Math.max(1, slides.length));
      if (e.key === "ArrowLeft") onIndex((index - 1 + slides.length) % Math.max(1, slides.length));
      if (e.key === "+" || e.key === "=") setZ((v) => Math.min(8, v * 1.25));
      if (e.key === "-") setZ((v) => Math.max(1, v / 1.25));
      if (e.key === "0") reset();
      if (e.key === "f") toggleFs();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  const toggleFs = () => (document.fullscreenElement ? document.exitFullscreen() : box.current?.requestFullscreen());
  const img = (s: Slide | undefined, zoomable: boolean) =>
    !s ? (
      <div className="grid h-full place-items-center text-sm text-muted">Not available</div>
    ) : s.kind === "video" ? (
      <video src={s.url} controls playsInline className="max-h-full max-w-full" />
    ) : (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={s.url}
        alt={s.label}
        draggable={false}
        className="max-h-full max-w-full select-none object-contain"
        style={zoomable ? { transform: `translate(${p.x}px, ${p.y}px) scale(${z})`, transition: drag.current ? "none" : "transform 150ms ease-out", cursor: z > 1 ? "grab" : "zoom-in" } : undefined}
        onDoubleClick={zoomable ? () => (z > 1 ? reset() : setZ(2.5)) : undefined}
      />
    );
  return (
    <div ref={box} className={cn("relative flex flex-col overflow-hidden rounded-xl border border-line bg-surface", fs && "rounded-none border-0", className)}>
      <div className={cn("relative min-h-0 flex-1", compare ? "grid grid-cols-2 gap-px bg-line" : "")}>
        <div
          className={cn("relative flex h-full items-center justify-center overflow-hidden p-3", slide?.checker ? "checker" : "bg-surface")}
          onWheel={(e) => {
            if (!e.ctrlKey && !e.metaKey && z === 1 && Math.abs(e.deltaY) < 30) return;
            setZ((v) => Math.min(8, Math.max(1, v * (e.deltaY < 0 ? 1.12 : 0.89))));
          }}
          onPointerDown={(e) => {
            if (z <= 1) return;
            (e.target as HTMLElement).setPointerCapture(e.pointerId);
            drag.current = { x: e.clientX, y: e.clientY, px: p.x, py: p.y };
          }}
          onPointerMove={(e) => drag.current && setP({ x: drag.current.px + e.clientX - drag.current.x, y: drag.current.py + e.clientY - drag.current.y })}
          onPointerUp={() => (drag.current = null)}
        >
          {img(slide, true)}
          {compare && <span className="absolute left-2 top-2 rounded bg-black/60 px-1.5 py-0.5 text-[10px] font-medium text-white">Current</span>}
        </div>
        {compare && (
          <div className={cn("relative flex h-full items-center justify-center overflow-hidden p-3", compare.slide?.checker ? "checker" : "bg-surface")}>
            {img(compare.slide, false)}
            <span className="absolute left-2 top-2 rounded bg-black/60 px-1.5 py-0.5 text-[10px] font-medium text-white">{compare.label}</span>
          </div>
        )}
        {slides.length > 1 && (
          <>
            <button aria-label="Previous" onClick={() => onIndex((index - 1 + slides.length) % slides.length)} className="absolute left-2 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full border border-line bg-surface/90 shadow hover:bg-surface"><ChevronLeft className="h-4 w-4" /></button>
            <button aria-label="Next" onClick={() => onIndex((index + 1) % slides.length)} className="absolute right-2 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full border border-line bg-surface/90 shadow hover:bg-surface"><ChevronRight className="h-4 w-4" /></button>
          </>
        )}
        <div className="absolute bottom-2 right-2 flex items-center gap-0.5 rounded-lg border border-line bg-surface/95 p-0.5 shadow">
          <Tool label="Zoom out (-)" onClick={() => setZ((v) => Math.max(1, v / 1.25))} icon={ZoomOut} />
          <span className="w-10 text-center text-[11px] tabular-nums text-muted">{Math.round(z * 100)}%</span>
          <Tool label="Zoom in (+)" onClick={() => setZ((v) => Math.min(8, v * 1.25))} icon={ZoomIn} />
          <Tool label="Reset (0)" onClick={reset} icon={RotateCcw} />
          <Tool label="Fullscreen (f)" onClick={toggleFs} icon={fs ? Minimize2 : Maximize2} />
        </div>
        {slide && <div className="absolute bottom-2 left-2 rounded-md bg-black/60 px-2 py-0.5 text-[11px] text-white">{slide.label}</div>}
      </div>
      {slides.length > 1 && (
        <div className="flex gap-1.5 overflow-x-auto border-t border-line bg-surface p-2 scrollbar-thin">
          {slides.map((s, i) => (
            <button key={s.key} onClick={() => onIndex(i)} title={s.label} className={cn("h-14 w-12 shrink-0 overflow-hidden rounded-md border-2", i === index ? "border-info" : "border-transparent opacity-70 hover:opacity-100", s.checker && "checker")}>
              {s.kind === "video" ? <div className="grid h-full place-items-center bg-surface-2 text-[10px]">▶</div> : /* eslint-disable-next-line @next/next/no-img-element */ <img src={s.url} alt="" className="h-full w-full object-contain" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
function Tool({ icon: Icon, label, onClick }: { icon: React.ComponentType<{ className?: string }>; label: string; onClick: () => void }) {
  return (
    <button aria-label={label} title={label} onClick={onClick} className="grid h-7 w-7 place-items-center rounded-md text-muted hover:bg-surface-2 hover:text-fg">
      <Icon className="h-3.5 w-3.5" />
    </button>
  );
}
export { Columns2 };
