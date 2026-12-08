"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { ComplianceStatus, Opportunity, PipelineStage, Requirement } from "@/lib/types";
import { PIPELINE_STAGES } from "@/lib/types";
import { Badge, Btn, inputCls, cn } from "./ui";
import { api } from "./client-utils";
import { date } from "@/lib/format";

function useAct() {
  const router = useRouter();
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const act = async (fn: () => Promise<unknown>, done = "Done") => {
    setBusy(true);
    setMsg("Working…");
    try {
      await fn();
      setMsg(done);
      router.refresh();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
    }
    setBusy(false);
  };
  return { msg, busy, act };
}

export function AgentActions({ oppId, restricted }: { oppId: string; restricted?: boolean }) {
  const { msg, busy, act } = useAct();
  const run = (agentId: string, task: string, input: Record<string, unknown> = {}) =>
    act(async () => {
      const r = await api<{ run: { status: string; error?: string; log: { message: string }[] } }>("/api/agents/run", "POST", { agentId, task, input: { opportunityId: oppId, ...input } });
      if (r.run.status === "failed") throw new Error(r.run.error);
      if (r.run.status === "skipped") throw new Error(r.run.log.at(-1)?.message ?? "Skipped");
    }, "Finished");
  const ai = restricted ? "Restricted: excluded from AI processing" : undefined;
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <Btn disabled={busy || restricted} title={ai} onClick={() => run("document-intel", "extract")}>Extract requirements</Btn>
      <Btn disabled={busy} onClick={() => run("eligibility-analyst", "check")}>Check eligibility</Btn>
      <Btn disabled={busy || restricted} title={ai} onClick={() => run("risk-intel", "analyze")}>AI executive analysis</Btn>
      <Btn disabled={busy} onClick={() => run("competitive-intel", "assess")}>Assess competition</Btn>
      <Btn disabled={busy || restricted} title={ai} onClick={() => run("supplier-intel", "discover")}>Find suppliers</Btn>
      <Btn disabled={busy || restricted} title={ai} onClick={() => run("business-dev", "draft-clarification")}>Draft clarification</Btn>
      <Btn disabled={busy || restricted} title={ai} onClick={() => run("proposal-architect", "draft")} variant="primary">Generate proposal draft</Btn>
      {msg && <span className="text-[11px] text-muted">{msg}</span>}
    </div>
  );
}

export function StageControl({ opp }: { opp: Opportunity }) {
  const { msg, act } = useAct();
  const [stage, setStage] = useState<PipelineStage | "">(opp.pipelineStage ?? "");
  const [reason, setReason] = useState(opp.lossReason ?? "");
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <select
        value={stage}
        onChange={(e) => {
          const s = e.target.value as PipelineStage;
          setStage(s);
          if (s !== "Lost") act(() => api(`/api/opportunities/${opp.id}`, "PATCH", { pipelineStage: s }), "Stage updated");
        }}
        className={cn(inputCls, "w-auto")}
      >
        <option value="">Not in pipeline</option>
        {PIPELINE_STAGES.map((s) => <option key={s}>{s}</option>)}
      </select>
      {stage === "Lost" && (
        <>
          <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason for loss (price, eligibility, technical…)" className={cn(inputCls, "w-64")} />
          <Btn onClick={() => act(() => api(`/api/opportunities/${opp.id}`, "PATCH", { pipelineStage: "Lost", lossReason: reason }), "Recorded")}>Record loss</Btn>
        </>
      )}
      <Btn variant="ghost" onClick={() => act(() => api(`/api/opportunities/${opp.id}`, "PATCH", { saved: !opp.saved }))}>{opp.saved ? "★ Saved" : "☆ Save"}</Btn>
      {opp.sourceUrl && <Btn variant="ghost" onClick={() => act(() => api(`/api/opportunities/${opp.id}`, "PATCH", { markVerified: true }), "Verification timestamp updated")}>Mark re-verified on source</Btn>}
      {opp.verificationClass === "prospect_lead" && opp.sourceUrl && (
        <Btn onClick={() => act(() => api(`/api/opportunities/${opp.id}`, "PATCH", { verificationClass: "verified_open", markVerified: true }), "Marked verified")}>Confirm as open solicitation</Btn>
      )}
      {msg && <span className="text-[11px] text-muted">{msg}</span>}
    </div>
  );
}

const STATUS_TONE: Record<ComplianceStatus, "pos" | "warn" | "neg" | "neutral"> = { verified_compliant: "pos", pending_verification: "warn", not_compliant: "neg", not_applicable: "neutral" };

