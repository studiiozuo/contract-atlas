"use client";
// Section A — Funding Leads: searchable, sortable table with a compact detail drawer.
import { useMemo, useState } from "react";
import { ArrowRight, Ban, FileText, Search, Send, Sparkles } from "lucide-react";
import { CATEGORY_LABEL, FUNDING_TYPE_LABEL, CAPITAL_CLASS } from "@/lib/funding/types";
import { B, call, cn, day, Drawer, Ext, inputCls, KV, Pill, range, ScorePill, Section, type Lead, type S } from "./kit";
import { OutreachPanel } from "./outreach";

const CONTACT_LABEL: Record<Lead["contactStatus"], [string, "n" | "a" | "p" | "w" | "r"]> = {
  not_contacted: ["Not contacted", "n"],
  draft_ready: ["Draft ready", "w"],
  approved: ["Approved", "a"],
  contacted: ["Contacted", "a"],
  responded: ["Responded", "p"],
  declined: ["Declined", "r"],
  opted_out: ["Opted out", "r"],
};
const timeline = (l: Lead) => (l.decisionTimelineDays !== undefined ? `~${l.decisionTimelineDays}d` : l.applicationDeadline ? `by ${day(l.applicationDeadline)}` : "—");

type Sort = "priority" | "score" | "check" | "speed" | "name";
const FILTERS = [
  ["all", "All"],
  ["top", "Immediate + high"],
  ["drafts", "Draft ready"],
  ["contacted", "Contacted"],
  ["research", "Researching"],
  ["low", "Low priority"],
  ["dq", "Disqualified"],
] as const;
type Filter = (typeof FILTERS)[number][0];

