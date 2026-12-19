"use client";
// Agent workforce forms: custom agent creation and permission-change requests.
// Both route through the action endpoint; permission changes always become an approval.
import { useState } from "react";
import { useAct } from "./act";
import { btn, cx, input } from "./ui";

const SKILLS = ["research", "data", "design", "development", "automation", "copy", "sales", "qa", "delivery", "planning", "compliance", "finance"] as const;
const CATS = ["website_development", "graphic_design", "ai_automation", "social_media", "video_production", "seo", "data_entry", "research", "copywriting", "ecommerce", "business_intelligence"] as const;
const DEPTS = [
  ["executive", "Executive"],
  ["sales", "Sales & Business Development"],
  ["creative", "Creative Production"],
  ["engineering", "Software Engineering"],
  ["intelligence", "Research & Intelligence"],
  ["quality", "Quality & Compliance"],
] as const;

export type ToolOpt = { id: string; label: string; external: boolean; description: string };

function Chip({ on, children, onClick, warn }: { on: boolean; children: React.ReactNode; onClick: () => void; warn?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={cx(
        "rounded-full border px-2.5 py-1 text-[11.5px] transition",
        on ? (warn ? "border-pw-amber/60 bg-pw-amber/15 text-pw-amber" : "border-pw-violet/60 bg-pw-violet/15 text-pw-violet-hi") : "border-pw-line text-pw-muted hover:text-pw-fg",
      )}
    >
      {children}
    </button>
  );
}

const toggle = <T,>(arr: T[], v: T) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);