export function ComplianceMatrix({ oppId, reqs }: { oppId: string; reqs: Requirement[] }) {
  const { msg, act } = useAct();
  const [text, setText] = useState("");
  const [mand, setMand] = useState(true);
  const [cat, setCat] = useState("other");
  const groups: [string, Requirement[]][] = [["Mandatory", reqs.filter((r) => r.mandatory)], ["Optional", reqs.filter((r) => !r.mandatory)]];
  return (
    <div className="space-y-3">
      {groups.map(([label, list]) => (
        <div key={label}>
          <div className="mb-1 text-[10.5px] uppercase tracking-wider text-muted">{label} ({list.length})</div>
          {list.length === 0 ? (
            <div className="text-[11px] text-muted">None recorded.</div>
          ) : (
            <table className="w-full text-xs">
              <tbody>
                {list.map((r) => (
                  <tr key={r.id} className="border-b border-line/60 align-top">
                    <td className="py-1.5 pr-2">
                      <div>{r.text}</div>
                      <div className="mt-0.5 text-[10.5px] text-muted">
                        <Badge>{r.category.replace("_", " ")}</Badge>{" "}
                        {r.citation ? (
                          <>
                            {r.citation.documentName ?? "Document"} § {r.citation.section ?? "?"}{" "}
                            {r.citation.quote && (
                              <span title={r.citation.quote} className={r.citation.quoteVerified ? "text-pos" : "text-warn"}>
                                {r.citation.quoteVerified ? "✓ quote verified" : "⚠ quote not found verbatim"}
                              </span>
                            )}{" "}
                            {r.citation.url && <a href={r.citation.url} target="_blank" rel="noreferrer" className="text-accent">source</a>}
                          </>
                        ) : (
                          "no citation"
                        )}
                        {r.complianceNote && <span> · {r.complianceNote}</span>}
                      </div>
                      {r.citation?.quote && <blockquote className="mt-1 border-l-2 border-line pl-2 text-[11px] italic text-muted">“{r.citation.quote}”</blockquote>}
                    </td>
                    <td className="w-44 py-1.5">
                      <select
                        value={r.compliance}
                        onChange={(e) => act(() => api(`/api/opportunities/${oppId}`, "PATCH", { requirement: { id: r.id, compliance: e.target.value, note: "Set manually by founder" } }), "Updated")}
                        className={cn(inputCls, "w-full", r.compliance === "verified_compliant" && "text-pos", r.compliance === "not_compliant" && "text-neg", r.compliance === "pending_verification" && "text-warn")}
                      >
                        <option value="verified_compliant">Verified compliant</option>
                        <option value="pending_verification">Pending verification</option>
                        <option value="not_compliant">Not compliant</option>
                        <option value="not_applicable">Not applicable</option>
                      </select>
                      <div className="mt-0.5 text-right"><Badge tone={STATUS_TONE[r.compliance]}>{r.compliance.replace("_", " ")}</Badge></div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-1.5 border-t border-line pt-2">
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Add a requirement manually" className={cn(inputCls, "w-72")} />
        <select value={cat} onChange={(e) => setCat(e.target.value)} className={cn(inputCls, "w-auto")}>
          {["registration", "certification", "set_aside", "past_performance", "insurance", "bonding", "security", "domestic_sourcing", "technical", "delivery", "pricing", "submission", "other"].map((c) => <option key={c}>{c}</option>)}
        </select>
        <label className="flex items-center gap-1 text-xs"><input type="checkbox" checked={mand} onChange={(e) => setMand(e.target.checked)} /> mandatory</label>
        <Btn disabled={text.length < 3} onClick={() => act(() => api(`/api/opportunities/${oppId}`, "PATCH", { addRequirement: { text, mandatory: mand, category: cat } }).then(() => setText("")), "Added")}>Add</Btn>
        {msg && <span className="text-[11px] text-muted">{msg}</span>}
      </div>
    </div>
  );
}

export function DocumentsPanel({ opp }: { opp: Opportunity }) {
  const { msg, act } = useAct();
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [text, setText] = useState("");
  const [kind, setKind] = useState("solicitation");
  return (
    <div className="space-y-2">
      {opp.documents.length === 0 && <div className="text-[11px] text-muted">No documents stored.</div>}
      <ul className="space-y-1">
        {opp.documents.map((d) => (
          <li key={d.id} className="flex items-center justify-between gap-2 text-xs">
            <span>
              <Badge>{d.kind}</Badge> {d.url ? <a href={d.url} target="_blank" rel="noreferrer" className="text-accent">{d.name}</a> : d.name}
            </span>
            <span className="text-[10.5px] text-muted">{d.text ? `${d.text.length.toLocaleString()} chars extracted` : "link only"} · {date(d.addedAt)}</span>
          </li>
        ))}
      </ul>
      <details className="rounded border border-line p-2">
        <summary className="cursor-pointer text-xs">Add public document text (RFP, SOW, PWS, amendment, pricing schedule)</summary>
        <div className="mt-2 space-y-1.5">
          <div className="grid grid-cols-3 gap-1.5">
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Document name" className={inputCls} />
            <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="Source URL (optional)" className={inputCls} />
            <select value={kind} onChange={(e) => setKind(e.target.value)} className={inputCls}>
              {["solicitation", "sow", "pws", "amendment", "pricing", "evaluation", "attachment", "other"].map((k) => <option key={k}>{k}</option>)}
            </select>
          </div>
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={6} placeholder="Paste the document text. Only public, non-controlled documents." className={inputCls} />
          <input
            type="file"
            accept=".txt,.md,.csv,.html"
            className="text-xs"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (f) {
                setName(name || f.name);
                setText(await f.text());
              }
            }}
          />
          <p className="text-[10.5px] text-muted">Plain-text files load in the browser. For PDFs, copy the text or use Supabase Storage + the document pipeline described in docs/ARCHITECTURE.md.</p>
          <Btn disabled={!name} onClick={() => act(() => api(`/api/opportunities/${opp.id}`, "PATCH", { addDocument: { name, url: url || undefined, text: text || undefined, kind } }).then(() => { setName(""); setUrl(""); setText(""); }), "Document stored")}>Store document</Btn>
          {msg && <span className="ml-2 text-[11px] text-muted">{msg}</span>}
        </div>
      </details>
    </div>
  );
}

export function TasksPanel({ opp }: { opp: Opportunity }) {
  const { msg, act } = useAct();
  const [title, setTitle] = useState("");
  const [due, setDue] = useState("");
  const [dep, setDep] = useState("");
  return (
    <div className="space-y-1.5">
      {opp.tasks.length === 0 && <div className="text-[11px] text-muted">No tasks. Run AI executive analysis to generate a prioritised action plan, or add tasks manually.</div>}
      {opp.tasks.map((t) => {
        const blocked = t.dependsOn?.some((d) => !opp.tasks.find((x) => x.id === d)?.done);
        return (
          <label key={t.id} className={cn("flex items-start gap-2 text-xs", t.done && "text-muted line-through")}>
            <input type="checkbox" checked={t.done} disabled={blocked && !t.done} onChange={(e) => act(() => api(`/api/opportunities/${opp.id}`, "PATCH", { task: { id: t.id, done: e.target.checked } }))} />
            <span className="flex-1">
              {t.title}
              <span className="ml-1 text-[10.5px] text-muted">
                {t.due && `due ${date(t.due)}`} {t.agentId && `· ${t.agentId}`} {blocked && "· blocked by dependency"}
              </span>
            </span>
          </label>
        );
      })}
      <div className="flex flex-wrap gap-1.5 border-t border-line pt-2">
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="New task" className={cn(inputCls, "w-60")} />
        <input type="date" value={due} onChange={(e) => setDue(e.target.value)} className={cn(inputCls, "w-auto")} />
        <select value={dep} onChange={(e) => setDep(e.target.value)} className={cn(inputCls, "w-40")}>
          <option value="">No dependency</option>
          {opp.tasks.map((t) => <option key={t.id} value={t.id}>after: {t.title.slice(0, 30)}</option>)}
        </select>
        <Btn disabled={!title} onClick={() => act(() => api(`/api/opportunities/${opp.id}`, "PATCH", { task: { title, due: due ? new Date(due).toISOString() : undefined, dependsOn: dep ? [dep] : undefined } }).then(() => setTitle("")), "Task added")}>Add task</Btn>
        {msg && <span className="text-[11px] text-muted">{msg}</span>}
      </div>
    </div>
  );
}

export function SignalsEditor({ opp }: { opp: Opportunity }) {
  const { msg, act } = useAct();
  const s = opp.signals;
  const patch = (p: Record<string, unknown>) => act(() => api(`/api/opportunities/${opp.id}`, "PATCH", { signals: p }), "Score updated");
  return (
    <div className="flex flex-wrap items-center gap-3 text-xs">
      <label className="flex items-center gap-1">Competition
        <select value={s.competition} onChange={(e) => patch({ competition: e.target.value })} className={cn(inputCls, "w-auto")}>
          {["unknown", "low", "medium", "high"].map((c) => <option key={c}>{c}</option>)}
        </select>
      </label>
      <label className="flex items-center gap-1"><input type="checkbox" checked={!!s.inHouseCapability} onChange={(e) => patch({ inHouseCapability: e.target.checked })} /> In-house capability</label>
      <label className="flex items-center gap-1"><input type="checkbox" checked={!!s.incumbentKnown} onChange={(e) => patch({ incumbentKnown: e.target.checked })} /> Known incumbent</label>
      <label className="flex items-center gap-1">Prep days
        <input type="number" defaultValue={s.prepDaysRequired ?? ""} onBlur={(e) => e.target.value && patch({ prepDaysRequired: Number(e.target.value) })} className={cn(inputCls, "w-16")} />
      </label>
      {msg && <span className="text-[11px] text-muted">{msg}</span>}
    </div>
  );
}
