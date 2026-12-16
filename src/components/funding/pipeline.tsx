"use client";
// Section B — Closing Pipeline: commander actions, Kanban with drag-and-drop, deal drawer with
// documents, tasks, objections and conversation history embedded.
import { useMemo, useState } from "react";
import { DndContext, PointerSensor, TouchSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { AlertTriangle, Flame, Sparkles } from "lucide-react";
import { DEAL_STAGES, EVIDENCE_STAGES, FUNDING_TYPE_LABEL, STAGE_LABEL, type DealStage } from "@/lib/funding/types";
import { B, call, cn, day, daysLeft, Drawer, inputCls, KV, Pill, ScorePill, Section, usd, agoText, type Deal, type S } from "./kit";
import { OutreachPanel } from "./outreach";

type Notify = (m: string, err?: boolean) => void;

function CommanderStrip({ s, openLead, openDeal, refresh, notify }: { s: S; openLead: (id: string) => void; openDeal: (id: string) => void; refresh: () => void; notify: Notify }) {
  const b = s.settings.commander;
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    try {
      await call("/api/funding/agents", { agentId: "funding-commander" });
      notify("Command cycle complete");
      refresh();
    } catch (e) {
      notify((e as Error).message, true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="border-b border-line px-3 py-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">Founder priorities</div>
          <div className="truncate text-[13px]">{b ? `${b.phase.label} · updated ${agoText(b.at)}` : "Commander has not run yet"}</div>
        </div>
        <B onClick={run} disabled={busy}>{busy ? "Running…" : "Refresh"}</B>
      </div>
      {b?.alerts.map((a) => (
        <div key={a} className="mb-1.5 flex items-start gap-1.5 rounded-md bg-warn/10 px-2.5 py-1.5 text-[12.5px] text-warn"><AlertTriangle size={14} className="mt-0.5 shrink-0" />{a}</div>
      ))}
      <ol className="space-y-1">
        {(b?.actions ?? []).slice(0, 6).map((a, i) => (
          <li key={i}>
            <button onClick={() => (a.dealId ? openDeal(a.dealId) : a.leadId ? openLead(a.leadId) : undefined)} className="flex w-full items-start gap-2 rounded-md border border-line bg-panel px-2.5 py-2 text-left active:bg-panel-2">
              <span className={cn("num mt-px w-4 shrink-0 text-[12px] font-semibold", a.priority === 1 ? "text-neg" : a.priority === 2 ? "text-warn" : "text-muted")}>{i + 1}</span>
              <span className="min-w-0 flex-1">
                <span className="block text-[13.5px] font-medium leading-snug">{a.title}</span>
                <span className="block text-[12px] leading-snug text-muted">{a.detail}</span>
              </span>
            </button>
          </li>
        ))}
        {b && !b.actions.length && <li className="text-[13px] text-muted">No urgent actions.</li>}
      </ol>
      {b && (
        <div className="mt-2.5 grid grid-cols-3 gap-x-3 gap-y-1.5 sm:grid-cols-6">
          {b.targets.map((t) => (
            <div key={t.label} className="min-w-0" title="Operational target, not a guaranteed result">
              <div className="flex justify-between text-[10.5px] text-muted"><span className="truncate">{t.label}</span><span className="num">{t.actual}/{t.target}</span></div>
              <div className="h-1 overflow-hidden rounded bg-panel-2"><div className={cn("h-full", t.actual >= t.target ? "bg-pos" : "bg-accent/70")} style={{ width: `${Math.min(100, (t.actual / t.target) * 100)}%` }} /></div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function DealCard({ d, score, onOpen }: { d: Deal; score?: S["leads"][number]["qualification"]; onOpen: () => void }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: d.id });
  const due = d.expectedCloseDate ?? d.decisionDeadline;
  const left = daysLeft(due);
  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      onClick={onOpen}
      style={transform ? { transform: `translate3d(${transform.x}px,${transform.y}px,0)` } : undefined}
      className={cn("touch-manipulation select-none rounded-md border bg-panel p-2.5 text-[12.5px]", d.hot ? "border-pos/60" : d.stalled ? "border-warn/50" : "border-line", isDragging && "z-50 opacity-90 shadow-xl shadow-black/50")}
    >
      <div className="flex items-center gap-1.5">
        {d.hot && <Flame size={13} className="shrink-0 text-pos" aria-label="Positive reply" />}
        <span className="min-w-0 flex-1 truncate text-[14px] font-medium">{d.name}</span>
        <ScorePill q={score} />
      </div>
      <div className="mt-1 flex justify-between text-muted">
        <span className="num text-fg">{usd(d.potentialAmount)}</span>
        <span className="truncate pl-2">{FUNDING_TYPE_LABEL[d.fundingType]}</span>
      </div>
      {d.nextAction && <div className="mt-1 line-clamp-2 leading-snug">{d.nextAction}</div>}
      <div className="mt-1.5 flex justify-between text-[11.5px] text-muted">
        <span>Last: {d.lastCommunicationAt ? agoText(d.lastCommunicationAt) : "none"}</span>
        <span className={cn(left !== null && left <= 3 && "text-warn")}>{due ? `${day(due)} · ${left}d` : "close date —"}</span>
      </div>
    </div>
  );
}

function Column({ stage, deals, scores, open }: { stage: DealStage; deals: Deal[]; scores: Map<string, S["leads"][number]["qualification"]>; open: (id: string) => void }) {
  const { setNodeRef, isOver } = useDroppable({ id: stage });
  const total = deals.reduce((a, d) => a + (d.potentialAmount ?? 0), 0);
  return (
    <div ref={setNodeRef} className={cn("flex w-[82vw] shrink-0 snap-start flex-col rounded-lg border bg-panel-2/40 sm:w-64", isOver ? "border-accent" : "border-line")}>
      <div className="flex items-center justify-between border-b border-line px-2.5 py-2">
        <span className="text-[12.5px] font-semibold">{STAGE_LABEL[stage]}{EVIDENCE_STAGES.includes(stage) && <span className="ml-1 text-[10.5px] font-normal text-muted">evidence req.</span>}</span>
        <span className="num text-[11.5px] text-muted">{deals.length} · {usd(total)}</span>
      </div>
      <div className="flex min-h-28 flex-col gap-1.5 p-1.5">{deals.map((d) => <DealCard key={d.id} d={d} score={scores.get(d.leadId)} onOpen={() => open(d.id)} />)}</div>
    </div>
  );
}

function EvidenceForm({ deal, stage, onCancel, onDone, notify }: { deal: Deal; stage: DealStage; onCancel: () => void; onDone: () => void; notify: Notify }) {
  const funded = stage === "funded";
  const [f, setF] = useState({ amount: String(deal.potentialAmount ?? ""), kind: funded ? "bank_confirmation" : "written_commitment", reference: "", confirmed: false });
  const submit = async () => {
    try {
      await call(`/api/funding/deals/${deal.id}`, { action: "move", stage, evidence: { kind: f.kind, reference: f.reference, amount: Number(f.amount), confirmedByFounder: f.confirmed } });
      notify(funded ? "Marked funded" : "Commitment recorded");
      onDone();
    } catch (e) {
      notify((e as Error).message, true);
    }
  };
  return (
    <Drawer open onClose={onCancel} title={funded ? "Confirm cleared funds" : "Confirm commitment"} sub={deal.name}>
      <p className="mb-3 text-[13px] text-muted">{funded ? "Only mark funded once the money has cleared in the company account." : "A commitment needs a signed document or a written commitment from the decision-maker. Verbal interest is not a commitment."}</p>
      <label className="mb-2 block text-[12px] text-muted">Amount (USD)<input inputMode="numeric" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value.replace(/[^\d.]/g, "") })} className={inputCls} /></label>
      <label className="mb-2 block text-[12px] text-muted">Evidence
        <select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })} className={inputCls}>
          {funded ? (
            <><option value="bank_confirmation">Bank confirmation of cleared funds</option><option value="founder_confirmation">Founder confirmation (funds cleared)</option></>
          ) : (
            <><option value="written_commitment">Written commitment (email / letter)</option><option value="signed_document">Signed document (SAFE, contract, term sheet)</option><option value="founder_confirmation">Founder confirmation</option></>
          )}
        </select>
      </label>
      <label className="mb-2 block text-[12px] text-muted">Reference<input value={f.reference} onChange={(e) => setF({ ...f, reference: e.target.value })} placeholder={funded ? "e.g. Mercury wire ref 4471, Dec 23" : "e.g. Email from J. Smith, Dec 22 — '$50K SAFE'"} className={inputCls} /></label>
      <label className="mb-3 flex items-start gap-2 text-[13px]"><input type="checkbox" checked={f.confirmed} onChange={(e) => setF({ ...f, confirmed: e.target.checked })} className="mt-1" />I confirm this {funded ? "money has been received" : "commitment exists in writing"}. Investment documents go to counsel before signing.</label>
      <div className="flex gap-2"><B kind="p" disabled={!f.confirmed || !f.reference.trim() || !(Number(f.amount) > 0)} onClick={submit}>Confirm</B><B kind="g" onClick={onCancel}>Cancel</B></div>
    </Drawer>
  );
}

