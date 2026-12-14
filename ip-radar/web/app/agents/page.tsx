"use client";
import { Pause, Play, RotateCcw, XCircle } from "lucide-react";
import { useState } from "react";
import { AgentDot, Btn, Card, ErrorNote, Loading, Page, Stat, Table, Tabs, Tag } from "@/components/ui";
import { api, fmtMoney, fmtNum, timeAgo, useApi } from "@/lib/api";
import type { Agent, Task } from "@/lib/types";

type Resp = { agents: Agent[]; worker: { embedded: boolean; heartbeat: string | null }; llm: { configured: boolean; enabled: boolean; model: string; spend_this_month: number; budget: number } };
type Log = { id: number; ts: string; tool: string; caller: string; ok: boolean; error: string | null; duration_ms: number; tokens_in: number; tokens_out: number; cost_usd: number; summary: string | null };

function target(t: Task) {
  return t.target_type ? `${t.target_type} #${t.target_id}` : "—";
}

export default function Agents() {
  const { data, error, loading } = useApi<Resp>("/api/agents");
  const [tab, setTab] = useState<"tasks" | "tools">("tasks");
  const [filter, setFilter] = useState("");
  const tasks = useApi<{ items: Task[] }>(`/api/tasks?limit=150${filter ? `&status=${filter}` : ""}`);
  const logs = useApi<{ items: Log[] }>("/api/tool-logs?limit=150");
  const tot = (data?.agents ?? []).reduce((a, x) => ({ tin: a.tin + x.tokens_in, tout: a.tout + x.tokens_out, cost: a.cost + x.cost_usd, done: a.done + x.completed, fail: a.fail + x.failures }), { tin: 0, tout: 0, cost: 0, done: 0, fail: 0 });

  return (
    <Page title="Agent Workforce" subtitle="Twelve specialised agents working a shared, deduplicated task queue. Agents can recommend and prepare; humans approve, publish and spend.">
      <ErrorNote error={error} />
      {loading && !data ? <Loading /> : data && (
        <>
          <div className="mb-3 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
            <Stat label="Worker" value={data.worker.heartbeat ? "running" : "stopped"} hint={data.worker.heartbeat ? `heartbeat ${timeAgo(data.worker.heartbeat)}` : "start the backend with the embedded worker"} tone={data.worker.heartbeat ? "radar" : undefined} />
            <Stat label="Tasks completed" value={fmtNum(tot.done)} />
            <Stat label="Failed / blocked" value={fmtNum(tot.fail)} />
            <Stat label="LLM" value={data.llm.enabled ? "enabled" : "off"} hint={data.llm.configured ? data.llm.model : "no API key configured: templates only"} />
            <Stat label="Tokens (in / out)" value={`${fmtNum(tot.tin)} / ${fmtNum(tot.tout)}`} />
            <Stat label="LLM spend this month" value={fmtMoney(data.llm.spend_this_month, 2)} hint={`budget ${fmtMoney(data.llm.budget)}`} />
          </div>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {data.agents.map((a) => (
              <Card key={a.code} title={<span><span className="text-ink-3">{a.code}</span> {a.name}</span>} actions={<AgentDot status={a.status} />}>
                <p className="text-[12px] text-ink-2">{a.role}</p>
                <div className="mt-2 grid grid-cols-4 gap-2 text-center text-[11px]">
                  <div><div className="tabular text-[15px] font-semibold">{a.queued}</div><div className="text-ink-3">queued</div></div>
                  <div><div className="tabular text-[15px] font-semibold">{a.completed}</div><div className="text-ink-3">done</div></div>
                  <div><div className="tabular text-[15px] font-semibold">{a.failures}</div><div className="text-ink-3">failed</div></div>
                  <div><div className="tabular text-[15px] font-semibold">{fmtMoney(a.cost_usd, 2)}</div><div className="text-ink-3">cost</div></div>
                </div>
                <div className="mt-2 rounded-md border border-line bg-bg px-2 py-1.5 text-[11px]">
                  {a.current ? <>Working: <b>{a.current.type}</b> on {target(a.current)} · started {timeAgo(a.current.started_at)}</> :
                    a.last ? <span className="text-ink-2">Last: {a.last.type} on {target(a.last)} · {a.last.status} · {timeAgo(a.last.finished_at ?? a.last.created_at)}{a.last.error && <span className="block truncate text-[#ff9a9a]" title={a.last.error}>{a.last.error}</span>}</span> : <span className="text-ink-3">No tasks yet</span>}
                </div>
                <div className="mt-2 flex items-center justify-between">
                  <div className="flex flex-wrap gap-1">{a.tasks.map((t) => <Tag key={t}>{t}</Tag>)}</div>
                  {a.status === "paused" ? (
                    <Btn size="sm" icon={<Play size={12} />} onClick={() => api.post(`/api/agents/${a.code}/resume`)} success={`${a.name} resumed`}>Resume</Btn>
                  ) : (
                    <Btn size="sm" variant="ghost" icon={<Pause size={12} />} onClick={() => api.post(`/api/agents/${a.code}/pause`)} success={`${a.name} paused`}>Pause</Btn>
                  )}
                </div>
              </Card>
            ))}
          </div>
          <Card className="mt-3" pad={false} title={<Tabs value={tab} onChange={setTab} options={[{ value: "tasks", label: "Task queue" }, { value: "tools", label: "Tool call log" }]} />}
            actions={tab === "tasks" && (
              <select value={filter} onChange={(e) => setFilter(e.target.value)} className="rounded border border-line-2 bg-bg px-2 py-1 text-[12px]">
                <option value="">All statuses</option><option value="queued,running">Queued / running</option><option value="failed,blocked">Failed / blocked</option><option value="done">Done</option><option value="cancelled">Cancelled</option>
              </select>
            )}>
            {tab === "tasks" ? (
              <Table>
                <thead><tr><th>#</th><th>Agent</th><th>Task</th><th>Target</th><th>Status</th><th>Requested by</th><th>Tokens</th><th>Created</th><th></th></tr></thead>
                <tbody>
                  {(tasks.data?.items ?? []).map((t) => (
                    <tr key={t.id}>
                      <td className="tabular text-ink-2">{t.id}</td>
                      <td>{t.agent}</td>
                      <td>{t.type}</td>
                      <td className="text-[12px] text-ink-2">{target(t)}</td>
                      <td><Tag tone={t.status === "done" ? "radar" : t.status === "failed" || t.status === "blocked" ? "warn" : undefined}>{t.status}</Tag>
                        {t.error && <div className="max-w-[340px] truncate text-[11px] text-[#ff9a9a]" title={t.error}>{t.error}</div>}</td>
                      <td className="text-[12px] text-ink-2">{t.requested_by}</td>
                      <td className="tabular text-[12px]">{t.tokens_in + t.tokens_out ? fmtNum(t.tokens_in + t.tokens_out) : "—"}</td>
                      <td className="text-[12px] text-ink-3">{timeAgo(t.created_at)}</td>
                      <td>
                        {(t.status === "queued" || t.status === "blocked") && <Btn size="sm" variant="ghost" icon={<XCircle size={12} />} onClick={() => api.post(`/api/tasks/${t.id}/cancel`)}>Cancel</Btn>}
                        {(t.status === "failed" || t.status === "blocked" || t.status === "cancelled") && <Btn size="sm" variant="ghost" icon={<RotateCcw size={12} />} onClick={() => api.post(`/api/tasks/${t.id}/retry`)}>Retry</Btn>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            ) : (
              <Table>
                <thead><tr><th>When</th><th>Tool</th><th>Caller</th><th>Result</th><th>Duration</th><th>Tokens</th><th>Cost</th></tr></thead>
                <tbody>
                  {(logs.data?.items ?? []).map((l) => (
                    <tr key={l.id}>
                      <td className="text-[12px] text-ink-3">{timeAgo(l.ts)}</td>
                      <td className="font-mono text-[12px]">{l.tool}</td>
                      <td className="text-[12px]">{l.caller}</td>
                      <td className="max-w-[420px] text-[12px]">{l.ok ? <span className="text-ink-2">{l.summary}</span> : <span className="text-[#ff9a9a]">{l.error}</span>}</td>
                      <td className="tabular text-[12px]">{l.duration_ms} ms</td>
                      <td className="tabular text-[12px]">{l.tokens_in + l.tokens_out ? fmtNum(l.tokens_in + l.tokens_out) : "—"}</td>
                      <td className="tabular text-[12px]">{l.cost_usd ? fmtMoney(l.cost_usd, 4) : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}
          </Card>
        </>
      )}
    </Page>
  );
}
