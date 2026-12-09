"use client";
import { memo } from "react";
import { motion } from "motion/react";
import type { AgentId } from "@/lib/types";
import type { AgentRuntime } from "@/lib/store/store";
import { AGENT_META, STATE_META } from "./meta";
import { Progress } from "../ui/progress";
import { cn, timeAgo } from "@/lib/utils";

/** One 2.5D workstation. Every animation is driven by the agent's real runtime state. */
export const Workstation = memo(function Workstation({ id, rt, compact }: { id: AgentId; rt: AgentRuntime; compact?: boolean }) {
  const m = AGENT_META[id];
  const st = STATE_META[rt.state];
  const active = rt.state === "searching" || rt.state === "analyzing";
  return (
    <motion.div
      layout
      className={cn("relative flex min-w-0 flex-col overflow-hidden rounded-xl border bg-panel transition-colors", active ? "border-[color:var(--c)]/50" : "border-line")}
      style={{ ["--c" as string]: m.color, boxShadow: active ? `0 0 0 1px ${m.color}40, 0 10px 30px -18px ${m.color}` : undefined }}
      data-testid={`agent-${id}`}
      data-state={rt.state}
      aria-label={`${m.name}: ${st.label}. ${rt.task}`}
    >
      <Scene id={id} color={m.color} state={rt.state} compact={compact} />
      <div className="flex flex-1 flex-col gap-1 px-2.5 pb-2 pt-1.5">
        <div className="flex items-center gap-1.5">
          <span className="font-mono text-[9.5px] text-muted">{m.code}</span>
          <span className="text-[12px] font-semibold tracking-wide" style={{ color: m.color === "#E2E8F0" ? "var(--text)" : m.color }}>
            {m.name}
          </span>
          <span className="ml-auto flex items-center gap-1 text-[10px]" style={{ color: st.color }} data-testid={`agent-${id}-state`}>
            <span className={cn("size-1.5 rounded-full", (active || rt.state === "waiting_approval") && "animate-pulse")} style={{ background: st.color }} />
            {st.label}
          </span>
        </div>
        <p className="truncate text-[11.5px]" title={rt.task}>
          {rt.task}
        </p>
        <Progress value={rt.state === "idle" ? 0 : rt.progress} color={m.color} className="h-1" />
        <div className="flex items-center justify-between text-[10px] text-muted">
          <span className="truncate">{m.role}</span>
          <span className="tabular">{rt.completed} done</span>
        </div>
        {!compact && (
          <ul className="mt-0.5 space-y-0.5 border-t border-line pt-1 text-[10.5px] text-muted" aria-label={`${m.name} activity`}>
            {rt.feed.slice(0, 2).map((f) => (
              <li key={f.at + f.text} className="truncate" title={f.text}>
                <span className="tabular opacity-70">{timeAgo(f.at)}</span> · {f.text}
              </li>
            ))}
            {rt.feed.length === 0 && <li className="opacity-60">No activity yet</li>}
          </ul>
        )}
      </div>
    </motion.div>
  );
});