export function PipelineSection({ s, refresh, notify, openLead, openDeal }: { s: S; refresh: () => void; notify: Notify; openLead: (id: string) => void; openDeal: (id: string) => void }) {
  const [optimistic, setOptimistic] = useState<Record<string, DealStage>>({});
  const [pending, setPending] = useState<{ deal: Deal; stage: DealStage } | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 8 } }), useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 8 } }));
  const scores = useMemo(() => new Map(s.leads.map((l) => [l.id, l.qualification])), [s.leads]);
  const active = s.deals.filter((d) => !d.archived).map((d) => ({ ...d, stage: optimistic[d.id] ?? d.stage }));
  const archived = s.deals.filter((d) => d.archived);
  const byStage = (st: DealStage) =>
    active.filter((d) => d.stage === st).sort((a, b) => Number(!!b.hot) - Number(!!a.hot) || (scores.get(b.leadId)?.total ?? 0) - (scores.get(a.leadId)?.total ?? 0));

  const onDragEnd = async (e: DragEndEvent) => {
    const id = String(e.active.id);
    const stage = e.over?.id as DealStage | undefined;
    const d = s.deals.find((x) => x.id === id);
    if (!d || !stage || stage === (optimistic[id] ?? d.stage)) return;
    if (EVIDENCE_STAGES.includes(stage)) return setPending({ deal: d, stage });
    setOptimistic((o) => ({ ...o, [id]: stage }));
    try {
      await call(`/api/funding/deals/${id}`, { action: "move", stage });
      refresh();
    } catch (err) {
      notify((err as Error).message, true);
    } finally {
      setOptimistic((o) => {
        const n = { ...o };
        delete n[id];
        return n;
      });
    }
  };

  return (
    <div>
      <CommanderStrip s={s} openLead={openLead} openDeal={openDeal} refresh={refresh} notify={notify} />
      {active.length === 0 ? (
        <div className="px-4 py-8 text-center text-[13px] text-muted">No active deals. Qualified leads enter the pipeline when outreach is sent or when you tap “Move to pipeline”.</div>
      ) : (
        <DndContext id="funding-pipeline" sensors={sensors} onDragEnd={onDragEnd}>
          <div className="flex snap-x snap-mandatory gap-2 overflow-x-auto px-3 py-3 [scrollbar-width:thin]">
            {DEAL_STAGES.map((st) => <Column key={st} stage={st} deals={byStage(st)} scores={scores} open={openDeal} />)}
          </div>
        </DndContext>
      )}
      <div className="px-3 pb-4">
        <button onClick={() => setShowArchived(!showArchived)} className="text-[12.5px] text-muted underline">{showArchived ? "Hide" : "Show"} archived ({archived.length})</button>
        {showArchived && (
          <ul className="mt-2 divide-y divide-line rounded-md border border-line">
            {archived.map((d) => (
              <li key={d.id}><button onClick={() => openDeal(d.id)} className="flex w-full items-center gap-2 px-2.5 py-2 text-left text-[13px]"><Pill tone={d.archived === "declined" ? "r" : "n"}>{d.archived}</Pill><span className="flex-1 truncate">{d.name}</span><span className="text-muted">{d.archivedReason}</span></button></li>
            ))}
          </ul>
        )}
      </div>
      {pending && <EvidenceForm deal={pending.deal} stage={pending.stage} notify={notify} onCancel={() => setPending(null)} onDone={() => { setPending(null); refresh(); }} />}
    </div>
  );
}

