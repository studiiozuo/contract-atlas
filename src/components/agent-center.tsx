"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { motion } from "framer-motion";
import type { AgentConfig, AgentRun, AgentStatus, Approval, Finding, Job } from "@/lib/types";
import { DIVISIONS, type AgentDefinition, type Division } from "@/lib/agents/registry";
import { Badge, Btn, Card, Empty, inputCls, cn, type Tone } from "./ui";
import { api } from "./client-utils";
import { ago, dateTime } from "@/lib/format";

export interface AgentView {
  def: AgentDefinition;
  config: AgentConfig;
  status: AgentStatus;
  missing: string[];
  currentTask?: string;
  completed: number;
  findings: number;
  costMonth: number;
  tokensMonth: number;
  errorRate: number;
  lastActive?: string;
  recentRuns: AgentRun[];
  queued: number;
}

const STATUS_TONE: Record<AgentStatus, Tone> = { active: "pos", researching: "accent", analyzing: "accent", awaiting_approval: "warn", completed: "pos", paused: "neutral", offline: "neutral", error: "neg" };
const STATUS_LABEL: Record<AgentStatus, string> = { active: "Active", researching: "Researching", analyzing: "Analyzing", awaiting_approval: "Awaiting approval", completed: "Completed", paused: "Paused", offline: "Offline", error: "Error" };

function Avatar({ def, status, size = 34 }: { def: AgentDefinition; status: AgentStatus; size?: number }) {
  const busy = status === "researching" || status === "analyzing";
  const dim = status === "offline" || status === "paused";
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      {busy && <motion.span className="absolute inset-0 rounded-full border-2" style={{ borderColor: `hsl(${def.avatar.hue} 70% 55%)` }} animate={{ scale: [1, 1.25], opacity: [0.8, 0] }} transition={{ duration: 1.4, repeat: Infinity }} />}
      <div className={cn("grid h-full w-full place-items-center rounded-full text-[11px] font-bold text-white", dim && "grayscale opacity-50")} style={{ background: `linear-gradient(135deg, hsl(${def.avatar.hue} 65% 45%), hsl(${(def.avatar.hue + 40) % 360} 60% 35%))` }}>
        {def.avatar.initials}
      </div>
      <span className={cn("absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-panel", { pos: "bg-pos", accent: "bg-accent", warn: "bg-warn", neg: "bg-neg", neutral: "bg-muted" }[STATUS_TONE[status]])} />
    </div>
  );
}

