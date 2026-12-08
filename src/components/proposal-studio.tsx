"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { ProposalDoc } from "@/lib/types";
import { mdToHtml } from "@/lib/markdown";
import { Badge, Btn, Card, Empty, inputCls, cn } from "./ui";
import { api } from "./client-utils";
import { dateTime } from "@/lib/format";

export interface LibraryItem {
  id: string;
  kind: string;
  name: string;
  text: string;
  verified: boolean;
  addedAt: string;
}

const KINDS = ["Full proposal draft", "Government proposal", "Corporate proposal", "Technical response", "Executive summary", "Cover letter", "Capability statement", "Compliance matrix", "Pricing schedule", "Statement of work response", "Project execution plan", "Staffing plan", "Implementation schedule", "Commercial quotation", "Supplier introduction letter"];
const LIB_KINDS = ["Company information", "Capability statement", "Past performance", "Certification", "Resume", "Supplier quotation", "Pricing information", "Other"];

export function ProposalStudio({ docs, opportunities, library, initialId, aiReady }: { docs: ProposalDoc[]; opportunities: { id: string; title: string }[]; library: LibraryItem[]; initialId?: string; aiReady: boolean }) {
  const router = useRouter();
  const [sel, setSel] = useState<string | undefined>(initialId ?? docs[0]?.id);
  const doc = docs.find((d) => d.id === sel);
  const [ver, setVer] = useState<number | undefined>(doc?.versions.at(-1)?.version);
  const [edit, setEdit] = useState(false);
  const [text, setText] = useState("");
  const [msg, setMsg] = useState("");
  const [gen, setGen] = useState({ opportunityId: "", kind: KINDS[0] });
  const v = doc?.versions.find((x) => x.version === ver) ?? doc?.versions.at(-1);
  useEffect(() => {
    setVer(doc?.versions.at(-1)?.version);
    setEdit(false);
  }, [sel, doc?.versions.length]);

  const generate = async () => {
    setMsg("Drafting… (typically 30–90 seconds)");
    try {
      const r = await api<{ run: { status: string; error?: string; output?: { proposalId?: string }; log: { message: string }[] } }>("/api/agents/run", "POST", { agentId: "proposal-architect", task: "draft", input: { opportunityId: gen.opportunityId, kind: gen.kind } });
      if (r.run.status === "failed" || r.run.status === "skipped") throw new Error(r.run.error ?? r.run.log.at(-1)?.message);
      setMsg("Draft ready — awaiting your review");
      if (r.run.output?.proposalId) setSel(r.run.output.proposalId);
      router.refresh();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Error");
    }
  };

  return (
    <div className="grid gap-3 xl:grid-cols-[300px_1fr]">
      <div className="space-y-3">
        <Card title="Generate">
          <div className="space-y-1.5">
            <select value={gen.opportunityId} onChange={(e) => setGen({ ...gen, opportunityId: e.target.value })} className={inputCls}>
              <option value="">Opportunity…</option>
              {opportunities.map((o) => <option key={o.id} value={o.id}>{o.title.slice(0, 70)}</option>)}
            </select>
            <select value={gen.kind} onChange={(e) => setGen({ ...gen, kind: e.target.value })} className={inputCls}>
              {KINDS.map((k) => <option key={k}>{k}</option>)}
            </select>
            <Btn variant="primary" disabled={!gen.opportunityId || !aiReady} onClick={generate} title={aiReady ? undefined : "Set ANTHROPIC_API_KEY"}>Generate draft</Btn>
            {!aiReady && <div className="text-[10.5px] text-warn">Anthropic API key not configured.</div>}
            {msg && <div className="text-[11px] text-muted">{msg}</div>}
          </div>
        </Card>
        <Card title={`Documents (${docs.length})`} dense>
          {docs.length ? (
            <ul>
              {docs.map((d) => (
                <li key={d.id}>
                  <button onClick={() => setSel(d.id)} className={cn("w-full border-b border-line/60 px-3 py-1.5 text-left text-xs hover:bg-panel-2", sel === d.id && "bg-panel-2")}>
                    <div className="line-clamp-2 font-medium">{d.title}</div>
                    <div className="text-[10.5px] text-muted"><Badge tone={d.status === "approved" ? "pos" : d.status === "in_review" ? "warn" : "neutral"}>{d.status.replace("_", " ")}</Badge> v{d.versions.length} · {d.versions.at(-1)?.flags.length ?? 0} flags</div>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <div className="p-3"><Empty>No drafts yet</Empty></div>
          )}
        </Card>
        <Library items={library} />
      </div>

      <div>
        {doc && v ? (
          <Card
            title={`${doc.title} — v${v.version}`}
            action={
              <div className="flex flex-wrap items-center gap-1.5">
                <select value={v.version} onChange={(e) => setVer(Number(e.target.value))} className={cn(inputCls, "w-auto")}>
                  {doc.versions.map((x) => <option key={x.version} value={x.version}>v{x.version} · {x.author} · {dateTime(x.createdAt)}</option>)}
                </select>
                <a className="rounded border border-line px-2 py-1 text-xs" href={`/api/proposals/${doc.id}/export?format=md&version=${v.version}`}>MD</a>
                <a className="rounded border border-line px-2 py-1 text-xs" href={`/api/proposals/${doc.id}/export?format=docx&version=${v.version}`}>DOCX</a>
                <a className="rounded border border-line px-2 py-1 text-xs" href={`/api/proposals/${doc.id}/export?format=xlsx`} title="Compliance matrix + pricing workbook">XLSX</a>
                <a className="rounded border border-line px-2 py-1 text-xs" href={`/proposals/print?id=${doc.id}&v=${v.version}`} target="_blank">PDF</a>
              </div>
            }
          >
            {v.flags.length > 0 && (
              <div className="mb-3 rounded border border-warn/40 bg-warn/5 p-2 text-xs">
                <div className="font-medium text-warn">{v.flags.length} item(s) need evidence or input before this can be submitted</div>
                <ul className="mt-1 list-disc pl-4 text-muted">{v.flags.map((f) => <li key={f}>{f}</li>)}</ul>
              </div>
            )}
            <div className="mb-2 flex gap-1.5">
              {!edit ? (
                <Btn onClick={() => { setText(v.markdown); setEdit(true); }}>Edit (creates new version)</Btn>
              ) : (
                <>
                  <Btn variant="primary" onClick={async () => { await api(`/api/proposals/${doc.id}`, "PATCH", { markdown: text }); setEdit(false); router.refresh(); }}>Save version</Btn>
                  <Btn onClick={() => setEdit(false)}>Cancel</Btn>
                </>
              )}
              <Btn onClick={async () => { await api(`/api/proposals/${doc.id}`, "PATCH", { status: "approved" }); router.refresh(); }} disabled={doc.status === "approved"}>Mark reviewed & approved</Btn>
              <Btn variant="danger" onClick={async () => { if (confirm("Delete this document and all versions?")) { await api(`/api/proposals/${doc.id}`, "DELETE"); setSel(undefined); router.refresh(); } }}>Delete</Btn>
            </div>
            {edit ? (
              <textarea value={text} onChange={(e) => setText(e.target.value)} rows={30} className={cn(inputCls, "font-mono text-[12px]")} />
            ) : (
              <div className="prose-atlas text-[13px]" dangerouslySetInnerHTML={{ __html: mdToHtml(v.markdown) }} />
            )}
            <p className="mt-3 text-[10.5px] text-muted">Approval marks the draft as reviewed. Submission happens only through the buyer’s official channel, by you.</p>
          </Card>
        ) : (
          <Empty>Select or generate a document.</Empty>
        )}
      </div>
    </div>
  );
}

function Library({ items }: { items: LibraryItem[] }) {
  const router = useRouter();
  const [f, setF] = useState({ kind: LIB_KINDS[0], name: "", text: "", verified: false });
  const [msg, setMsg] = useState("");
  return (
    <Card title={`Company library (${items.length})`}>
      <ul className="mb-2 space-y-1 text-xs">
        {items.map((i) => (
          <li key={i.id} className="flex items-center justify-between gap-1">
            <span className="line-clamp-1">{i.kind}: {i.name}</span>
            <span className="flex shrink-0 gap-1">
              <button onClick={() => api("/api/library", "PATCH", { id: i.id, verified: !i.verified }).then(() => router.refresh())}><Badge tone={i.verified ? "pos" : "warn"}>{i.verified ? "verified" : "unverified"}</Badge></button>
              <button className="text-muted hover:text-neg" onClick={() => api("/api/library", "PATCH", { id: i.id, remove: true }).then(() => router.refresh())}>✕</button>
            </span>
          </li>
        ))}
      </ul>
      <div className="space-y-1.5">
        <select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })} className={inputCls}>{LIB_KINDS.map((k) => <option key={k}>{k}</option>)}</select>
        <input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Name" className={inputCls} />
        <textarea value={f.text} onChange={(e) => setF({ ...f, text: e.target.value })} rows={4} placeholder="Paste text, or load a .txt/.md file" className={inputCls} />
        <input type="file" accept=".txt,.md,.csv" className="text-[11px]" onChange={async (e) => { const file = e.target.files?.[0]; if (file) setF({ ...f, name: f.name || file.name, text: await file.text() }); }} />
        <label className="flex items-center gap-1 text-[11px]"><input type="checkbox" checked={f.verified} onChange={(e) => setF({ ...f, verified: e.target.checked })} /> I have verified this content is accurate</label>
        <Btn disabled={!f.name || !f.text} onClick={async () => { try { await api("/api/library", "POST", f); setF({ ...f, name: "", text: "" }); setMsg("Added"); router.refresh(); } catch (e) { setMsg(e instanceof Error ? e.message : "Error"); } }}>Add to library</Btn>
        {msg && <span className="ml-2 text-[11px] text-muted">{msg}</span>}
      </div>
    </Card>
  );
}