export function DealDrawer({ deal, s, refresh, notify, onClose, openLead }: { deal: Deal | null; s: S; refresh: () => void; notify: Notify; onClose: () => void; openLead: (id: string) => void }) {
  const [evidence, setEvidence] = useState<DealStage | null>(null);
  const [task, setTask] = useState("");
  const [edit, setEdit] = useState<Record<string, string>>({});
  if (!deal) return null;
  const lead = s.leads.find((l) => l.id === deal.leadId);
  const tasks = s.tasks.filter((t) => t.dealId === deal.id).sort((a, b) => Number(a.status === "done") - Number(b.status === "done"));
  const tx = s.transactions.filter((t) => t.dealId === deal.id);
  const act = async (body: Record<string, unknown>, msg?: string) => {
    try {
      await call(`/api/funding/deals/${deal.id}`, body);
      if (msg) notify(msg);
      refresh();
    } catch (e) {
      notify((e as Error).message, true);
    }
  };
  const move = (stage: DealStage) => (EVIDENCE_STAGES.includes(stage) ? setEvidence(stage) : act({ action: "move", stage }, `Moved to ${STAGE_LABEL[stage]}`));
  const field = (k: string, v?: string) => edit[k] ?? v ?? "";
  const saveFields = () => {
    const amt = edit.potentialAmount;
    act(
      {
        action: "update",
        ...(amt !== undefined ? { potentialAmount: amt ? Number(amt.replace(/[^\d.]/g, "")) : null } : {}),
        ...(edit.structure !== undefined ? { structure: edit.structure } : {}),
        ...(edit.nextAction !== undefined ? { nextAction: edit.nextAction } : {}),
        ...(edit.expectedCloseDate !== undefined ? { expectedCloseDate: edit.expectedCloseDate || null } : {}),
        ...(edit.decisionDeadline !== undefined ? { decisionDeadline: edit.decisionDeadline || null } : {}),
      },
      "Saved",
    ).then(() => setEdit({}));
  };
  return (
    <>
      <Drawer
        open
        wide
        onClose={onClose}
        title={deal.name}
        sub={<span className="flex flex-wrap items-center gap-1.5">{deal.hot && <Pill tone="p">positive reply</Pill>}{deal.stalled && <Pill tone="w">stalled</Pill>}{deal.archived ? <Pill tone="r">{deal.archived}</Pill> : <Pill tone="a">{STAGE_LABEL[deal.stage]}</Pill>}<span>{FUNDING_TYPE_LABEL[deal.fundingType]}</span>{lead && <button className="text-accent underline" onClick={() => openLead(lead.id)}>lead</button>}</span>}
      >
        <div className="mb-3 flex flex-wrap gap-1.5">
          <select value={deal.archived ? "" : deal.stage} onChange={(e) => e.target.value && move(e.target.value as DealStage)} className={cn(inputCls, "w-auto")} aria-label="Stage">
            {deal.archived && <option value="">Restore to…</option>}
            {DEAL_STAGES.map((st) => <option key={st} value={st}>{STAGE_LABEL[st]}</option>)}
          </select>
          <B onClick={() => act({ action: "prepare" }, "Deal Closer is preparing…")}><Sparkles size={14} />Prepare</B>
          {!deal.archived && <B kind="x" onClick={() => act({ action: "archive", status: "declined", reason: window.prompt("Reason?") ?? undefined }, "Archived as declined")}>Declined</B>}
          {!deal.archived && <B kind="g" onClick={() => act({ action: "archive", status: "inactive" }, "Archived as inactive")}>Inactive</B>}
        </div>

        <Section title="Deal" right={Object.keys(edit).length ? <B kind="p" onClick={saveFields}>Save</B> : undefined}>
          <div className="grid grid-cols-2 gap-1.5">
            <label className="text-[11.5px] text-muted">Potential amount<input inputMode="numeric" value={field("potentialAmount", deal.potentialAmount?.toString())} onChange={(e) => setEdit({ ...edit, potentialAmount: e.target.value })} className={inputCls} /></label>
            <label className="text-[11.5px] text-muted">Structure<input value={field("structure", deal.structure)} onChange={(e) => setEdit({ ...edit, structure: e.target.value })} className={inputCls} /></label>
            <label className="text-[11.5px] text-muted">Expected close<input type="date" value={field("expectedCloseDate", deal.expectedCloseDate?.slice(0, 10))} onChange={(e) => setEdit({ ...edit, expectedCloseDate: e.target.value })} className={inputCls} /></label>
            <label className="text-[11.5px] text-muted">Decision deadline<input type="date" value={field("decisionDeadline", deal.decisionDeadline?.slice(0, 10))} onChange={(e) => setEdit({ ...edit, decisionDeadline: e.target.value })} className={inputCls} /></label>
            <label className="col-span-2 text-[11.5px] text-muted">Next action<input value={field("nextAction", deal.nextAction)} onChange={(e) => setEdit({ ...edit, nextAction: e.target.value })} className={inputCls} /></label>
          </div>
          <KV k="Decision-maker" v={deal.decisionMaker ?? "—"} />
          <KV k="Last communication" v={deal.lastCommunicationAt ? `${day(deal.lastCommunicationAt)} (${agoText(deal.lastCommunicationAt)})` : "—"} />
          {deal.commitmentEvidence && <KV k="Commitment" v={`${usd(deal.commitmentEvidence.amount, false)} · ${deal.commitmentEvidence.kind.replace(/_/g, " ")} · ${deal.commitmentEvidence.reference}`} />}
          {deal.fundedEvidence && <KV k="Received" v={`${usd(deal.fundedEvidence.amount, false)} · ${deal.fundedEvidence.reference}`} />}
          {tx.length > 0 && <KV k="Transactions" v={tx.map((t) => `${t.kind} ${usd(t.amount)} (${t.capitalClass.replace("_", " ")})`).join(" · ")} />}
        </Section>

        {deal.outstandingQuestions.length > 0 && (
          <Section title="Outstanding questions"><ul className="list-disc space-y-0.5 pl-4 text-[13px]">{deal.outstandingQuestions.map((q) => <li key={q}>{q}</li>)}</ul></Section>
        )}

        <Section title={`Documents (${deal.requiredDocuments.filter((d) => d.status === "ready" || d.status === "sent").length}/${deal.requiredDocuments.length} ready)`}>
          <ul className="space-y-1">
            {deal.requiredDocuments.map((doc) => (
              <li key={doc.name} className="flex items-center gap-2 text-[13px]">
                <span className="min-w-0 flex-1"><span className="block truncate">{doc.name}</span>{doc.note && <span className="block truncate text-[11.5px] text-muted">{doc.note}</span>}</span>
                <select value={doc.status} onChange={(e) => act({ action: "docStatus", name: doc.name, status: e.target.value })} className={cn("rounded border border-line bg-bg px-1.5 py-1 text-[12px]", doc.status === "missing" ? "text-neg" : doc.status === "sent" ? "text-pos" : "text-warn")}>
                  {["missing", "drafting", "ready", "sent"].map((x) => <option key={x}>{x}</option>)}
                </select>
              </li>
            ))}
            {!deal.requiredDocuments.length && <li className="text-[13px] text-muted">None identified yet — “Prepare” asks the Deal Closer.</li>}
          </ul>
        </Section>

        <Section title={`Objections (${deal.objections.filter((o) => o.status === "open").length} open)`}>
          <ul className="space-y-1.5">
            {deal.objections.map((o) => (
              <li key={o.text} className="rounded-md border border-line p-2 text-[13px]">
                <div className="flex items-start gap-2"><span className="flex-1 font-medium">{o.text}</span><button onClick={() => act({ action: "objection", text: o.text, status: o.status === "open" ? "addressed" : "open" })}><Pill tone={o.status === "open" ? "w" : "p"}>{o.status}</Pill></button></div>
                {o.response && <p className="mt-1 text-muted">{o.response}</p>}
              </li>
            ))}
            {!deal.objections.length && <li className="text-[13px] text-muted">None recorded.</li>}
          </ul>
        </Section>

        <Section title={`Tasks (${tasks.filter((t) => t.status === "open").length} open)`}>
          <ul className="space-y-1">
            {tasks.map((t) => (
              <li key={t.id} className="flex items-start gap-2 text-[13px]">
                <input type="checkbox" checked={t.status === "done"} onChange={() => act({ action: "toggleTask", taskId: t.id })} className="mt-1" aria-label={t.title} />
                <span className={cn("flex-1", t.status === "done" && "text-muted line-through")}>{t.title}</span>
                <Pill tone={t.kind === "legal" ? "r" : "n"}>{t.kind}</Pill>
              </li>
            ))}
          </ul>
          <div className="mt-2 flex gap-1.5"><input value={task} onChange={(e) => setTask(e.target.value)} placeholder="Add a task" className={inputCls} /><B disabled={task.trim().length < 2} onClick={() => act({ action: "addTask", title: task }).then(() => setTask(""))}>Add</B></div>
        </Section>

        <OutreachPanel leadId={deal.leadId} s={s} refresh={refresh} notify={notify} />

        <Section title="Stage history">
          <ol className="space-y-0.5 text-[12px] text-muted">{deal.stageHistory.slice().reverse().map((h, i) => <li key={i}>{day(h.at)} · {STAGE_LABEL[h.stage as DealStage] ?? h.stage} · {h.by}{h.reason ? ` · ${h.reason}` : ""}</li>)}</ol>
        </Section>
      </Drawer>
      {evidence && <EvidenceForm deal={deal} stage={evidence} notify={notify} onCancel={() => setEvidence(null)} onDone={() => { setEvidence(null); refresh(); }} />}
    </>
  );
}