function Scene({ id, color, state, compact }: { id: AgentId; color: string; state: AgentRuntime["state"]; compact?: boolean }) {
  const active = state === "searching" || state === "analyzing";
  const waiting = state === "waiting_approval";
  const limited = state === "rate_limited";
  const failed = state === "failed";
  const done = state === "completed";
  const anim = (name: string, dur: string, on = active) => (on ? { animation: `${name} ${dur} linear infinite` } : undefined);
  return (
    <svg viewBox="0 0 200 92" className={cn("w-full", compact ? "h-16" : "h-[86px]")} role="img" aria-hidden>
      <defs>
        <radialGradient id={`glow-${id}`} cx="50%" cy="85%" r="70%">
          <stop offset="0%" stopColor={color} stopOpacity={active ? 0.32 : 0.14} />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </radialGradient>
        <style>{`
          @keyframes lr-bob { 0%,100%{transform:translateY(0)} 50%{transform:translateY(-1.2px)} }
          @keyframes lr-type { 0%,100%{transform:translateY(0)} 50%{transform:translateY(1.4px)} }
          @keyframes lr-scan { 0%{transform:translateY(0)} 100%{transform:translateY(26px)} }
          @keyframes lr-bars { 0%,100%{transform:scaleY(.35)} 50%{transform:scaleY(1)} }
          @keyframes lr-blink { 50%{opacity:.25} }
          @keyframes lr-dash { to { stroke-dashoffset: -20 } }
        `}</style>
      </defs>
      <rect width="200" height="92" fill={`url(#glow-${id})`} />
      {/* floor grid */}
      {[0, 1, 2, 3].map((i) => (
        <line key={i} x1={20 + i * 50} y1={92} x2={60 + i * 30} y2={66} stroke="var(--border)" strokeWidth={0.6} />
      ))}
      {/* desk (isometric slab) */}
      <path d="M38 66 L162 66 L176 76 L24 76 Z" fill="var(--panel-2)" stroke="var(--border)" />
      <path d="M24 76 L176 76 L176 80 L24 80 Z" fill="var(--bg-2)" />
      <path d="M44 66 L44 60 M156 66 L156 60" stroke="var(--border)" />
      {/* monitors */}
      <Monitor x={52} y={20} w={46} h={34} color={color} state={state}>
        <ScreenA id={id} color={color} active={active} anim={anim} />
      </Monitor>
      <Monitor x={102} y={24} w={40} h={30} color={color} state={state}>
        <ScreenB id={id} color={color} active={active} anim={anim} />
      </Monitor>
      {/* avatar (seated, back to us, slightly left) */}
      <g style={anim("lr-bob", "3s", !failed)} transform="translate(0,0)">
        <ellipse cx="100" cy="88" rx="22" ry="3" fill="#000" opacity="0.25" />
        <path d="M84 90 Q84 70 100 68 Q116 70 116 90 Z" fill="var(--bg-2)" stroke={color} strokeOpacity={0.6} />
        <circle cx="100" cy="61" r="8.5" fill="var(--bg-2)" stroke={color} strokeOpacity={0.7} />
        <path d="M92 58 Q100 50 108 58" fill="none" stroke={color} strokeOpacity={0.5} strokeWidth={2} />
        {/* arms */}
        <g style={anim("lr-type", ".35s")}>
          <path d="M86 76 L80 70" stroke={color} strokeOpacity={0.7} strokeWidth={3} strokeLinecap="round" />
        </g>
        <g style={anim("lr-type", ".42s")}>
          {waiting ? <path d="M114 74 L124 52" stroke={color} strokeWidth={3} strokeLinecap="round" /> : <path d="M114 76 L120 70" stroke={color} strokeOpacity={0.7} strokeWidth={3} strokeLinecap="round" />}
        </g>
        {waiting && <circle cx="125" cy="49" r="3" fill="#F59E0B" style={{ animation: "lr-blink 1s infinite" }} />}
      </g>
      {/* status glyph */}
      <g transform="translate(176 14)">
        {done && <path d="M-6 0 L-2 4 L6 -5" fill="none" stroke="#22C55E" strokeWidth={2.4} strokeLinecap="round" />}
        {failed && <path d="M-5 -5 L5 5 M5 -5 L-5 5" stroke="#F87171" strokeWidth={2.4} strokeLinecap="round" />}
        {limited && (
          <g style={{ animation: "lr-blink 1.2s infinite" }}>
            <path d="M-5 -6 L5 -6 L0 0 L5 6 L-5 6 L0 0 Z" fill="none" stroke="#FB923C" strokeWidth={1.6} />
          </g>
        )}
        {waiting && <text x={-4} y={5} fontSize={14} fontWeight={700} fill="#F59E0B">!</text>}
      </g>
    </svg>
  );
}

function Monitor({ x, y, w, h, color, state, children }: { x: number; y: number; w: number; h: number; color: string; state: AgentRuntime["state"]; children: React.ReactNode }) {
  const on = state !== "idle";
  return (
    <g>
      <rect x={x + w / 2 - 2} y={y + h} width={4} height={66 - y - h} fill="var(--border)" />
      <rect x={x - 1.5} y={y - 1.5} width={w + 3} height={h + 3} rx={3} fill="var(--bg-2)" stroke="var(--border)" />
      <svg x={x} y={y} width={w} height={h} viewBox={`0 0 ${w} ${h}`}>
        <rect width={w} height={h} fill={state === "failed" ? "#3b0d0d" : "#05090f"} />
        <g opacity={on ? 1 : 0.35}>{children}</g>
        <rect width={w} height={h} fill={color} opacity={on ? 0.06 : 0.02} />
      </svg>
    </g>
  );
}

