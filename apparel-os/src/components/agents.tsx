"use client";
import Link from "next/link";
import { useState } from "react";
import { Pause, Play, RotateCcw, Settings2, Square, ListPlus, Activity } from "lucide-react";
import { api, useAction } from "@/lib/client";
import { Button, Field, Modal, Select, Textarea, useConfirm, Input } from "@/components/ui";
import type { AgentConfig, AgentTask, JobEvent } from "@/lib/types";
import type { AgentDef } from "@/lib/agents/registry";

export type AgentRow = AgentDef & { config: AgentConfig; state: "working" | "queued" | "idle" | "paused" | "stopped"; current: { id: string; label: string; progress: AgentTask["progress"]; entity?: AgentTask["entity"] } | null; queued: number; doneToday: number; failedToday: number; spendToday: number; lastEvent: JobEvent | null; nextRun: string | null };

export const STATE_TONE = { working: "blue", queued: "amber", idle: "gray", paused: "amber", stopped: "red" } as const;

function useAgentControls() {
  const { ask, node } = useConfirm();
  const act = useAction((v: { id: string; action: string }) => api("/api/agents", { body: v }), { success: "Done" });
  const retry = useAction((id: string) => api<{ retried: number }>("/api/tasks", { body: { action: "retry_failed", agentId: id } }), { success: (r) => (r.retried ? `${r.retried} failed task(s) re-queued` : "No failed tasks to retry") });
  return { act, retry, ask, node };
}

export function AssignModal({ agent, open, onOpenChange }: { agent: AgentDef; open: boolean; onOpenChange: (v: boolean) => void }) {
  const [kind, setKind] = useState(agent.tasks[0].kind);
  const [input, setInput] = useState("{}");
  const [err, setErr] = useState("");
  const act = useAction((v: { input: Record<string, unknown> }) => api("/api/agents", { body: { id: agent.id, action: "assign", kind, input: v.input } }), { success: "Task assigned", onDone: () => onOpenChange(false) });
  return (
    <Modal open={open} onOpenChange={onOpenChange} title={`Assign a task to ${agent.name}`} footer={<><Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button><Button variant="primary" loading={act.isPending} onClick={() => { try { const v = JSON.parse(input || "{}"); setErr(""); act.mutate({ input: v }); } catch { setErr("Input must be valid JSON"); } }}>Assign</Button></>}>
      <div className="space-y-3">
        <Field label="Task"><Select value={kind} onChange={(e) => setKind(e.target.value)}>{agent.tasks.map((t) => <option key={t.kind} value={t.kind}>{t.label} ({t.kind})</option>)}</Select></Field>
        <Field label="Input (JSON)" hint={err ? <span className="text-bad">{err}</span> : 'e.g. {"designId":"…"} or {"productId":"…"}; empty runs the default'}><Textarea className="font-mono text-xs" value={input} onChange={(e) => setInput(e.target.value)} /></Field>
      </div>
    </Modal>
  );
}

export function ConfigureModal({ agent, config, open, onOpenChange }: { agent: AgentDef; config: AgentConfig; open: boolean; onOpenChange: (v: boolean) => void }) {
  const [budget, setBudget] = useState(String(config.dailyBudgetUsd));
  const [schedule, setSchedule] = useState(config.schedule);
  const act = useAction(() => api("/api/agents", { body: { id: agent.id, action: "configure", config: { dailyBudgetUsd: Number(budget), schedule } } }), { success: "Agent configured", onDone: () => onOpenChange(false) });
  return (
    <Modal open={open} onOpenChange={onOpenChange} title={`Configure ${agent.name}`} description="Owner only. Schedules run on the server scheduler, with or without a Claude Code session." footer={<><Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button><Button variant="primary" loading={act.isPending} onClick={() => act.mutate(undefined as never)}>Save</Button></>}>
      <div className="space-y-3">
        <Field label="Daily AI budget (USD)" hint="The agent pauses paid AI calls when it reaches this; templates are used instead where possible."><Input type="number" min={0} step={0.5} value={budget} onChange={(e) => setBudget(e.target.value)} /></Field>
        <Field label="Schedule (cron, UTC)" hint={`Default: ${agent.defaultSchedule || "on demand"}. Leave empty for on-demand only.`}><Input className="font-mono" value={schedule} onChange={(e) => setSchedule(e.target.value)} placeholder="0 13 * * *" /></Field>
      </div>
    </Modal>
  );
}

export function AgentButtons({ a }: { a: AgentDef & { config: AgentConfig } }) {
  const { act, retry, ask, node } = useAgentControls();
  const [assign, setAssign] = useState(false);
  const [conf, setConf] = useState(false);
  const status = a.config.status;
  const s = "sm" as const;
  return (
    <div className="flex flex-wrap gap-1.5">
      {status === "stopped" && <Button size={s} variant="primary" onClick={() => act.mutate({ id: a.id, action: "start" })}><Play className="h-3.5 w-3.5" />Start</Button>}
      {status === "active" && <Button size={s} variant="outline" onClick={() => act.mutate({ id: a.id, action: "pause" })}><Pause className="h-3.5 w-3.5" />Pause</Button>}
      {status === "paused" && <Button size={s} variant="primary" onClick={() => act.mutate({ id: a.id, action: "resume" })}><Play className="h-3.5 w-3.5" />Resume</Button>}
      {status !== "stopped" && <Button size={s} variant="ghost" onClick={async () => { if (await ask({ title: `Stop ${a.name}?`, body: "Pending tasks are cancelled and scheduled runs stop until you start it again.", confirm: "Stop agent", tone: "danger" })) act.mutate({ id: a.id, action: "stop" }); }}><Square className="h-3.5 w-3.5" />Stop</Button>}
      <Button size={s} variant="ghost" onClick={() => retry.mutate(a.id)}><RotateCcw className="h-3.5 w-3.5" />Retry</Button>
      <Button size={s} variant="ghost" onClick={() => setConf(true)}><Settings2 className="h-3.5 w-3.5" />Configure</Button>
      <Button size={s} variant="ghost" onClick={() => setAssign(true)}><ListPlus className="h-3.5 w-3.5" />Assign Task</Button>
      <Link href={`/agents/${a.id}`}><Button size={s} variant="ghost"><Activity className="h-3.5 w-3.5" />View Activity</Button></Link>
      <AssignModal agent={a} open={assign} onOpenChange={setAssign} />
      {conf && <ConfigureModal agent={a} config={a.config} open={conf} onOpenChange={setConf} />}
      {node}
    </div>
  );
}

