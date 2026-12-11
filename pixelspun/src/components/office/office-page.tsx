"use client";
import { Ago, When } from "../agents/time";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { FlaskConical, Lock, Unlock } from "lucide-react";
import { api } from "../api";
import { Badge, Card, CardHeader, cn, PageHeader, statusTone } from "../ui";
import { PixelAvatar } from "../agents/pixel-avatar";
import type { AgentRow } from "../agents/workforce";
import type { OfficeAgent } from "./office-types";
import { num, usd } from "@/lib/format";
import type { Agent, OfficeUpgrade } from "@/lib/db/types";
import { AGENT_BY_KEY } from "@/lib/agents";

const VirtualOffice = dynamic(() => import("./virtual-office"), {
  ssr: false,
  loading: () => <div className="grid aspect-[16/10] w-full place-items-center rounded-lg bg-bg text-sm text-muted">Loading office…</div>,
});

interface Level { level: number; name: string; threshold: number; description: string }
interface Props {
  agents: AgentRow[]; lifetime: number; orgId: string; upgrades: OfficeUpgrade[]; levels: Level[];
  level: { current: Level; next: Level | null; progress: number };
}

export function OfficePage({ agents: initial, lifetime, level, levels, upgrades, orgId }: Props) {
  const [rows, setRows] = useState(initial);
  const [demo, setDemo] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [celebrate, setCelebrate] = useState(false);

  // Real statuses: poll the agents table every 5s.
  useEffect(() => {
    const t = setInterval(async () => {
      if (document.visibilityState !== "visible") return;
      const r = await api<{ agents: Agent[] }>("/api/agents").catch(() => null);
      if (!r) return;
      setRows((old) => old.map((a) => {
        const n = r.agents.find((x) => x.agent_key === a.key);
        if (!n) return a;
        const changedTask = n.current_task_id && n.status !== a.status;
        return { ...a, status: n.status, paused: n.paused, level: n.level, xp: n.xp, tasks_completed: n.tasks_completed, tasks_failed: n.tasks_failed, last_active_at: n.last_active_at, operating_cost_usd: n.operating_cost_usd, current_task: n.current_task_id ? (changedTask ? `task ${n.current_task_id.slice(0, 8)}` : a.current_task ?? `task ${n.current_task_id.slice(0, 8)}`) : null };
      }));
    }, 5000);
    return () => clearInterval(t);
  }, []);

  const lvlNum = level.current.level;
  // Celebrate once when the verified (payout-driven) office level increased since this browser last saw it.
  useEffect(() => {
    const k = `ps_office_level:${orgId}`;
    const seen = Number(localStorage.getItem(k) ?? 0);
    localStorage.setItem(k, String(lvlNum));
    if (seen && lvlNum > seen) {
      const on = setTimeout(() => setCelebrate(true), 0);
      const off = setTimeout(() => setCelebrate(false), 6000);
      return () => { clearTimeout(on); clearTimeout(off); };
    }
  }, [lvlNum, orgId]);

  const officeAgents: OfficeAgent[] = useMemo(() => rows.map((a) => ({
    key: a.key, name: a.name, role: a.role, department: AGENT_BY_KEY[a.key]?.department ?? "executive", status: a.status as OfficeAgent["status"],
    paused: a.paused, level: a.level, avatar: a.avatar, currentTask: a.current_task,
  })), [rows]);
  const sel = rows.find((a) => a.key === selected) ?? null;

  return (
    <div>
      <PageHeader n="05" title="Virtual Office" sub="Agents move and work according to real task events. Office upgrades unlock only from recorded received payouts and are cosmetic."
        action={
          <label className={cn("flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold tracking-wider", demo ? "border-warn/60 bg-warn/15 text-warn" : "border-line text-muted")}>
            <input type="checkbox" className="accent-[#FBBF24]" checked={demo} onChange={(e) => setDemo(e.target.checked)} />
            <FlaskConical size={14} /> DEMO MODE
          </label>
        } />
      {demo && (
        <div role="status" className="mb-3 rounded-lg border border-warn/60 bg-warn/15 px-3 py-2 text-center text-xs font-semibold tracking-wider text-warn">
          DEMONSTRATION MODE — Simulated activity — not real work. Statuses shown in the office are animated; the panels below show real data.
        </div>
      )}
      {celebrate && !demo && <div role="status" className="mb-3 rounded-lg border border-accent/60 bg-accent/10 px-3 py-2 text-center text-sm text-accent">Office upgraded to {level.current.name} — unlocked by verified received payouts.</div>}

      <div className="grid gap-4 xl:grid-cols-[1fr_320px]">
        <Card className="overflow-hidden p-2">
          <VirtualOffice agents={officeAgents} officeLevel={level.current.level} officeName={level.current.name} demoMode={demo} celebrate={celebrate && !demo} onSelectAgent={setSelected} selectedKey={selected} />
          <p className="px-1 pt-2 text-[11px] text-muted">Tap an agent to inspect it.</p>
        </Card>

        <Card>
          <CardHeader title={sel ? `${sel.name} — ${sel.role}` : "Agent details"} sub={sel ? sel.department_name : "Select an agent in the office"} />
          {sel ? (
            <div className="space-y-3 p-4 text-sm">
              <div className="flex items-center gap-3">
                <PixelAvatar avatar={sel.avatar} size={48} />
                <div>
                  <Badge tone={statusTone(sel.status)}>{sel.status.replace(/_/g, " ")}</Badge> {sel.paused && <Badge tone="yellow">paused</Badge>}
                  <div className="num mt-1 text-xs text-muted">LV {sel.level} · {num(sel.xp)} XP</div>
                </div>
              </div>
              <dl className="num grid grid-cols-2 gap-2 text-xs">
                <div><dt className="text-muted">Current task</dt><dd>{sel.current_task ?? "—"}</dd></div>
                <div><dt className="text-muted">Last active</dt><dd><Ago iso={sel.last_active_at} /></dd></div>
                <div><dt className="text-muted">Completed</dt><dd>{num(sel.tasks_completed)}</dd></div>
                <div><dt className="text-muted">Failed</dt><dd>{num(sel.tasks_failed)}</dd></div>
                <div><dt className="text-muted">Operating cost</dt><dd>{usd(sel.operating_cost_usd, 4)}</dd></div>
              </dl>
              {demo && <p className="text-[11px] text-warn">Demo mode animates the office only; these values are real.</p>}
              <Link href={`/agents/${sel.key}`} className="text-xs text-accent-2">Open full profile →</Link>
            </div>
          ) : (
            <ul className="divide-y divide-line/40 text-xs">
              {rows.map((a) => (
                <li key={a.key}>
                  <button onClick={() => setSelected(a.key)} className="flex w-full items-center gap-2 px-4 py-1.5 text-left hover:bg-panel-2">
                    <PixelAvatar avatar={a.avatar} size={22} /><span className="flex-1">{a.name}</span><Badge tone={statusTone(a.status)}>{a.status.replace(/_/g, " ")}</Badge>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card className="mt-4">
        <CardHeader title="Office progression" sub={`Lifetime received: ${usd(lifetime)} (recorded payouts only). Cosmetic only — upgrades never increase infrastructure spending.`} />
        <div className="p-4">
          <div className="mb-1 flex justify-between text-xs"><span className="font-semibold">L{level.current.level} {level.current.name}</span><span className="text-muted">{level.next ? `${usd(level.next.threshold - lifetime)} to ${level.next.name}` : "Top level"}</span></div>
          <div className="h-2 overflow-hidden rounded-full bg-line/60" role="progressbar" aria-label="Progress to next office level" aria-valuenow={Math.round(level.progress * 100)} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full rounded-full bg-accent" style={{ width: `${level.progress * 100}%` }} />
          </div>
          <ol className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
            {levels.map((l) => {
              const up = upgrades.find((u) => u.level === l.level);
              const unlocked = lifetime >= l.threshold;
              return (
                <li key={l.level} className={cn("rounded-lg border p-3 text-xs", l.level === level.current.level ? "border-accent/60 bg-accent/5" : "border-line")}>
                  <div className="flex items-center gap-2">
                    {unlocked ? <Unlock size={13} className="text-accent" /> : <Lock size={13} className="text-muted" />}
                    <span className="font-semibold">L{l.level} {l.name}</span>
                    <span className="num ml-auto text-muted">{usd(l.threshold, 0)}</span>
                  </div>
                  <p className="mt-1 text-muted">{l.description}</p>
                  {up && <p className="num mt-1 text-[10px] text-accent">Unlocked <When iso={up.unlocked_at} date /> at {usd(up.lifetime_received_usd)}</p>}
                </li>
              );
            })}
          </ol>
        </div>
      </Card>
    </div>
  );
}
