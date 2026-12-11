import { promises as fs } from "node:fs";
import path from "node:path";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AGENT_BY_KEY, DEPARTMENTS } from "@/lib/agents";
import { db } from "@/lib/db/store";
import { ago, num, usd } from "@/lib/format";
import { requireSession } from "@/lib/page";
import { xpProgress } from "@/lib/views/agents";
import { PixelAvatar } from "@/components/agents/pixel-avatar";
import { AgentPauseButton } from "@/components/agents/agent-pause";
import { Badge, Card, CardHeader, Empty, PageHeader, Stat, statusTone, Table } from "@/components/ui";

export async function generateMetadata({ params }: { params: Promise<{ key: string }> }) {
  return { title: AGENT_BY_KEY[(await params).key]?.name ?? "Agent" };
}

async function promptText(file: string) {
  if (!/^[\w.-]+\.md$/.test(file)) return null;
  try {
    return await fs.readFile(path.join(process.cwd(), "agents", "prompts", file), "utf8");
  } catch {
    return null;
  }
}

export default async function Page({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  const def = AGENT_BY_KEY[key];
  if (!def) notFound();
  const s = await requireSession();
  const store = db();
  const [agent] = await store.list("agents", s.orgId, { agent_key: key });
  if (!agent) notFound();
  const [permissions, memories, tasks, events, achievements, prompt, guardrails] = await Promise.all([
    store.list("agent_permissions", s.orgId, { agent_id: agent.id }),
    store.list("agent_memories", s.orgId, { agent_id: agent.id }, { orderBy: "created_at", desc: true, limit: 30 }),
    store.list("agent_tasks", s.orgId, { agent_key: key }, { orderBy: "created_at", desc: true, limit: 50 }),
    store.list("agent_events", s.orgId, { agent_key: key }, { orderBy: "created_at", desc: true, limit: 50 }),
    store.list("agent_achievements", s.orgId, { agent_id: agent.id }),
    promptText(def.prompt),
    promptText("_shared-guardrails.md"),
  ]);
  const xp = xpProgress(agent.xp);
  const done = agent.tasks_completed + agent.tasks_failed;

  return (
    <div>
      <Link href="/agents" className="text-xs text-accent-2">← Agent Workforce</Link>
      <div className="mt-2 flex flex-wrap items-center gap-4">
        <PixelAvatar avatar={def.avatar} size={64} title={`${def.name} avatar`} />
        <div className="flex-1">
          <PageHeader n={`AGENT ${def.number}`} title={`${def.name} — ${def.role}`} sub={DEPARTMENTS[def.department]} />
        </div>
      </div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Badge tone={statusTone(agent.status)}>{agent.status.replace(/_/g, " ")}</Badge>
        {agent.paused && <Badge tone="yellow">paused</Badge>}
        {s.role !== "viewer" && <AgentPauseButton agentKey={key} paused={agent.paused} />}
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-8">
        <Stat label="Level" value={xp.level} tone="blue" sub={`${num(agent.xp)} XP / ${num(xp.next)}`} />
        <Stat label="Completed" value={num(agent.tasks_completed)} tone="accent" />
        <Stat label="Failed" value={num(agent.tasks_failed)} tone={agent.tasks_failed ? "err" : undefined} />
        <Stat label="Success rate" value={done ? `${Math.round((agent.tasks_completed / done) * 100)}%` : "—"} />
        <Stat label="API tokens" value={num(agent.api_tokens)} />
        <Stat label="API cost" value={usd(agent.api_cost_usd, 4)} />
        <Stat label="Operating cost" value={usd(agent.operating_cost_usd, 4)} tone="warn" />
        <Stat label="Last active" value={<span className="text-base">{ago(agent.last_active_at)}</span>} />
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader title="Definition" sub="Versioned in code (src/lib/agents.ts)" />
          <dl className="space-y-3 p-4 text-sm">
            <div><dt className="text-xs text-muted">Tools</dt><dd className="mt-1 flex flex-wrap gap-1">{def.tools.map((t) => <Badge key={t} tone="blue">{t}</Badge>)}</dd></div>
            <div><dt className="text-xs text-muted">Requires human approval for</dt><dd className="mt-1 flex flex-wrap gap-1">{def.requiresApprovalFor.length ? def.requiresApprovalFor.map((t) => <Badge key={t} tone="yellow">{t}</Badge>) : <span className="text-muted">— (no external actions)</span>}</dd></div>
            <div><dt className="text-xs text-muted">Task types</dt><dd className="num mt-1 flex flex-wrap gap-1 text-xs">{def.taskTypes.map((t) => <Badge key={t}>{t}</Badge>)}</dd></div>
            <div><dt className="text-xs text-muted">Status while working</dt><dd>{def.workingStatus}</dd></div>
            <div><dt className="text-xs text-muted">Metrics</dt><dd><pre className="num mt-1 max-h-40 overflow-auto whitespace-pre-wrap rounded-lg bg-panel-2 p-2 text-[11px]">{JSON.stringify(agent.metrics ?? {}, null, 2)}</pre></dd></div>
          </dl>
        </Card>
        <Card>
          <CardHeader title="Permissions" sub="agent_permissions — enforced per tool" />
          {permissions.length === 0 ? <div className="p-4"><Empty title="No explicit permissions" /></div> : (
            <Table head={["Tool", "Allowed", "Needs approval"]}>
              {permissions.map((p) => (
                <tr key={p.id}><td className="num text-xs">{p.tool}</td><td>{p.allowed ? <Badge tone="green">yes</Badge> : <Badge tone="red">no</Badge>}</td><td>{p.requires_approval ? <Badge tone="yellow">yes</Badge> : <span className="text-xs text-muted">no</span>}</td></tr>
              ))}
            </Table>
          )}
          <CardHeader title="Achievements" />
          <div className="flex flex-wrap gap-2 p-4">
            {achievements.length === 0 ? <span className="text-xs text-muted">None unlocked yet.</span> : achievements.map((a) => <Badge key={a.id} tone="green" className="normal-case">{a.title}</Badge>)}
          </div>
        </Card>
      </div>

      <Card className="mt-4">
        <CardHeader title="System prompt" sub={`agents/prompts/${def.prompt} + shared guardrails. External content is always fenced as untrusted data.`} />
        <details className="p-4" open>
          <summary className="cursor-pointer text-xs text-muted">{def.prompt}</summary>
          <pre className="num mt-2 max-h-96 overflow-auto whitespace-pre-wrap rounded-lg bg-panel-2 p-3 text-xs leading-relaxed">{prompt ?? "Prompt file not found."}</pre>
        </details>
        <details className="px-4 pb-4">
          <summary className="cursor-pointer text-xs text-muted">_shared-guardrails.md</summary>
          <pre className="num mt-2 max-h-96 overflow-auto whitespace-pre-wrap rounded-lg bg-panel-2 p-3 text-xs leading-relaxed">{guardrails ?? "Guardrails file not found."}</pre>
        </details>
      </Card>

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader title="Task history" sub="Latest 50" />
          {tasks.length === 0 ? <div className="p-4"><Empty title="No tasks yet" /></div> : (
            <Table head={["Task", "Status", "Retries", "Cost", "Created"]}>
              {tasks.map((t) => (
                <tr key={t.id} className="align-top">
                  <td className="text-xs"><div className="num">{t.task_type}</div>{t.error && <div className="mt-0.5 line-clamp-2 text-err">{t.error}</div>}</td>
                  <td><Badge tone={statusTone(t.status)}>{t.status.replace(/_/g, " ")}</Badge></td>
                  <td className="num text-xs">{t.retry_count}/{t.max_retries}</td>
                  <td className="num text-xs">{usd(t.cost_usd, 4)}</td>
                  <td className="num whitespace-nowrap text-xs">{ago(t.created_at)}</td>
                </tr>
              ))}
            </Table>
          )}
        </Card>
        <Card>
          <CardHeader title="Events" sub="Latest 50" />
          <ol className="max-h-[520px] overflow-y-auto px-4 py-2 text-xs">
            {events.length === 0 && <li className="py-4 text-center text-muted">No events yet.</li>}
            {events.map((e) => (
              <li key={e.id} className="border-b border-line/40 py-1.5">
                <div>{e.message}</div>
                <div className="num text-[10px] text-muted">{e.event_type} · {e.level} · {ago(e.created_at)}</div>
              </li>
            ))}
          </ol>
        </Card>
      </div>

      <Card className="mt-4">
        <CardHeader title="Memory" sub="Latest 30 entries the agent stored (used as context in later tasks)" />
        {memories.length === 0 ? <div className="p-4"><Empty title="No memories yet" /></div> : (
          <ul className="divide-y divide-line/50">
            {memories.map((m) => (
              <li key={m.id} className="px-4 py-2 text-xs">
                <div className="flex items-center gap-2"><Badge>{m.kind}</Badge><span className="num text-muted">importance {m.importance} · {ago(m.created_at)}</span></div>
                <p className="mt-1 whitespace-pre-wrap break-words">{m.content.slice(0, 1200)}</p>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
