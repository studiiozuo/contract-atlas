"use client";
// Replays a recorded promotion as a celebration overlay. Purely cosmetic: it re-shows a past,
// already-verified event and changes nothing.
import { useEffect, useState } from "react";
import { AgentAvatar } from "./avatar";
import { btn, cx } from "./ui";

export type Replay = { id: string; name: string; agentId: string; seed: number; color: string; fromLevel: number; toLevel: number; rank: string; at: string };

const COLORS = ["#8b5cf6", "#22d3ee", "#10b981", "#f59e0b", "#a78bfa"];

export function PromoReplayButton({ p }: { p: Replay }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => setOpen(false), 4200);
    const k = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", k);
    return () => {
      clearTimeout(t);
      window.removeEventListener("keydown", k);
    };
  }, [open]);
  return (
    <>
      <button type="button" className={cx(btn.base, btn.ghost, "!px-2 !py-0.5 text-[11.5px]")} onClick={() => setOpen(true)} aria-label={`Replay ${p.name}'s promotion`}>
        ▶ Replay
      </button>
      {open && (
        <div role="dialog" aria-modal="true" aria-label="Promotion replay" className="fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-black/60 backdrop-blur-sm" onClick={() => setOpen(false)}>
          {Array.from({ length: 36 }, (_, i) => (
            <span
              key={i}
              aria-hidden
              className="pointer-events-none absolute top-0 block h-2.5 w-1.5 rounded-sm"
              style={{ left: `${(i * 37) % 100}%`, background: COLORS[i % COLORS.length], animation: `pw-confetti ${2.2 + (i % 5) * 0.35}s ease-in ${(i % 7) * 0.12}s forwards` }}
            />
          ))}
          <div className="relative rounded-2xl border border-pw-violet/50 bg-pw-panel px-8 py-7 text-center shadow-2xl" style={{ animation: "pw-pop .6s ease-out" }}>
            <div className="font-display text-[11px] font-semibold uppercase tracking-[0.25em] text-pw-cyan">Promotion · replay</div>
            <div className="mx-auto mt-3 w-fit"><AgentAvatar seed={p.seed} color={p.color} state="completed" size={88} /></div>
            <div className="mt-2 font-display text-[22px] font-semibold">{p.name}</div>
            <div className="text-[13px] text-pw-muted">{p.agentId}</div>
            <div className="mt-3 font-display text-[18px] text-pw-violet-hi">L{p.fromLevel} → L{p.toLevel} · {p.rank}</div>
            <div className="mt-1 text-[11.5px] text-pw-muted">Originally earned {new Date(p.at).toLocaleString()}</div>
          </div>
        </div>
      )}
    </>
  );
}