type ScreenProps = { id: AgentId; color: string; active: boolean; anim: (n: string, d: string, on?: boolean) => React.CSSProperties | undefined };

/** Task-specific left screen. */
function ScreenA({ id, color, anim }: ScreenProps) {
  switch (id) {
    case "scout":
      return (
        <g transform="translate(23 17)">
          <circle r={14} fill="none" stroke={color} strokeOpacity={0.4} />
          <circle r={7} fill="none" stroke={color} strokeOpacity={0.4} />
          <g style={{ ...anim("radar-spin", "1.6s"), transformOrigin: "0 0" }}>
            <path d="M0 0 L14 0 A14 14 0 0 0 10 -10 Z" fill={color} fillOpacity={0.45} />
          </g>
          <circle cx={6} cy={-5} r={1.4} fill={color} />
          <circle cx={-8} cy={4} r={1.4} fill={color} />
        </g>
      );
    case "atlas":
      return (
        <g>
          {[6, 14, 22, 30].map((y) => (
            <line key={y} x1={0} x2={46} y1={y} y2={y} stroke={color} strokeOpacity={0.2} />
          ))}
          {[8, 18, 28, 38].map((x) => (
            <line key={x} y1={0} y2={34} x1={x} x2={x} stroke={color} strokeOpacity={0.2} />
          ))}
          {[[10, 9], [26, 20], [36, 12], [16, 27]].map(([x, y], i) => (
            <rect key={i} x={x} y={y} width={5} height={5} fill={["#22C55E", "#38BDF8", "#F59E0B", "#A78BFA"][i]} style={anim("lr-blink", `${1 + i * 0.3}s`)} />
          ))}
        </g>
      );
    case "hunter":
      return (
        <g>
          {[5, 11, 17, 23, 29].map((y, i) => (
            <rect key={y} x={4} y={y} width={i === 2 ? 38 : 30 - i * 3} height={3} rx={1} fill={i === 2 ? color : "#475569"} />
          ))}
          <rect x={0} y={0} width={46} height={6} fill={color} opacity={0.18} style={anim("lr-scan", "1.4s")} />
        </g>
      );
    case "analyst":
      return (
        <g>
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <rect key={i} x={4 + i * 7} y={6} width={5} height={24} fill={color} fillOpacity={0.75} style={{ transformOrigin: `0 30px`, transformBox: "view-box", ...(anim("lr-bars", `${0.8 + i * 0.17}s`) ?? { transform: `scaleY(${0.3 + (i % 3) * 0.2})` }) }} />
          ))}
        </g>
      );
    case "archivist":
      return (
        <g>
          {[0, 1, 2].map((i) => (
            <g key={i} transform={`translate(${8 + i * 12} 6)`}>
              <ellipse cx={4} cy={2} rx={4} ry={1.6} fill={color} fillOpacity={0.8} />
              <rect x={0} y={2} width={8} height={18} fill={color} fillOpacity={0.25} />
              <ellipse cx={4} cy={20} rx={4} ry={1.6} fill={color} fillOpacity={0.5} style={anim("lr-blink", `${1 + i * 0.4}s`)} />
            </g>
          ))}
        </g>
      );
    case "commander":
      return (
        <g>
          {[
            [8, 8, "#22C55E"],
            [38, 8, "#38BDF8"],
            [8, 27, "#F59E0B"],
            [38, 27, "#A78BFA"],
            [23, 30, "#22D3EE"],
          ].map(([x, y, c], i) => (
            <g key={i}>
              <line x1={23} y1={17} x2={x as number} y2={y as number} stroke={c as string} strokeOpacity={0.6} strokeDasharray="2 3" style={anim("lr-dash", "1s")} />
              <circle cx={x as number} cy={y as number} r={2.2} fill={c as string} />
            </g>
          ))}
          <circle cx={23} cy={17} r={3.4} fill={color} />
        </g>
      );
  }
}

/** Right screen: scrolling log lines while working. */
function ScreenB({ color, anim }: ScreenProps) {
  return (
    <g>
      <g style={anim("lr-scan", "2.4s")}>
        {[2, 7, 12, 17, 22, 27, -3, -8, -13, -18, -23].map((y, i) => (
          <rect key={i} x={3} y={y} width={10 + ((i * 7) % 24)} height={2} rx={1} fill={color} fillOpacity={0.55} />
        ))}
      </g>
    </g>
  );
}