export function CustomAgentForm({ tools }: { tools: ToolOpt[] }) {
  const { run, busy, error } = useAct();
  const [name, setName] = useState("");
  const [title, setTitle] = useState("");
  const [department, setDept] = useState<string>("creative");
  const [skills, setSkills] = useState<string[]>(["copy"]);
  const [cats, setCats] = useState<string[]>([]);
  const [focus, setFocus] = useState("");
  const [sel, setSel] = useState<string[]>(["grok.generate", "deliverables.write"]);
  const [done, setDone] = useState<string | null>(null);
  return (
    <form
      className="space-y-3"
      onSubmit={async (e) => {
        e.preventDefault();
        setDone(null);
        const r = await run<{ id: string }>("create_custom_agent", { name, title, department, skills, categories: cats, focus, tools: sel });
        if (r) {
          setDone(`${r.id} created as a disabled template. Request activation in the Recruitment Center to put it to work.`);
          setName("");
          setTitle("");
          setFocus("");
        }
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1 text-[12px] text-pw-muted">
          Name
          <input className={input} value={name} onChange={(e) => setName(e.target.value)} minLength={2} maxLength={40} required placeholder="e.g. Lumen" />
        </label>
        <label className="space-y-1 text-[12px] text-pw-muted">
          Title
          <input className={input} value={title} onChange={(e) => setTitle(e.target.value)} minLength={2} maxLength={80} required placeholder="e.g. Email Sequence Writer" />
        </label>
      </div>
      <label className="block space-y-1 text-[12px] text-pw-muted">
        Department
        <select aria-label="Department" className={input} value={department} onChange={(e) => setDept(e.target.value)}>
          {DEPTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </label>
      <div className="space-y-1.5">
        <div className="text-[12px] text-pw-muted">Skills (at least one)</div>
        <div className="flex flex-wrap gap-1.5">{SKILLS.map((s) => <Chip key={s} on={skills.includes(s)} onClick={() => setSkills(toggle(skills, s))}>{s}</Chip>)}</div>
      </div>
      <div className="space-y-1.5">
        <div className="text-[12px] text-pw-muted">Service categories</div>
        <div className="flex flex-wrap gap-1.5">{CATS.map((s) => <Chip key={s} on={cats.includes(s)} onClick={() => setCats(toggle(cats, s))}>{s.replace(/_/g, " ")}</Chip>)}</div>
      </div>
      <label className="block space-y-1 text-[12px] text-pw-muted">
        Focus (becomes part of the system prompt; the guardrail block is always appended)
        <textarea className={cx(input, "min-h-20")} value={focus} onChange={(e) => setFocus(e.target.value)} minLength={10} maxLength={2000} required placeholder="What this agent specialises in and how it should approach work." />
      </label>
      <div className="space-y-1.5">
        <div className="text-[12px] text-pw-muted">Tools from the approved registry — amber tools act externally and always require approval</div>
        <div className="flex flex-wrap gap-1.5">
          {tools.map((t) => <Chip key={t.id} warn={t.external} on={sel.includes(t.id)} onClick={() => setSel(toggle(sel, t.id))}><span title={t.description}>{t.label}</span></Chip>)}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={busy || !skills.length} className={cx(btn.base, btn.primary)}>{busy ? "Creating…" : "Create agent template"}</button>
        <span className="text-[11.5px] text-pw-muted">New agents start disabled at Level 1 with a $0.50/task cost limit.</span>
      </div>
      {error && <p className="text-[12px] text-pw-red">{error}</p>}
      {done && <p className="text-[12px] text-pw-emerald">{done}</p>}
    </form>
  );
}

export type PermAgent = { id: string; name: string; tools: string[]; costLimitUsd: number; dailyTokenBudget: number };

export function PermissionChangeForm({ agents, tools, initialId }: { agents: PermAgent[]; tools: ToolOpt[]; initialId?: string }) {
  const { run, busy, error } = useAct();
  const [id, setId] = useState(initialId ?? agents[0]?.id ?? "");
  const cur = agents.find((a) => a.id === id);
  const [sel, setSel] = useState<string[]>(cur?.tools ?? []);
  const [cost, setCost] = useState(String(cur?.costLimitUsd ?? ""));
  const [tok, setTok] = useState(String(cur?.dailyTokenBudget ?? ""));
  const [done, setDone] = useState<string | null>(null);
  const pick = (nid: string) => {
    const a = agents.find((x) => x.id === nid);
    setId(nid);
    setSel(a?.tools ?? []);
    setCost(String(a?.costLimitUsd ?? ""));
    setTok(String(a?.dailyTokenBudget ?? ""));
    setDone(null);
  };
  if (!cur) return <p className="text-[12px] text-pw-muted">No agents.</p>;
  return (
    <form
      className="space-y-3"
      onSubmit={async (e) => {
        e.preventDefault();
        setDone(null);
        const input: Record<string, unknown> = { id };
        const toolsChanged = sel.length !== cur.tools.length || sel.some((t) => !cur.tools.includes(t));
        if (toolsChanged) input.tools = sel;
        if (Number(cost) !== cur.costLimitUsd) input.costLimitUsd = Number(cost);
        if (Number(tok) !== cur.dailyTokenBudget) input.dailyTokenBudget = Number(tok);
        const r = await run("request_permission_change", input);
        if (r) setDone("Request sent to the Approval Center. Nothing changes until you approve it there.");
      }}
    >
      {!initialId && (
        <label className="block space-y-1 text-[12px] text-pw-muted">
          Agent
          <select aria-label="Agent" className={input} value={id} onChange={(e) => pick(e.target.value)}>
            {agents.map((a) => <option key={a.id} value={a.id}>{a.id} · {a.name}</option>)}
          </select>
        </label>
      )}
      <div className="space-y-1.5">
        <div className="text-[12px] text-pw-muted">Tools</div>
        <div className="flex flex-wrap gap-1.5">
          {tools.map((t) => <Chip key={t.id} warn={t.external} on={sel.includes(t.id)} onClick={() => setSel(toggle(sel, t.id))}><span title={t.description}>{t.label}</span></Chip>)}
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1 text-[12px] text-pw-muted">
          Cost limit per task (USD, max 20)
          <input className={input} type="number" step="0.05" min={0} max={20} value={cost} onChange={(e) => setCost(e.target.value)} />
        </label>
        <label className="space-y-1 text-[12px] text-pw-muted">
          Daily token budget
          <input className={input} type="number" step="1000" min={1000} max={5000000} value={tok} onChange={(e) => setTok(e.target.value)} />
        </label>
      </div>
      <button type="submit" disabled={busy} className={cx(btn.base, btn.primary)}>{busy ? "Submitting…" : "Request permission change"}</button>
      {error && <p className="text-[12px] text-pw-red">{error}</p>}
      {done && <p className="text-[12px] text-pw-emerald">{done}</p>}
    </form>
  );
}
