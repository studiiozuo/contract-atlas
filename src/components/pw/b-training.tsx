"use client";
// Supervised prompt revision: draft a new prompt version for an agent. Drafts are checked
// server-side (guardrail block intact, no attempts to widen permissions or limits), then must
// pass an evaluation run and a human prompt_deployment approval before they go live.
import { useState } from "react";
import { useAct } from "./act";
import { btn, cx, input } from "./ui";

export type PromptAgent = { id: string; name: string; version: number; prompt: string };

export function PromptProposalForm({ agents, guardrails }: { agents: PromptAgent[]; guardrails: string }) {
  const { run, busy, error } = useAct();
  const [id, setId] = useState(agents[0]?.id ?? "");
  const cur = agents.find((a) => a.id === id);
  const [title, setTitle] = useState("");
  const [prompt, setPrompt] = useState(cur?.prompt ?? "");
  const [done, setDone] = useState<string | null>(null);
  const intact = prompt.includes(guardrails.trim());
  if (!cur) return <p className="text-[12px] text-pw-muted">No agents.</p>;
  return (
    <form
      className="space-y-3"
      onSubmit={async (e) => {
        e.preventDefault();
        setDone(null);
        const r = await run("propose_prompt", { agentId: id, title, prompt });
        if (r) {
          setDone(`Draft saved for ${cur.name}. Run a supervised evaluation below to send it for approval.`);
          setTitle("");
        }
      }}
    >
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <label className="space-y-1 text-[12px] text-pw-muted">
          Agent
          <select
            className={input}
            value={id}
            onChange={(e) => {
              const a = agents.find((x) => x.id === e.target.value);
              setId(e.target.value);
              setPrompt(a?.prompt ?? "");
              setDone(null);
            }}
          >
            {agents.map((a) => <option key={a.id} value={a.id}>{a.id} · {a.name} (v{a.version})</option>)}
          </select>
        </label>
        <label className="space-y-1 text-[12px] text-pw-muted">
          Revision title
          <input className={input} value={title} onChange={(e) => setTitle(e.target.value)} minLength={3} maxLength={120} required placeholder="e.g. Ask for brand colours before drafting" />
        </label>
      </div>
      <label className="block space-y-1 text-[12px] text-pw-muted">
        Proposed prompt (v{cur.version + 1}) — edit the role text; keep the guardrail block exactly as is
        <textarea className={cx(input, "min-h-64 font-mono text-[11.5px] leading-relaxed")} value={prompt} onChange={(e) => setPrompt(e.target.value)} minLength={20} maxLength={20000} required />
      </label>
      <div className={cx("text-[11.5px]", intact ? "text-pw-emerald" : "text-pw-red")}>
        {intact ? "✓ Guardrail block intact" : "✗ The guardrail block has been changed or removed — this draft will be rejected."}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={busy || !intact} className={cx(btn.base, btn.primary)}>{busy ? "Saving…" : "Save draft revision"}</button>
        <button type="button" className={cx(btn.base, btn.ghost)} onClick={() => setPrompt(cur.prompt)}>Reset to current</button>
      </div>
      {error && <p className="text-[12px] text-pw-red">{error}</p>}
      {done && <p className="text-[12px] text-pw-emerald">{done}</p>}
    </form>
  );
}