export function AgentCenter({ agents, approvals, findings, opportunities, queue }: { agents: AgentView[]; approvals: Approval[]; findings: Finding[]; opportunities: { id: string; title: string }[]; queue: Job[] }) {
  const [view, setView] = useState<"grid" | "hq">("grid");
  const [open, setOpen] = useState<string | null>(null);
  const selected = agents.find((a) => a.def.id === open);
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <Btn variant={view === "grid" ? "primary" : "default"} onClick={() => setView("grid")}>Agent roster</Btn>
        <Btn variant={view === "hq" ? "primary" : "default"} onClick={() => setView("hq")}>Intelligence HQ</Btn>
        <span className="text-[11px] text-muted">{agents.filter((a) => a.status === "offline").length} offline (missing keys) · {agents.filter((a) => a.status === "paused").length} paused · {queue.filter((q) => q.status === "pending").length} queued jobs</span>
      </div>

      {view === "grid" ? (
        <div className="overflow-x-auto rounded-md border border-line bg-panel">
          <table className="w-full text-xs">
            <thead className="text-left text-[10.5px] uppercase tracking-wide text-muted">
              <tr className="border-b border-line">
                <th className="px-3 py-1.5">Agent</th>
                <th className="px-2">Status</th>
                <th className="px-2">Current task</th>
                <th className="px-2 text-right">Completed</th>
                <th className="px-2 text-right">Findings</th>
                <th className="px-2 text-right">Cost (mo)</th>
                <th className="px-2 text-right">Tokens (mo)</th>
                <th className="px-2 text-right">Error rate</th>
                <th className="px-2">Last active</th>
                <th className="px-2" />
              </tr>
            </thead>
            <tbody>
              {agents.map((a) => (
                <tr key={a.def.id} className="border-b border-line/60 hover:bg-panel-2">
                  <td className="px-3 py-1.5">
                    <div className="flex items-center gap-2">
                      <Avatar def={a.def} status={a.status} />
                      <div>
                        <div className="font-medium">{a.def.number} · {a.def.name}</div>
                        <div className="line-clamp-1 text-[10.5px] text-muted">{a.def.role}</div>
                      </div>
                    </div>
                  </td>
                  <td className="px-2"><Badge tone={STATUS_TONE[a.status]} title={a.missing.length ? `Missing: ${a.missing.join(", ")}` : undefined}>{STATUS_LABEL[a.status]}</Badge></td>
                  <td className="px-2 text-muted">{a.currentTask ?? (a.queued ? `${a.queued} queued` : "—")}</td>
                  <td className="num px-2 text-right">{a.completed}</td>
                  <td className="num px-2 text-right">{a.findings}</td>
                  <td className="num px-2 text-right">${a.costMonth.toFixed(2)} <span className="text-muted">/ {a.config.monthlyBudgetUsd}</span></td>
                  <td className="num px-2 text-right">{a.tokensMonth.toLocaleString()}</td>
                  <td className={cn("num px-2 text-right", a.errorRate > 0.2 && "text-neg")}>{Math.round(a.errorRate * 100)}%</td>
                  <td className="px-2 text-muted">{ago(a.lastActive)}</td>
                  <td className="px-2"><Btn onClick={() => setOpen(a.def.id)}>Manage</Btn></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <HQ agents={agents} onOpen={setOpen} />
      )}

      {selected && <AgentDrawer a={selected} opportunities={opportunities} onClose={() => setOpen(null)} />}

      <div className="grid gap-3 xl:grid-cols-2">
        <Card title={`Human approval queue (${approvals.length})`}>
          <div id="approvals" />
          {approvals.length ? approvals.map((ap) => <ApprovalItem key={ap.id} ap={ap} />) : <Empty>Nothing awaiting approval. Drafted communications and proposals land here; nothing is sent or submitted automatically.</Empty>}
        </Card>
        <div className="space-y-3">
          <Card title="Unreviewed findings">
            {findings.length ? (
              <ul className="max-h-96 space-y-1.5 overflow-y-auto">
                {findings.map((f) => <FindingItem key={f.id} f={f} name={agents.find((a) => a.def.id === f.agentId)?.def.name} />)}
              </ul>
            ) : (
              <Empty>No unreviewed findings</Empty>
            )}
          </Card>
          <Card title="Task queue">
            {queue.length ? (
              <ul className="space-y-1 text-xs">
                {queue.map((j) => (
                  <li key={j.id} className="flex justify-between gap-2">
                    <span>{agents.find((a) => a.def.id === j.agentId)?.def.name} · {j.task}</span>
                    <span className="text-muted"><Badge tone={j.status === "failed" ? "neg" : j.status === "running" ? "accent" : "neutral"}>{j.status}</Badge> {dateTime(j.runAfter)} {j.lastError && `· ${j.lastError.slice(0, 60)}`}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty>Queue empty. Scheduled agents are enqueued by the cron endpoint.</Empty>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}

function HQ({ agents, onOpen }: { agents: AgentView[]; onOpen: (id: string) => void }) {
  const divisions = Object.entries(DIVISIONS) as [Division, string][];
  return (
    <div className="grid gap-2 md:grid-cols-3">
      {divisions.map(([key, label]) => (
        <div key={key} className={cn("relative overflow-hidden rounded-md border border-line bg-panel p-3", key === "command" && "md:col-span-3")} style={{ backgroundImage: "linear-gradient(var(--grid) 1px, transparent 1px), linear-gradient(90deg, var(--grid) 1px, transparent 1px)", backgroundSize: "24px 24px" }}>
          <div className="mb-2 text-[10.5px] font-semibold uppercase tracking-wider text-muted">{label}</div>
          <div className="flex flex-wrap gap-3">
            {agents.filter((a) => a.def.division === key).map((a) => (
              <button key={a.def.id} onClick={() => onOpen(a.def.id)} className="flex w-28 flex-col items-center gap-1 rounded border border-line bg-panel/90 p-2 text-center hover:border-accent">
                <Avatar def={a.def} status={a.status} size={40} />
                <div className="line-clamp-1 text-[11px] font-medium">{a.def.name}</div>
                <Badge tone={STATUS_TONE[a.status]}>{STATUS_LABEL[a.status]}</Badge>
                <div className="line-clamp-1 text-[10px] text-muted">{a.currentTask ?? ago(a.lastActive)}</div>
              </button>
            ))}
          </div>
        </div>
      ))}
      <p className="text-[10.5px] text-muted md:col-span-3">Avatars animate only while a backend run is in progress. Offline agents are missing a required API key; nothing is simulated.</p>
    </div>
  );
}

function AgentDrawer({ a, opportunities, onClose }: { a: AgentView; opportunities: { id: string; title: string }[]; onClose: () => void }) {
  const router = useRouter();
  const [task, setTask] = useState(a.def.tasks[0].id);
  const [oppId, setOppId] = useState("");
  const [budget, setBudget] = useState(String(a.config.monthlyBudgetUsd));
  const [schedule, setSchedule] = useState(a.config.schedule ?? "");
  const [priorities, setPriorities] = useState(a.config.priorities.join("\n"));
  const [msg, setMsg] = useState("");
  const [log, setLog] = useState<AgentRun | null>(a.recentRuns[0] ?? null);
  const needsOpp = a.def.tasks.find((t) => t.id === task)?.needsOpportunity;
  const cfg = async (patch: Record<string, unknown>, done: string) => {
    try {
      await api("/api/agents/config", "PATCH", { id: a.def.id, ...patch });
      setMsg(done);
      router.refresh();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Error");
    }
  };
  const start = async (queue: boolean) => {
    setMsg(queue ? "Queuing…" : "Running… (this can take a minute for AI/web research tasks)");
    try {
      const r = await api<{ run?: AgentRun }>("/api/agents/run", "POST", { agentId: a.def.id, task, input: needsOpp ? { opportunityId: oppId } : {}, queue });
      if (r.run) {
        setLog(r.run);
        setMsg(`Run ${r.run.status}${r.run.error ? `: ${r.run.error}` : ""}`);
      } else setMsg("Queued; the worker will pick it up.");
      router.refresh();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Error");
    }
  };
  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-black/40" onClick={onClose}>
      <div className="h-full w-full max-w-xl overflow-y-auto border-l border-line bg-panel p-4" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start gap-3">
          <Avatar def={a.def} status={a.status} size={44} />
          <div className="flex-1">
            <div className="text-base font-semibold">{a.def.number} · {a.def.name}</div>
            <div className="text-xs text-muted">{a.def.role}</div>
            <Badge tone={STATUS_TONE[a.status]}>{STATUS_LABEL[a.status]}</Badge> {a.missing.length > 0 && <span className="text-[11px] text-warn">Missing: {a.missing.join(", ")} (<Link href="/integrations" className="underline">Integrations</Link>)</span>}
          </div>
          <Btn variant="ghost" onClick={onClose}>✕</Btn>
        </div>
        <div className="mt-3 grid gap-2 text-xs">
          <div><span className="text-muted">Responsibilities:</span> {a.def.responsibilities.join("; ")}</div>
          <div><span className="text-muted">Authorised tools:</span> {a.def.tools.join(", ")}</div>
          <div><span className="text-muted">Input:</span> <code>{a.def.input}</code> <span className="text-muted">Output:</span> <code>{a.def.output}</code></div>
          <div><span className="text-muted">Source verification:</span> {a.def.verification}</div>
        </div>

        <div className="mt-4 space-y-2 rounded border border-line p-3">
          <div className="text-[10.5px] font-semibold uppercase tracking-wider text-muted">Assign task</div>
          <select value={task} onChange={(e) => setTask(e.target.value)} className={inputCls}>
            {a.def.tasks.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
          </select>
          {needsOpp && (
            <select value={oppId} onChange={(e) => setOppId(e.target.value)} className={inputCls}>
              <option value="">Choose opportunity…</option>
              {opportunities.map((o) => <option key={o.id} value={o.id}>{o.title.slice(0, 90)}</option>)}
            </select>
          )}
          <div className="flex gap-2">
            <Btn variant="primary" disabled={(needsOpp && !oppId) || a.status === "offline"} onClick={() => start(false)}>Start now</Btn>
            <Btn disabled={(needsOpp && !oppId) || a.status === "offline"} onClick={() => start(true)}>Queue</Btn>
            <Btn onClick={() => cfg({ paused: !a.config.paused }, a.config.paused ? "Resumed" : "Paused")}>{a.config.paused ? "Resume agent" : "Pause agent"}</Btn>
          </div>
          {msg && <div className="text-[11px] text-muted">{msg}</div>}
        </div>

        <div className="mt-3 space-y-2 rounded border border-line p-3 text-xs">
          <div className="text-[10.5px] font-semibold uppercase tracking-wider text-muted">Configuration</div>
          <label className="flex items-center justify-between gap-2">Monthly budget (USD) <input value={budget} onChange={(e) => setBudget(e.target.value)} type="number" className={cn(inputCls, "w-24")} /></label>
          <label className="flex items-center justify-between gap-2">Schedule (cron, UTC; blank = manual) <input value={schedule} onChange={(e) => setSchedule(e.target.value)} placeholder="0 10 * * *" className={cn(inputCls, "w-36 font-mono")} /></label>
          <label className="block">Research priorities (one per line)
            <textarea value={priorities} onChange={(e) => setPriorities(e.target.value)} rows={3} className={inputCls} />
          </label>
          <Btn onClick={() => cfg({ monthlyBudgetUsd: Number(budget), schedule, priorities: priorities.split("\n").map((s) => s.trim()).filter(Boolean) }, "Configuration saved")}>Save configuration</Btn>
          <div className="text-[10.5px] text-muted">This month: ${a.costMonth.toFixed(2)} · {a.tokensMonth.toLocaleString()} tokens. Runs are skipped once the budget is reached.</div>
        </div>

        <div className="mt-3 rounded border border-line p-3">
          <div className="mb-1 text-[10.5px] font-semibold uppercase tracking-wider text-muted">Recent runs</div>
          {a.recentRuns.length ? (
            <ul className="space-y-1 text-xs">
              {a.recentRuns.map((r) => (
                <li key={r.id}>
                  <button className="flex w-full justify-between gap-2 text-left hover:text-accent" onClick={() => setLog(r)}>
                    <span>{r.task} · <Badge tone={r.status === "succeeded" ? "pos" : r.status === "failed" ? "neg" : "warn"}>{r.status}</Badge></span>
                    <span className="text-muted">{dateTime(r.startedAt)} · ${r.costUsd.toFixed(3)}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>No runs yet</Empty>
          )}
          {log && (
            <div className="mt-2 rounded bg-panel-2 p-2 font-mono text-[10.5px]">
              {log.log.map((l, i) => <div key={i} className={l.level === "error" ? "text-neg" : l.level === "warn" ? "text-warn" : "text-muted"}>{l.at.slice(11, 19)} {l.message}</div>)}
              {log.output !== undefined && <pre className="mt-1 max-h-48 overflow-auto whitespace-pre-wrap">{JSON.stringify(log.output, null, 2).slice(0, 3000)}</pre>}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function ApprovalItem({ ap }: { ap: Approval }) {
  const router = useRouter();
  const [content, setContent] = useState(ap.content);
  const [msg, setMsg] = useState("");
  const decide = async (status: "approved" | "rejected") => {
    await api(`/api/approvals/${ap.id}`, "PATCH", { status, content });
    setMsg(status === "approved" ? (ap.kind === "communication" ? "Approved. Copy it into your email client to send; Contract Atlas does not send messages." : "Approved") : "Rejected");
    router.refresh();
  };
  return (
    <div className="mb-2 rounded border border-line p-2 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-1">
        <span className="font-medium">{ap.title}</span>
        <span className="flex items-center gap-1"><Badge tone="warn">{ap.kind}</Badge>{ap.opportunityId && <Link href={`/opportunities/${ap.opportunityId}`} className="text-accent">opportunity</Link>}</span>
      </div>
      {ap.to && <div className="text-[10.5px] text-muted">To: {ap.to}</div>}
      <textarea value={content} onChange={(e) => setContent(e.target.value)} rows={ap.kind === "proposal" ? 6 : 8} className={cn(inputCls, "mt-1 font-mono")} />
      <div className="mt-1 flex items-center gap-2">
        <Btn variant="primary" onClick={() => decide("approved")}>Approve</Btn>
        <Btn variant="danger" onClick={() => decide("rejected")}>Reject</Btn>
        <Btn variant="ghost" onClick={() => navigator.clipboard.writeText(content)}>Copy</Btn>
        {ap.kind === "proposal" && <Link href="/proposals" className="text-accent">Open in Proposal Studio</Link>}
        <span className="text-[10.5px] text-muted">{msg}</span>
      </div>
    </div>
  );
}

function FindingItem({ f, name }: { f: Finding; name?: string }) {
  const router = useRouter();
  return (
    <li className="flex items-start justify-between gap-2 text-xs">
      <div>
        <div className="flex items-center gap-1.5">
          <Badge tone={f.kind === "risk" ? "neg" : f.isPrediction ? "accent" : f.kind === "amendment" ? "warn" : "neutral"}>{f.isPrediction ? "prediction" : f.kind.replace("_", " ")}</Badge>
          {f.opportunityId ? <Link href={`/opportunities/${f.opportunityId}`} className="font-medium hover:text-accent">{f.title}</Link> : <span className="font-medium">{f.title}</span>}
        </div>
        <div className="text-[11px] text-muted">{f.detail}</div>
        <div className="text-[10.5px] text-muted">
          {name} · {ago(f.at)} · sources:{" "}
          {f.sources.map((s, i) => (s.url ? <a key={i} href={s.url} target="_blank" rel="noreferrer" className="mr-1 text-accent">{s.label}</a> : <span key={i} className="mr-1">{s.label}</span>))}
        </div>
      </div>
      <Btn variant="ghost" onClick={() => api(`/api/findings/${f.id}`, "PATCH").then(() => router.refresh())}>✓</Btn>
    </li>
  );
}
