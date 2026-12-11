"use client";
import { Ago, When } from "./time";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Pause, Play, RefreshCw, RotateCcw, XCircle } from "lucide-react";
import { api, errText } from "../api";
import { Badge, Button, Card, CardHeader, cn, Empty, PageHeader, statusTone, Table } from "../ui";
import { PixelAvatar } from "./pixel-avatar";
import { num, usd } from "@/lib/format";
import type { AgentTask } from "@/lib/db/types";

export interface AgentRow {
  key: string; number: string; name: string; role: string; department_name: string; avatar: { skin: string; hair: string; shirt: string; accent: string };
  status: string; paused: boolean; xp: number; level: number; cur: number; next: number; progress: number; tasks_completed: number; tasks_failed: number;
  api_tokens: number; api_cost_usd: number; operating_cost_usd: number; last_active_at: string | null; current_task: string | null;
}
const TABS = ["queued", "running", "waiting_dependencies", "blocked", "waiting_approval", "dead_letter", "failed", "succeeded", "cancelled"] as const;
const RETRYABLE = ["dead_letter", "failed", "blocked", "cancelled"];
const CANCELLABLE = ["queued", "waiting_dependencies", "blocked", "waiting_approval", "running"];

export function Workforce({ agents, tasks, canOperate }: { agents: AgentRow[]; tasks: AgentTask[]; canOperate: boolean }) {
  const router = useRouter();
  const [tab, setTab] = useState<(typeof TABS)[number]>(() => (tasks.some((t) => t.status === "dead_letter") ? "dead_letter" : "queued"));
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => {
    const t = setInterval(() => document.visibilityState === "visible" && router.refresh(), 5000);
    return () => clearInterval(t);
  }, [router]);

  async function run(id: string, fn: () => Promise<unknown>, ok: string) {
    setBusy(id);
    setMsg(null);
    try {
      await fn();
      setMsg({ ok: true, text: ok });
      router.refresh();
    } catch (e) {
      setMsg({ ok: false, text: errText(e) });
    } finally {
      setBusy(null);
    }
  }
  const counts = Object.fromEntries(TABS.map((s) => [s, tasks.filter((t) => t.status === s).length]));
  const shown = tasks.filter((t) => t.status === tab);
  const nameOf = (k: string) => agents.find((a) => a.key === k)?.name ?? k;

  return (
    <div>
      <PageHeader n="04" title="Agent Workforce" sub="Twelve specialised agents. Status, XP and cost come from real task execution — nothing here is simulated."
        action={canOperate && <Button disabled={!!busy} onClick={() => run("tick", () => api("/api/workforce/tick", { method: "POST" }), "Ran one orchestration cycle")}><RefreshCw size={15} className={busy === "tick" ? "animate-spin" : ""} /> Run cycle</Button>} />
      {msg && <p role="status" className={cn("mb-3 whitespace-pre-line text-xs", msg.ok ? "text-accent" : "text-err")}>{msg.text}</p>}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
        {agents.map((a) => (
          <Card key={a.key} className={cn("p-3.5", a.paused && "opacity-75")}>
            <div className="flex items-start gap-3">
              <PixelAvatar avatar={a.avatar} size={44} title={`${a.name} avatar`} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <Link href={`/agents/${a.key}`} className="font-display font-semibold hover:text-accent">{a.name}</Link>
                  <span className="num text-[10px] text-muted">#{a.number}</span>
                  <span className="num ml-auto text-xs text-accent-2">LV {a.level}</span>
                </div>
                <div className="truncate text-xs text-muted">{a.role} · {a.department_name}</div>
                <div className="mt-1 flex flex-wrap gap-1">
                  <Badge tone={statusTone(a.status)}>{a.status.replace(/_/g, " ")}</Badge>
                  {a.paused && <Badge tone="yellow">paused</Badge>}
                </div>
              </div>
            </div>
            <div className="mt-3">
              <div className="flex justify-between text-[10px] text-muted"><span>XP {num(a.xp)}</span><span>next LV at {num(a.next)}</span></div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-line/60" role="progressbar" aria-label={`${a.name} XP progress`} aria-valuenow={Math.round(a.progress * 100)} aria-valuemin={0} aria-valuemax={100}>
                <div className="h-full rounded-full bg-accent-2" style={{ width: `${a.progress * 100}%` }} />
              </div>
            </div>
            <dl className="num mt-3 grid grid-cols-3 gap-x-2 gap-y-1.5 text-[11px]">
              <div><dt className="text-muted">Done</dt><dd>{num(a.tasks_completed)}</dd></div>
              <div><dt className="text-muted">Failed</dt><dd className={a.tasks_failed ? "text-err" : ""}>{num(a.tasks_failed)}</dd></div>
              <div><dt className="text-muted">Tokens</dt><dd>{num(a.api_tokens)}</dd></div>
              <div><dt className="text-muted">API cost</dt><dd>{usd(a.api_cost_usd, 4)}</dd></div>
              <div><dt className="text-muted">Op. cost</dt><dd>{usd(a.operating_cost_usd, 4)}</dd></div>
              <div><dt className="text-muted">Active</dt><dd><Ago iso={a.last_active_at} /></dd></div>
            </dl>
            <div className="mt-2 truncate text-[11px] text-muted">Current: <span className="num text-fg">{a.current_task ?? "—"}</span></div>
            <div className="mt-3 flex gap-2">
              {canOperate && (
                <Button size="sm" variant={a.paused ? "primary" : "warn"} disabled={!!busy} onClick={() => run(a.key, () => api(`/api/agents/${a.key}`, { method: "POST", json: { paused: !a.paused } }), `${a.name} ${a.paused ? "resumed" : "paused"}`)}>
                  {a.paused ? <><Play size={13} /> Resume</> : <><Pause size={13} /> Pause</>}
                </Button>
              )}
              <Link href={`/agents/${a.key}`}><Button size="sm" variant="ghost">Profile →</Button></Link>
            </div>
          </Card>
        ))}
      </div>

      <Card className="mt-5">
        <CardHeader title="Task queue" sub="Durable queue: dependencies, retries with backoff, dead-letter. Latest 300 tasks." />
        <div className="flex gap-1 overflow-x-auto border-b border-line/70 px-3 py-2" role="tablist">
          {TABS.map((s) => (
            <button key={s} role="tab" aria-selected={tab === s} onClick={() => setTab(s)} className={cn("whitespace-nowrap rounded-md px-2.5 py-1 text-xs", tab === s ? "bg-accent/15 text-accent" : "text-muted hover:text-fg")}>
              {s.replace(/_/g, " ")} <span className="num">{counts[s]}</span>
            </button>
          ))}
        </div>
        {shown.length === 0 ? (
          <div className="p-4"><Empty title={`No ${tab.replace(/_/g, " ")} tasks`} /></div>
        ) : (
          <Table head={["Task", "Agent", "Prio", "Retries", "Error", "Run after", "Deadline", "Cost", "Created", ""]}>
            {shown.map((t) => (
              <tr key={t.id} className="align-top">
                <td className="num text-xs">{t.task_type}</td>
                <td className="text-xs">{nameOf(t.agent_key)}</td>
                <td className="num text-xs">{t.priority}</td>
                <td className="num text-xs">{t.retry_count}/{t.max_retries}</td>
                <td className="max-w-[280px] text-xs text-err"><span className="line-clamp-3 break-words" title={t.error ?? ""}>{t.error ?? ""}</span></td>
                <td className="num whitespace-nowrap text-xs"><Ago iso={t.run_after} /></td>
                <td className="num whitespace-nowrap text-xs"><When iso={t.deadline} /></td>
                <td className="num text-xs">{usd(t.cost_usd, 4)}</td>
                <td className="num whitespace-nowrap text-xs"><Ago iso={t.created_at} /></td>
                <td className="whitespace-nowrap">
                  {canOperate && RETRYABLE.includes(t.status) && <Button size="sm" disabled={!!busy} onClick={() => run(t.id, () => api(`/api/tasks/${t.id}`, { method: "POST", json: { action: "retry" } }), "Task re-queued")}><RotateCcw size={12} /> Retry</Button>}
                  {canOperate && CANCELLABLE.includes(t.status) && <Button size="sm" variant="ghost" disabled={!!busy} onClick={() => run(t.id, () => api(`/api/tasks/${t.id}`, { method: "POST", json: { action: "cancel" } }), "Task cancelled")}><XCircle size={12} /> Cancel</Button>}
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
    </div>
  );
}