export function LeadsSection({ s, refresh, notify, openLead }: { s: S; refresh: () => void; notify: (m: string, err?: boolean) => void; openLead: (id: string | null) => void }) {
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<Sort>("priority");
  const [filter, setFilter] = useState<Filter>("all");
  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    let r = s.leads.filter((l) => {
      if (filter === "dq") return l.status === "disqualified";
      if (l.status === "disqualified") return false;
      if (filter === "top") return l.qualification && (l.qualification.tier === "immediate" || l.qualification.tier === "high");
      if (filter === "drafts") return l.contactStatus === "draft_ready" || l.contactStatus === "approved";
      if (filter === "contacted") return ["contacted", "responded"].includes(l.contactStatus);
      if (filter === "research") return l.status === "new" || l.status === "researching";
      if (filter === "low") return l.status === "low_priority";
      return true;
    });
    if (needle) r = r.filter((l) => `${l.name} ${l.decisionMakerName ?? ""} ${CATEGORY_LABEL[l.category]} ${FUNDING_TYPE_LABEL[l.fundingType]} ${l.thesis ?? ""}`.toLowerCase().includes(needle));
    const by: Record<Sort, (a: Lead, b: Lead) => number> = {
      priority: () => 0, // server order: tier → priority rule → contact access → score
      score: (a, b) => (b.qualification?.total ?? -1) - (a.qualification?.total ?? -1),
      check: (a, b) => (b.checkSizeMax ?? b.checkSizeMin ?? -1) - (a.checkSizeMax ?? a.checkSizeMin ?? -1),
      speed: (a, b) => (a.decisionTimelineDays ?? 999) - (b.decisionTimelineDays ?? 999),
      name: (a, b) => a.name.localeCompare(b.name),
    };
    return sort === "priority" ? r : [...r].sort(by[sort]);
  }, [s.leads, q, sort, filter]);

  return (
    <div>
      <div className="sticky top-[97px] z-10 space-y-2 border-b border-line bg-bg/95 px-3 py-2 backdrop-blur">
        <div className="flex gap-2">
          <label className="relative flex-1">
            <Search size={15} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search investors, people, thesis" className={cn(inputCls, "pl-8")} aria-label="Search leads" />
          </label>
          <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} className={cn(inputCls, "w-36")} aria-label="Sort">
            <option value="priority">Priority</option>
            <option value="score">Score</option>
            <option value="speed">Fastest decision</option>
            <option value="check">Check size</option>
            <option value="name">Name</option>
          </select>
        </div>
        <div className="-mx-3 flex gap-1 overflow-x-auto px-3 [scrollbar-width:none]">
          {FILTERS.map(([k, label]) => (
            <button key={k} onClick={() => setFilter(k)} className={cn("shrink-0 rounded-full px-2.5 py-1 text-[12.5px]", filter === k ? "bg-fg text-bg" : "bg-panel-2 text-muted")}>
              {label}
            </button>
          ))}
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="px-4 py-10 text-center text-[13px] text-muted">{s.leads.length ? "No leads match." : "No leads yet. Run the Capital Scout or add a lead you know."}</div>
      ) : (
        <>
          {/* phone: stacked rows */}
          <ul className="divide-y divide-line md:hidden">
            {rows.map((l) => {
              const [cs, tone] = CONTACT_LABEL[l.contactStatus];
              return (
                <li key={l.id}>
                  <button onClick={() => openLead(l.id)} className="block w-full px-3 py-2.5 text-left active:bg-panel-2">
                    <div className="flex items-center gap-2">
                      <ScorePill q={l.qualification} />
                      <span className="min-w-0 flex-1 truncate text-[15px] font-medium">{l.name}</span>
                      <span className="num text-[13px]">{range(l.checkSizeMin, l.checkSizeMax)}</span>
                    </div>
                    <div className="mt-0.5 flex items-center gap-1.5 text-[12.5px] text-muted">
                      <span className="truncate">{FUNDING_TYPE_LABEL[l.fundingType]}{l.decisionMakerName ? ` · ${l.decisionMakerName}` : ""}</span>
                      <span className="ml-auto shrink-0">{timeline(l)}</span>
                    </div>
                    <div className="mt-1 flex items-center gap-1.5 text-[12.5px]">
                      <Pill tone={tone}>{cs}</Pill>
                      {l.status === "new" || l.status === "researching" ? <Pill>researching</Pill> : null}
                      <span className="truncate text-muted">{l.nextAction ?? ""}</span>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
          {/* desktop: table */}
          <table className="hidden w-full text-[13px] md:table">
            <thead className="bg-bg text-left text-[11px] uppercase tracking-wider text-muted">
              <tr className="border-b border-line">
                <th className="px-3 py-2 font-medium">Investor</th>
                <th className="px-2 py-2 font-medium">Type</th>
                <th className="px-2 py-2 font-medium">Decision-maker</th>
                <th className="px-2 py-2 text-right font-medium">Check</th>
                <th className="px-2 py-2 font-medium">Score</th>
                <th className="px-2 py-2 font-medium">Decision</th>
                <th className="px-2 py-2 font-medium">Contact</th>
                <th className="px-3 py-2 font-medium">Next action</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((l) => {
                const [cs, tone] = CONTACT_LABEL[l.contactStatus];
                return (
                  <tr key={l.id} onClick={() => openLead(l.id)} className="cursor-pointer border-b border-line/60 hover:bg-panel">
                    <td className="max-w-[240px] truncate px-3 py-2 font-medium">{l.name}</td>
                    <td className="whitespace-nowrap px-2 py-2 text-muted">{FUNDING_TYPE_LABEL[l.fundingType]}</td>
                    <td className="max-w-[180px] truncate px-2 py-2">{l.decisionMakerName ?? <span className="text-muted">unknown</span>}</td>
                    <td className="num whitespace-nowrap px-2 py-2 text-right">{range(l.checkSizeMin, l.checkSizeMax)}</td>
                    <td className="px-2 py-2"><ScorePill q={l.qualification} /></td>
                    <td className="num whitespace-nowrap px-2 py-2 text-muted">{timeline(l)}</td>
                    <td className="px-2 py-2"><Pill tone={tone}>{cs}</Pill></td>
                    <td className="max-w-[260px] truncate px-3 py-2 text-muted">{l.nextAction ?? ""}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </>
      )}
      <p className="px-3 py-3 text-[11.5px] text-muted">Scores are a heuristic ranking from researched signals, not statistically validated probabilities. Order: priority tier → closing-speed rule → verified contact access → score.</p>
    </div>
  );
}

export function LeadDrawer({ lead, s, refresh, notify, onClose }: { lead: Lead | null; s: S; refresh: () => void; notify: (m: string, err?: boolean) => void; onClose: () => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [newContact, setNewContact] = useState({ name: "", channel: "email", value: "" });
  if (!lead) return null;
  const contacts = s.contacts.filter((c) => c.leadId === lead.id);
  const sources = s.sources.filter((x) => x.leadId === lead.id);
  const deal = s.deals.find((d) => d.leadId === lead.id);
  const q = lead.qualification;
  const act = async (action: string, extra: Record<string, unknown> = {}, msg?: string) => {
    setBusy(action);
    try {
      await call(`/api/funding/leads/${lead.id}`, { action, ...extra });
      if (msg) notify(msg);
      refresh();
    } catch (e) {
      notify((e as Error).message, true);
    } finally {
      setBusy(null);
    }
  };
  const disqualify = () => {
    const reason = window.prompt("Why disqualify this lead?");
    if (reason && reason.trim().length > 1) act("disqualify", { reason }, "Disqualified");
  };
  const hasDraft = s.comms.some((c) => c.leadId === lead.id && c.direction === "outbound" && (c.status === "draft" || c.status === "approved"));
  return (
    <Drawer
      open
      onClose={onClose}
      wide
      title={lead.name}
      sub={
        <span className="flex flex-wrap items-center gap-1.5">
          <ScorePill q={q} />
          <span>{CATEGORY_LABEL[lead.category]} · {FUNDING_TYPE_LABEL[lead.fundingType]}</span>
          <Pill tone={CAPITAL_CLASS[lead.fundingType] === "equity" ? "a" : "n"}>{CAPITAL_CLASS[lead.fundingType].replace("_", " ")}</Pill>
          {lead.status === "disqualified" && <Pill tone="r">disqualified</Pill>}
        </span>
      }
    >
      <div className="mb-4 grid grid-cols-2 gap-1.5 sm:grid-cols-5">
        <B onClick={() => act("research", {}, "Research queued")} disabled={!!busy}><Search size={14} />Research</B>
        <B onClick={() => act("draft", {}, "Drafting outreach…")} disabled={!!busy || lead.contactStatus === "opted_out" || lead.contactStatus === "declined"}><Sparkles size={14} />Draft outreach</B>
        <B kind={hasDraft ? "p" : "d"} disabled={!hasDraft} onClick={() => document.getElementById("drafts")?.scrollIntoView({ behavior: "smooth" })}><Send size={14} />Approve outreach</B>
        <B onClick={() => act("pipeline", {}, "Moved to pipeline")} disabled={!!busy || !!deal || lead.status === "disqualified"}><ArrowRight size={14} />{deal ? "In pipeline" : "Move to pipeline"}</B>
        {lead.status === "disqualified" ? <B onClick={() => act("restore", {}, "Restored")}>Restore</B> : <B kind="x" onClick={disqualify} disabled={!!busy}><Ban size={14} />Disqualify</B>}
      </div>
      {lead.disqualifiedReason && <p className="mb-3 text-[13px] text-neg">{lead.disqualifiedReason}</p>}
      {lead.nextAction && <p className="mb-3 rounded-md bg-panel-2 px-2.5 py-2 text-[13px]"><span className="text-muted">Next: </span>{lead.nextAction}</p>}

      <div id="drafts"><OutreachPanel leadId={lead.id} s={s} refresh={refresh} notify={notify} /></div>

      <Section title="Research">
        <KV k="Decision-maker" v={lead.decisionMakerName ? `${lead.decisionMakerName}${lead.decisionMakerTitle ? `, ${lead.decisionMakerTitle}` : ""}` : <span className="text-warn">unknown</span>} />
        <KV k="Website" v={lead.website ? <Ext href={/^https?:/.test(lead.website) ? lead.website : `https://${lead.website}`}>{lead.website}</Ext> : "—"} />
        <KV k="Typical check" v={range(lead.checkSizeMin, lead.checkSizeMax)} />
        <KV k="Decision timeline" v={lead.decisionTimelineDays !== undefined ? `~${lead.decisionTimelineDays} days${lead.decisionTimelineNote ? ` · ${lead.decisionTimelineNote}` : ""}` : lead.decisionTimelineNote ?? "—"} />
        {lead.applicationDeadline && <KV k="Deadline" v={day(lead.applicationDeadline)} />}
        <KV k="Warm intro" v={lead.warmIntro ? <span>{lead.warmIntro.via} {lead.warmIntro.confirmedByFounder ? <Pill tone="p">confirmed</Pill> : <button className="text-accent underline" onClick={() => act("confirmIntro", { via: lead.warmIntro!.via }, "Warm intro confirmed")}>confirm</button>}</span> : <button className="text-accent underline" onClick={() => { const via = window.prompt("Who can introduce you?"); if (via) act("confirmIntro", { via }, "Warm intro added"); }}>add</button>} />
        <KV k="Last verified" v={lead.lastVerifiedAt ? day(lead.lastVerifiedAt) : "never"} />
        {lead.thesis && <p className="mt-2 text-[13px] leading-snug"><span className="text-muted">Thesis: </span>{lead.thesis}</p>}
        {lead.applicationRequirements && <p className="mt-1.5 text-[13px] leading-snug"><span className="text-muted">Requirements: </span>{lead.applicationRequirements}</p>}
        {(lead.missing.length > 0 || lead.unverified.length > 0) && (
          <div className="mt-2 flex flex-wrap gap-1">
            {lead.missing.map((m) => <Pill key={m} tone="r">missing: {m}</Pill>)}
            {lead.unverified.map((m) => <Pill key={m} tone="w">unverified: {m}</Pill>)}
          </div>
        )}
      </Section>

      {(lead.portfolio.length > 0 || lead.recentActivity.length > 0) && (
        <Section title="Portfolio & activity">
          <ul className="space-y-1 text-[13px]">
            {lead.portfolio.map((p) => <li key={p.name}><FileText size={12} className="mr-1 inline text-muted" />{p.name}{p.relevance ? <span className="text-muted"> — {p.relevance}</span> : null} {p.sourceUrl && <Ext href={p.sourceUrl}>src</Ext>}</li>)}
            {lead.recentActivity.map((a, i) => <li key={i}><span className="num text-muted">{a.date ?? "n.d."}</span> {a.summary} {a.sourceUrl && <Ext href={a.sourceUrl}>src</Ext>}</li>)}
          </ul>
        </Section>
      )}

      <Section title={`Contacts (${contacts.length})`}>
        <ul className="space-y-1.5">
          {contacts.map((c) => (
            <li key={c.id} className="flex items-start gap-2 text-[13px]">
              <div className="min-w-0 flex-1">
                <div className="truncate">{c.name}{c.title ? <span className="text-muted">, {c.title}</span> : null} {c.isDecisionMaker && <Pill tone="a">decision-maker</Pill>} {c.optedOut && <Pill tone="r">opted out</Pill>}</div>
                <div className="truncate text-muted">{c.channel.replace("_", " ")}: {c.channel === "email" ? c.value : <Ext href={c.value.startsWith("http") ? c.value : `https://${c.value}`}>{c.value}</Ext>} {c.sourceUrl && <Ext href={c.sourceUrl}>source</Ext>}</div>
              </div>
              <button onClick={() => act("verifyContact", { contactId: c.id, verified: !c.verified })} className={cn("shrink-0 rounded px-2 py-1 text-[11.5px]", c.verified ? "bg-pos/15 text-pos" : "bg-warn/15 text-warn")}>{c.verified ? "verified" : c.sourceBacked ? "sourced · verify" : "verify"}</button>
            </li>
          ))}
        </ul>
        <div className="mt-2 flex gap-1.5">
          <input value={newContact.name} onChange={(e) => setNewContact({ ...newContact, name: e.target.value })} placeholder="Name" className={cn(inputCls, "w-28")} />
          <select value={newContact.channel} onChange={(e) => setNewContact({ ...newContact, channel: e.target.value })} className={cn(inputCls, "w-24")}><option value="email">Email</option><option value="linkedin">LinkedIn</option><option value="phone">Phone</option></select>
          <input value={newContact.value} onChange={(e) => setNewContact({ ...newContact, value: e.target.value })} placeholder="Address" className={inputCls} />
          <B disabled={!newContact.name || !newContact.value} onClick={() => act("addContact", { ...newContact, isDecisionMaker: true }, "Contact added").then(() => setNewContact({ name: "", channel: "email", value: "" }))}>Add</B>
        </div>
      </Section>

      {q && (
        <Section title={`Qualification ${q.total}/100 · ${q.tier}`}>
          <ul className="space-y-1">
            {q.components.map((c) => (
              <li key={c.key} className="text-[12.5px]">
                <div className="flex justify-between"><span>{c.label}</span><span className="num">{c.points}/{c.max}</span></div>
                <div className="h-1 overflow-hidden rounded bg-panel-2"><div className="h-full bg-accent" style={{ width: `${(c.points / c.max) * 100}%` }} /></div>
                <div className="text-muted">{c.reason}</div>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-[12px] text-muted">Priority rule #{q.priorityRule}: {q.priorityRuleLabel}. {q.note}</p>
        </Section>
      )}

      <Section title={`Sources (${sources.length})`}>
        <ul className="space-y-1 text-[12.5px]">
          {sources.map((x) => <li key={x.id} className="truncate"><Ext href={x.url}>{x.title || x.url}</Ext> <span className="text-muted">· {day(x.retrievedAt)}</span></li>)}
          {!sources.length && <li className="text-muted">{lead.origin === "founder" ? "Added by founder" : "None"}</li>}
        </ul>
      </Section>
    </Drawer>
  );
}
