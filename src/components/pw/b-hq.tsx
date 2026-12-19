"use client";
// Virtual Headquarters — 2D isometric floor (default) with an optional lazy-loaded 3D scene.
// Every animation is driven by the agent's real state (live SSE snapshot, falling back to server data).
import dynamic from "next/dynamic";
import Link from "next/link";
import { useMemo, useState } from "react";
import { AgentAvatar, STATE_LABEL, STATE_TONE } from "./avatar";
import { ActionButton } from "./act";
import { useLive } from "./live";
import { Bar, Panel, SimTag, Tag, ago, btn, cx, usd } from "./ui";
import type { AgentState, DepartmentId } from "@/lib/pw/types";

const Hq3D = dynamic(() => import("./b-hq3d"), { ssr: false, loading: () => <div className="grid h-[520px] place-items-center text-[12px] text-pw-muted">Loading 3D scene…</div> });

export interface HqAgent {
  id: string; name: string; title: string; dept: DepartmentId; deptName: string; color: string; seed: number; enabled: boolean; paused: boolean;
  level: number; rank: string; workstation: string; xp: number; approved: number; nextLevelTasks: number | null; prevLevelTasks: number; todayApproved: number;
  revenue: number; quality: number | null; badges: string[]; state: AgentState; simulated: boolean; task: string | null; project: string | null;
  upgrades: { at: string; text: string }[]; lastCollab: string | null;
}
interface HqInfo { level: number; name: string; features: string[]; progress: number; net: number; next: { name: string; milestoneUsd: number } | null }

// ---------------------------------------------------------------- isometric geometry
const HX = 28, HY = 14;
const iso = (x: number, y: number): [number, number] => [(x - y) * HX, (x + y) * HY];
const pts = (p: [number, number][]) => p.map(([a, b]) => `${a.toFixed(1)},${b.toFixed(1)}`).join(" ");
const ZONES: Record<DepartmentId, { x: number; y: number }> = {
  executive: { x: 0, y: 0 }, sales: { x: 7, y: 0 }, creative: { x: 14, y: 0 },
  intelligence: { x: 0, y: 7 }, engineering: { x: 7, y: 7 }, quality: { x: 14, y: 7 },
};
const ZW = 6;
const TERMINAL: [number, number] = [13.5, 1.4]; // in the aisle between Sales and Creative
const LAB: [number, number] = [15.8, 12.2];

function IsoBox({ x, y, w, d, h, top, side, stroke, opacity = 1 }: { x: number; y: number; w: number; d: number; h: number; top: string; side: string; stroke?: string; opacity?: number }) {
  const up = (p: [number, number]): [number, number] => [p[0], p[1] - h];
  const a = iso(x, y), b = iso(x + w, y), c = iso(x + w, y + d), dd = iso(x, y + d);
  return (
    <g opacity={opacity}>
      <polygon points={pts([up(dd), up(c), c, dd])} fill={side} />
      <polygon points={pts([up(b), up(c), c, b])} fill={side} opacity={0.75} />
      <polygon points={pts([up(a), up(b), up(c), up(dd)])} fill={top} stroke={stroke} strokeWidth={stroke ? 0.8 : 0} />
    </g>
  );
}

const WORKING: AgentState[] = ["researching", "designing", "developing", "quality_review", "collaborating"];

export function HqClient({ env, agents: serverAgents, hq, levels }: { env: string; agents: HqAgent[]; hq: HqInfo; levels: { level: number; name: string; milestoneUsd: number }[] }) {
  const { snap } = useLive();
  const [selected, setSelected] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [mode, setMode] = useState<"2d" | "3d">("2d");

  // Merge realtime states over server data.
  const agents = useMemo(() => serverAgents.map((a) => {
    const l = snap?.agents.find((x) => x.id === a.id);
    const collab = snap?.events.find((e) => e.agentId === a.id && e.type === "collaborating");
    return l ? { ...a, state: l.state, simulated: l.simulated, task: l.task ?? a.task, level: l.level, xp: l.xp, lastCollab: (collab && /GROK-\d{3}/.exec(collab.message)?.[0]) || a.lastCollab } : a;
  }), [serverAgents, snap]);

  // Desk slot per agent, grouped by department.
  const slots = useMemo(() => {
    const m = new Map<string, [number, number]>();
    for (const dept of Object.keys(ZONES) as DepartmentId[]) {
      const z = ZONES[dept];
      agents.filter((a) => a.dept === dept).sort((a, b) => a.id.localeCompare(b.id)).forEach((a, i) => m.set(a.id, [z.x + 1.6 + (i % 2) * 3, z.y + 1.3 + Math.floor(i / 2) * 1.9]));
    }
    return m;
  }, [agents]);

  // Where the avatar stands right now (moves with CSS transitions).
  const waiting = agents.filter((a) => a.state === "waiting_approval").map((a) => a.id);
  const target = (a: HqAgent): [number, number] => {
    const [sx, sy] = slots.get(a.id)!;
    if (a.state === "waiting_approval") {
      const i = waiting.indexOf(a.id);
      return i < 4 ? [TERMINAL[0], TERMINAL[1] + 1.1 + i * 0.8] : [TERMINAL[0] - 1.2 - (i - 4) * 0.8, 6.5];
    }
    if (a.state === "quality_review" && a.dept !== "quality") return [LAB[0] - 0.8, LAB[1] - 0.2];
    if (a.state === "quality_review") return [LAB[0] - 0.3 - (a.id.endsWith("20") ? 1 : 0), LAB[1] + 0.3];
    if (a.state === "collaborating" && a.lastCollab && slots.get(a.lastCollab)) {
      const [ox, oy] = slots.get(a.lastCollab)!;
      return [sx + (ox - sx) * 0.7 + 0.6, sy + (oy - sy) * 0.7 + 0.6];
    }
    return [sx + 0.55, sy + 0.6];
  };

  const sel = agents.find((a) => a.id === selected) ?? null;
  const active = agents.filter((a) => WORKING.includes(a.state) || a.state === "waiting_approval" || a.state === "error");
  const L = hq.level;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
      <div className="min-w-0 space-y-3">
        <Panel pad={false}>
          <div className="flex flex-wrap items-center gap-2 border-b border-pw-line px-3 py-2">
            <div className="flex rounded-lg border border-pw-line p-0.5">
              {(["2d", "3d"] as const).map((m) => (
                <button key={m} onClick={() => setMode(m)} className={cx("rounded-md px-2.5 py-1 text-[11.5px] font-semibold uppercase", mode === m ? "bg-pw-violet text-pw-ink" : "text-pw-muted")}>{m === "2d" ? "2D floor" : "3D (beta)"}</button>
              ))}
            </div>
            {mode === "2d" && (
              <div className="flex items-center gap-1">
                <button aria-label="Zoom out" className={cx(btn.base, btn.ghost, "px-2 py-0.5")} onClick={() => setZoom((z) => Math.max(1, z - 0.4))}>−</button>
                <span className="w-10 text-center text-[11px] tabular-nums text-pw-muted">{Math.round(zoom * 100)}%</span>
                <button aria-label="Zoom in" className={cx(btn.base, btn.ghost, "px-2 py-0.5")} onClick={() => setZoom((z) => Math.min(2.6, z + 0.4))}>+</button>
              </div>
            )}
            <span className="ml-auto text-[11px] text-pw-muted">{agents.filter((a) => a.enabled).length} active · {active.length} working · tap an agent</span>
          </div>
          {mode === "3d" ? (
            <Hq3D agents={agents.map((a) => ({ id: a.id, name: a.name, color: a.color, dept: a.dept, enabled: a.enabled, state: a.state, slot: slots.get(a.id)! }))} level={L} selected={selected} onSelect={setSelected} />
          ) : (
            <div className="overflow-auto" style={{ maxHeight: "72vh" }} tabIndex={0} role="region" aria-label="Headquarters floor">
              <svg viewBox={L >= 5 ? "-500 -110 1140 800" : "-490 -60 1120 600"} style={{ width: `${zoom * 100}%`, minWidth: 720 * zoom }} className="block select-none" role="img" aria-label={`Isometric headquarters, level ${L} ${hq.name}`}>
                <defs>
                  <radialGradient id="pw-light" cx="50%" cy="50%" r="50%"><stop offset="0%" stopColor="#a78bfa" stopOpacity="0.22" /><stop offset="100%" stopColor="#a78bfa" stopOpacity="0" /></radialGradient>
                  <radialGradient id="pw-light2" cx="50%" cy="50%" r="50%"><stop offset="0%" stopColor="#22d3ee" stopOpacity="0.16" /><stop offset="100%" stopColor="#22d3ee" stopOpacity="0" /></radialGradient>
                </defs>
                {/* Lower floors (Technology HQ and up) */}
                {L >= 5 && Array.from({ length: L >= 7 ? 4 : L >= 6 ? 3 : 1 }, (_, i) => (
                  <polygon key={i} points={pts([iso(-1, -1), iso(21, -1), iso(21, 16), iso(-1, 16)].map(([x, y]) => [x, y + 46 * (i + 1)] as [number, number]))} fill="none" stroke="#24243a" strokeWidth={1.2} opacity={0.8 - i * 0.15} />
                ))}
                {/* Campus buildings (Global HQ) */}
                {L >= 7 && [[-6, 4], [24, 6], [6, -6]].map(([x, y], i) => <IsoBox key={i} x={x} y={y} w={3} d={3} h={60 + i * 20} top="#1c1c2e" side="#12121d" stroke="#8b5cf6" />)}
                {/* Base floor */}
                <polygon points={pts([iso(-1, -1), iso(21, -1), iso(21, 16), iso(-1, 16)])} fill={L >= 2 ? "#10101a" : "#0c0c12"} stroke="#24243a" strokeWidth={1.5} />
                {L === 1 && <text x={iso(20, 15.5)[0]} y={iso(20, 15.5)[1] + 4} fill="#8d8da8" fontSize={11} textAnchor="end">garage door</text>}
                {/* Department zones */}
                {(Object.keys(ZONES) as DepartmentId[]).map((d) => {
                  const z = ZONES[d];
                  const a0 = agents.find((a) => a.dept === d);
                  const color = a0?.color ?? "#8b5cf6";
                  const shared = L === 1;
                  return (
                    <g key={d}>
                      <polygon points={pts([iso(z.x, z.y), iso(z.x + ZW, z.y), iso(z.x + ZW, z.y + ZW), iso(z.x, z.y + ZW)])} fill={color} fillOpacity={shared ? 0.04 : 0.08} stroke={color} strokeOpacity={shared ? 0.25 : 0.55} strokeDasharray={shared ? "4 4" : undefined} />
                      {L >= 4 && <polygon points={pts([iso(z.x, z.y), iso(z.x + ZW, z.y), iso(z.x + ZW, z.y + ZW), iso(z.x, z.y + ZW)])} fill="none" stroke={color} strokeOpacity={0.25} strokeWidth={4} />}
                      {L >= 2 && <ellipse cx={iso(z.x + 3, z.y + 3)[0]} cy={iso(z.x + 3, z.y + 3)[1]} rx={150} ry={75} fill={d === "engineering" || d === "intelligence" ? "url(#pw-light2)" : "url(#pw-light)"} />}
                      <text x={iso(z.x + 0.2, z.y + 0.2)[0]} y={iso(z.x + 0.2, z.y + 0.2)[1] - 6} fill={color} fontSize={14} fontWeight={700} letterSpacing={1.5} style={{ fontFamily: "var(--font-display)", textTransform: "uppercase" }}>{a0?.deptName ?? d}</text>
                    </g>
                  );
                })}
                {/* Rooms unlocked by HQ level */}
                {L >= 3 && (
                  <g>
                    <polygon points={pts([iso(1, 13.5), iso(6, 13.5), iso(6, 15.6), iso(1, 15.6)])} fill="#151522" stroke="#8b5cf6" strokeOpacity={0.5} />
                    <ellipse cx={iso(3.5, 14.55)[0]} cy={iso(3.5, 14.55)[1] - 6} rx={46} ry={14} fill="#24243a" stroke="#a78bfa" strokeOpacity={0.6} />
                    <text x={iso(1.2, 13.6)[0]} y={iso(1.2, 13.6)[1] - 4} fill="#a78bfa" fontSize={10}>Conference room</text>
                    <polygon points={pts([iso(8, 13.5), iso(12.5, 13.5), iso(12.5, 15.6), iso(8, 15.6)])} fill="#151522" stroke="#22d3ee" strokeOpacity={0.4} />
                    <text x={iso(8.2, 13.6)[0]} y={iso(8.2, 13.6)[1] - 4} fill="#22d3ee" fontSize={10}>Production area</text>
                  </g>
                )}
                {L >= 5 && (
                  <g>
                    {[0, 1, 2, 3].map((i) => <IsoBox key={i} x={15 + i * 1.1} y={13.8} w={0.8} d={1.2} h={42} top="#1c1c2e" side="#0e0e16" stroke="#22d3ee" />)}
                    {[0, 1, 2, 3].map((i) => { const [x, y] = iso(15.4 + i * 1.1, 15); return <circle key={i} cx={x} cy={y - 28} r={2} fill="#10b981" style={{ animation: `pw-blink ${1 + i * 0.3}s infinite` }} />; })}
                    <text x={iso(15, 13.6)[0]} y={iso(15, 13.6)[1] - 46} fill="#22d3ee" fontSize={10}>Server room</text>
                  </g>
                )}
                {/* Approval terminal */}
                <g>
                  <IsoBox x={TERMINAL[0] - 0.3} y={TERMINAL[1] - 0.3} w={0.6} d={0.6} h={30} top="#8b5cf6" side="#4c1d95" />
                  <rect x={iso(...TERMINAL)[0] - 11} y={iso(...TERMINAL)[1] - 52} width={22} height={14} rx={2} fill={waiting.length ? "#f59e0b" : "#22d3ee"} opacity={0.9} style={{ animation: waiting.length ? "pw-blink 1.5s infinite" : undefined }} />
                  <text x={iso(...TERMINAL)[0]} y={iso(...TERMINAL)[1] + 18} fill="#a78bfa" fontSize={10} textAnchor="middle">Approval terminal{waiting.length ? ` · ${waiting.length} waiting` : ""}</text>
                </g>
                {/* Testing laboratory */}
                <g>
                  <IsoBox x={LAB[0] - 0.4} y={LAB[1] - 0.9} w={1.2} d={0.5} h={14} top="#064e3b" side="#022c22" stroke="#10b981" />
                  <text x={iso(LAB[0] - 0.4, LAB[1] - 1)[0]} y={iso(LAB[0] - 0.4, LAB[1] - 1)[1] - 18} fill="#10b981" fontSize={10}>Testing lab</text>
                </g>
                {/* Workstations (depth-sorted) */}
                {[...agents].sort((a, b) => { const [ax, ay] = slots.get(a.id)!; const [bx, by] = slots.get(b.id)!; return ax + ay - (bx + by); }).map((a) => {
                  const [sx, sy] = slots.get(a.id)!;
                  const monitors = !a.enabled ? 1 : a.level >= 3 ? 3 : a.level === 2 ? 2 : 1;
                  const busy = WORKING.includes(a.state);
                  const screen = a.state === "error" ? "#f43f5e" : busy ? "#22d3ee" : a.enabled && a.state !== "paused" ? "#1f3a4a" : "#14141f";
                  const [dx, dy] = iso(sx, sy);
                  return (
                    <g key={a.id} onClick={() => setSelected(a.id)} style={{ cursor: "pointer" }} opacity={a.enabled ? 1 : 0.55}>
                      {a.enabled && a.level >= 4 && <polygon points={pts([iso(sx - 0.9, sy - 0.6), iso(sx + 1.3, sy - 0.6), iso(sx + 1.3, sy + 1.3), iso(sx - 0.9, sy + 1.3)])} fill="none" stroke={a.color} strokeOpacity={0.5} strokeDasharray="2 3" />}
                      <IsoBox x={sx - 0.7} y={sy - 0.35} w={1.5} d={0.75} h={10} top={a.enabled ? "#2a2a40" : "#1a1a26"} side="#151522" stroke={selected === a.id ? "#a78bfa" : a.level >= 6 ? "#f59e0b" : undefined} />
                      {Array.from({ length: monitors }, (_, k) => {
                        const [mx, my] = iso(sx - 0.45 + k * 0.5, sy - 0.25);
                        return <rect key={k} x={mx - 8} y={my - 28} width={16} height={11} rx={1.5} fill={screen} stroke="#0e0e16" style={{ animation: a.state === "error" ? "pw-blink 0.9s infinite" : busy ? "pw-blink 2.4s infinite" : undefined }} />;
                      })}
                      {a.state === "error" && <text x={iso(sx, sy - 0.25)[0]} y={iso(sx, sy - 0.25)[1] - 30} fill="#f43f5e" fontSize={12} fontWeight={800} textAnchor="middle">⚠</text>}
                      {!a.enabled && <text x={dx} y={dy + 22} fill="#8d8da8" fontSize={9} textAnchor="middle">open slot</text>}
                      <text x={dx} y={dy + (a.enabled ? 26 : 33)} fill="#8d8da8" fontSize={9.5} textAnchor="middle" style={{ fontFamily: "ui-monospace, monospace" }}>{a.id}</text>
                    </g>
                  );
                })}
                {/* Avatars (top layer, move with CSS transitions) */}
                {agents.filter((a) => a.enabled).map((a) => {
                  const [x, y] = iso(...target(a));
                  const label = a.state === "idle" ? null : STATE_LABEL[a.state];
                  return (
                    <g key={a.id} onClick={() => setSelected(a.id)} style={{ cursor: "pointer", transform: `translate(${x}px, ${y}px)`, transition: "transform 1.6s cubic-bezier(.4,0,.2,1)" }}>
                      {selected === a.id && <ellipse cx={0} cy={0} rx={22} ry={9} fill="none" stroke="#a78bfa" strokeWidth={2} />}
                      <g transform="translate(-21,-42)"><AgentAvatar seed={a.seed} color={a.color} state={a.state} size={42} title={`${a.id} ${a.name} — ${STATE_LABEL[a.state]}`} /></g>
                      {label && (
                        <g transform="translate(0,-52)">
                          <rect x={-label.length * 3 - 6} y={-11} width={label.length * 6 + 12 + (a.simulated ? 26 : 0)} height={16} rx={8} fill="#0e0e16" stroke={a.state === "error" ? "#f43f5e" : a.state === "waiting_approval" ? "#f59e0b" : "#8b5cf6"} strokeOpacity={0.7} />
                          <text x={-label.length * 3} y={1} fill="#ececf5" fontSize={10}>{label}{a.simulated && <tspan fill="#f59e0b" fontWeight={700}> SIM</tspan>}</text>
                        </g>
                      )}
                    </g>
                  );
                })}
              </svg>
            </div>
          )}
          <div className="flex flex-wrap gap-1.5 border-t border-pw-line px-3 py-2">
            {(["idle", "researching", "designing", "developing", "collaborating", "quality_review", "waiting_approval", "error", "completed", "paused"] as AgentState[]).map((s) => <Tag key={s} tone={STATE_TONE[s]}>{STATE_LABEL[s]}</Tag>)}
            {env === "demo" && <span className="ml-auto text-[11px] text-pw-amber">States from simulated demo executions are marked SIM</span>}
          </div>
        </Panel>

        <div className="grid gap-3 md:grid-cols-2">
          <Panel title={`HQ level ${hq.level} · ${hq.name}`}>
            <div className="text-[12.5px] text-pw-muted">{usd(hq.net)} verified net collected revenue</div>
            <Bar value={hq.progress} className="mt-2 h-2" />
            <div className="mt-1 text-[11.5px] text-pw-muted">{hq.next ? `Next: ${hq.next.name} at ${usd(hq.next.milestoneUsd)} (${usd(Math.max(0, hq.next.milestoneUsd - hq.net))} to go)` : "Maximum level reached"}</div>
            <ul className="mt-3 space-y-0.5 text-[12.5px]">{hq.features.map((f) => <li key={f}>▸ {f}</li>)}</ul>
          </Panel>
          <Panel title="Milestones">
            <ol className="space-y-1 text-[12.5px]">
              {levels.map((l) => (
                <li key={l.level} className={cx("flex items-center justify-between rounded-md px-2 py-1", l.level === hq.level ? "bg-pw-violet/15" : l.level < hq.level ? "" : "opacity-50")}>
                  <span>{l.level <= hq.level ? "✓" : "🔒"} L{l.level} {l.name}</span>
                  <span className="tabular-nums text-pw-muted">{usd(l.milestoneUsd)}</span>
                </li>
              ))}
            </ol>
          </Panel>
        </div>
      </div>

      <aside className="min-w-0 space-y-3">
        {sel ? <Profile a={sel} onClose={() => setSelected(null)} /> : (
          <Panel title="Floor activity">
            {active.length === 0 ? <div className="text-[12.5px] text-pw-muted">All agents are at their desks. Nothing is executing right now.</div> : (
              <ul className="space-y-2">
                {active.map((a) => (
                  <li key={a.id}>
                    <button className="flex w-full items-center gap-2 text-left" onClick={() => setSelected(a.id)}>
                      <AgentAvatar seed={a.seed} color={a.color} state={a.state} size={28} />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[12.5px] font-semibold">{a.name} <span className="font-mono text-[10.5px] text-pw-muted">{a.id}</span></div>
                        <div className="truncate text-[11.5px] text-pw-muted">{a.task ?? STATE_LABEL[a.state]}</div>
                      </div>
                      <Tag tone={STATE_TONE[a.state]}>{STATE_LABEL[a.state]}</Tag>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-3 text-[11.5px] text-pw-muted">Select any agent on the floor to open their live operational profile.</div>
          </Panel>
        )}
      </aside>
    </div>
  );
}

function Profile({ a, onClose }: { a: HqAgent; onClose: () => void }) {
  const span = a.nextLevelTasks !== null ? Math.max(1, a.nextLevelTasks - a.prevLevelTasks) : 1;
  return (
    <Panel title="Live operational profile" action={<button onClick={onClose} className="text-[12px] text-pw-muted hover:text-pw-fg" aria-label="Close profile">✕</button>} className="xl:sticky xl:top-20">
      <div className="flex items-center gap-3">
        <AgentAvatar seed={a.seed} color={a.color} state={a.state} size={56} />
        <div className="min-w-0">
          <div className="font-display text-[17px] font-bold">{a.name}</div>
          <div className="font-mono text-[11px] text-pw-violet-hi">{a.id}</div>
          <div className="truncate text-[12px] text-pw-muted">{a.title} · {a.deptName}</div>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        <Tag tone={STATE_TONE[a.state]}>{STATE_LABEL[a.state]}</Tag>
        {a.simulated && <SimTag />}
        <Tag tone="violet">L{a.level} · {a.rank}</Tag>
      </div>
      {!a.enabled ? (
        <div className="mt-3 text-[12.5px] text-pw-muted">Specialist template — not activated. Activation requires CEO approval and available agent slots. <Link href="/workforce/agents#recruit" className="text-pw-cyan">Recruitment Center →</Link></div>
      ) : (
        <>
          <div className="mt-3">
            <div className="flex justify-between text-[11.5px] text-pw-muted"><span>{a.xp} XP</span><span>{a.nextLevelTasks !== null ? `${a.approved}/${a.nextLevelTasks} approved tasks to L${a.level + 1}` : "Max rank"}</span></div>
            <Bar value={a.nextLevelTasks !== null ? (a.approved - a.prevLevelTasks) / span : 1} className="mt-1" />
          </div>
          <dl className="mt-3 grid grid-cols-2 gap-2 text-[12px]">
            <div className="col-span-2"><dt className="text-pw-muted">Current project</dt><dd className="truncate">{a.project ?? "—"}</dd></div>
            <div className="col-span-2"><dt className="text-pw-muted">Current task</dt><dd className="truncate">{a.task ?? "—"}</dd></div>
            <div><dt className="text-pw-muted">Approved today</dt><dd className="tabular-nums">{a.todayApproved}</dd></div>
            <div><dt className="text-pw-muted">Quality score</dt><dd className="tabular-nums">{a.quality ?? "—"}</dd></div>
            <div><dt className="text-pw-muted">Revenue contribution</dt><dd className="tabular-nums text-pw-emerald">{usd(a.revenue)}</dd></div>
            <div><dt className="text-pw-muted">Workstation</dt><dd>{a.workstation}</dd></div>
          </dl>
        </>
      )}
      <div className="mt-3">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-pw-muted">Badges</div>
        <div className="mt-1 flex flex-wrap gap-1">{a.badges.length ? a.badges.map((b) => <Tag key={b} tone="amber">★ {b.replace(/_/g, " ")}</Tag>) : <span className="text-[12px] text-pw-muted">None yet</span>}</div>
      </div>
      <div className="mt-3">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-pw-muted">Upgrade history</div>
        <ul className="mt-1 space-y-0.5 text-[12px]">{a.upgrades.slice(0, 5).map((u, i) => <li key={i}><span className="text-pw-muted">{ago(u.at)}</span> · {u.text}</li>)}</ul>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        {a.enabled && <ActionButton action="pause_agent" input={{ id: a.id, paused: !a.paused }} variant={a.paused ? "success" : "danger"}>{a.paused ? "Resume agent" : "Pause agent"}</ActionButton>}
        <Link href={`/workforce/agents/${a.id}`} className={cx(btn.base, btn.ghost)}>Full profile →</Link>
      </div>
    </Panel>
  );
}
