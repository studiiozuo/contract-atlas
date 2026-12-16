"use client";
// Compact sheets: add a lead, setup & compliance, agent status. Not separate sections.
import { useState } from "react";
import { CATEGORIES, CATEGORY_LABEL, FUNDING_TYPES, FUNDING_TYPE_LABEL } from "@/lib/funding/types";
import { B, call, cn, Drawer, inputCls, Pill, Section, agoText, usd, type S } from "./kit";

type Notify = (m: string, err?: boolean) => void;

export function AddLeadSheet({ onClose, refresh, notify }: { onClose: () => void; refresh: () => void; notify: Notify }) {
  const [f, setF] = useState({ name: "", category: "angel", fundingType: "safe", website: "", decisionMakerName: "", email: "", warmIntroVia: "", checkSizeMax: "", notes: "" });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const submit = async () => {
    try {
      const r = await call<{ duplicate: boolean }>("/api/funding/leads", {
        name: f.name,
        category: f.category,
        fundingType: f.fundingType,
        website: f.website || undefined,
        decisionMakerName: f.decisionMakerName || undefined,
        email: f.email || undefined,
        warmIntroVia: f.warmIntroVia || undefined,
        checkSizeMax: f.checkSizeMax ? Number(f.checkSizeMax.replace(/[^\d]/g, "")) : undefined,
        notes: f.notes || undefined,
      });
      notify(r.duplicate ? "Already in your leads" : "Lead added");
      refresh();
      onClose();
    } catch (e) {
      notify((e as Error).message, true);
    }
  };
  return (
    <Drawer open onClose={onClose} title="Add a lead" sub="Warm introductions you know about rank first.">
      <div className="space-y-2">
        <input value={f.name} onChange={set("name")} placeholder="Investor or organization *" className={inputCls} />
        <div className="grid grid-cols-2 gap-2">
          <select value={f.category} onChange={set("category")} className={inputCls}>{CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>)}</select>
          <select value={f.fundingType} onChange={set("fundingType")} className={inputCls}>{FUNDING_TYPES.map((c) => <option key={c} value={c}>{FUNDING_TYPE_LABEL[c]}</option>)}</select>
        </div>
        <input value={f.decisionMakerName} onChange={set("decisionMakerName")} placeholder="Decision-maker" className={inputCls} />
        <input value={f.email} onChange={set("email")} placeholder="Email" inputMode="email" className={inputCls} />
        <input value={f.warmIntroVia} onChange={set("warmIntroVia")} placeholder="Warm intro via (who introduces you)" className={inputCls} />
        <div className="grid grid-cols-2 gap-2">
          <input value={f.website} onChange={set("website")} placeholder="Website" className={inputCls} />
          <input value={f.checkSizeMax} onChange={set("checkSizeMax")} placeholder="Possible check $" inputMode="numeric" className={inputCls} />
        </div>
        <textarea value={f.notes} onChange={set("notes")} rows={3} placeholder="Notes" className={inputCls} />
        <B kind="p" disabled={f.name.trim().length < 2} onClick={submit} className="w-full">Add lead</B>
      </div>
    </Drawer>
  );
}

const EXEMPTIONS: [string, string][] = [
  ["undetermined", "Not yet determined (equity outreach blocked)"],
  ["rule_506b", "Rule 506(b) — no general solicitation"],
  ["rule_506c", "Rule 506(c) — accredited only, verified"],
  ["reg_cf", "Regulation Crowdfunding (via portal)"],
  ["section_4a2", "Section 4(a)(2) private placement"],
  ["not_raising_securities", "Not selling securities (commercial deals only)"],
];

export function SetupSheet({ s, onClose, refresh, notify }: { s: S; onClose: () => void; refresh: () => void; notify: Notify }) {
  const [f, setF] = useState({
    targetUsd: String(s.settings.targetUsd),
    exemption: s.settings.compliance.exemption,
    counselReviewed: s.settings.compliance.counselReviewed,
    dailySendLimit: String(s.settings.outreach.dailySendLimit),
    deckUrl: s.settings.company.deckUrl ?? "",
    reelUrl: s.settings.company.reelUrl ?? "",
    facts: s.settings.company.facts,
  });
  const save = async () => {
    try {
      await call("/api/funding/settings", { targetUsd: Number(f.targetUsd), exemption: f.exemption, counselReviewed: f.counselReviewed, dailySendLimit: Number(f.dailySendLimit), deckUrl: f.deckUrl, reelUrl: f.reelUrl, facts: f.facts.filter((x) => x.text.trim().length >= 3) });
      notify("Saved");
      refresh();
      onClose();
    } catch (e) {
      notify((e as Error).message, true);
    }
  };
  return (
    <Drawer open onClose={onClose} title="Raise setup" sub="Target, compliance and the facts agents may use.">
      <Section title="Raise">
        <div className="grid grid-cols-2 gap-2">
          <label className="text-[11.5px] text-muted">Target (USD)<input value={f.targetUsd} inputMode="numeric" onChange={(e) => setF({ ...f, targetUsd: e.target.value.replace(/[^\d]/g, "") })} className={inputCls} /></label>
          <label className="text-[11.5px] text-muted">Daily send limit<input value={f.dailySendLimit} inputMode="numeric" onChange={(e) => setF({ ...f, dailySendLimit: e.target.value.replace(/[^\d]/g, "") })} className={inputCls} /></label>
          <label className="text-[11.5px] text-muted">Deck URL<input value={f.deckUrl} onChange={(e) => setF({ ...f, deckUrl: e.target.value })} className={inputCls} /></label>
          <label className="text-[11.5px] text-muted">Reel URL<input value={f.reelUrl} onChange={(e) => setF({ ...f, reelUrl: e.target.value })} className={inputCls} /></label>
        </div>
      </Section>
      <Section title="Securities compliance">
        <select value={f.exemption} onChange={(e) => setF({ ...f, exemption: e.target.value as typeof f.exemption })} className={inputCls}>{EXEMPTIONS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        <label className="mt-2 flex items-start gap-2 text-[13px]"><input type="checkbox" checked={f.counselReviewed} onChange={(e) => setF({ ...f, counselReviewed: e.target.checked })} className="mt-1" />Securities counsel has reviewed the exemption and outreach approach.</label>
        <p className="mt-1.5 text-[12px] leading-snug text-muted">Choose with qualified counsel. Until an exemption is selected, outreach for equity, SAFEs, notes and debt cannot be approved; production contracts, sponsorships, licensing and grants are unaffected. Never pay transaction-based fees to unregistered finders.</p>
      </Section>
      <Section title="Company facts">
        <p className="mb-1.5 text-[12px] text-muted">Agents may state verified facts only. Founder metrics stay unverified until documented.</p>
        <ul className="space-y-1.5">
          {f.facts.map((x, i) => (
            <li key={i} className="flex items-start gap-2">
              <textarea rows={2} value={x.text} onChange={(e) => setF({ ...f, facts: f.facts.map((y, j) => (j === i ? { ...y, text: e.target.value } : y)) })} className={cn(inputCls, "text-[13px]")} />
              <button onClick={() => setF({ ...f, facts: f.facts.map((y, j) => (j === i ? { ...y, verified: !y.verified } : y)) })} className="shrink-0"><Pill tone={x.verified ? "p" : "w"}>{x.verified ? "verified" : "unverified"}</Pill></button>
            </li>
          ))}
        </ul>
        <B kind="g" onClick={() => setF({ ...f, facts: [...f.facts, { text: "", verified: false }] })}>+ Add fact</B>
      </Section>
      <B kind="p" onClick={save} className="w-full">Save</B>
    </Drawer>
  );
}

export function AgentsSheet({ s, onClose, refresh, notify }: { s: S; onClose: () => void; refresh: () => void; notify: Notify }) {
  const run = async (agentId: string) => {
    try {
      const r = await call<{ queued?: boolean; run?: { status: string } }>("/api/funding/agents", { agentId });
      notify(r.run ? `Finished: ${r.run.status}` : r.queued ? "Queued — running now" : "Already queued");
      refresh();
    } catch (e) {
      notify((e as Error).message, true);
    }
  };
  return (
    <Drawer open onClose={onClose} title="Funding agents" sub={`Storage: ${s.storage}. Agents work from the shared database and job queue.`}>
      {s.missingIntegrations.length > 0 && (
        <div className="mb-3 rounded-md border border-warn/40 bg-warn/10 p-2.5 text-[12.5px] text-warn">
          <div className="mb-1 font-semibold">Missing integrations</div>
          <ul className="list-disc space-y-0.5 pl-4">{s.missingIntegrations.map((m) => <li key={m}>{m}</li>)}</ul>
        </div>
      )}
      <ul className="divide-y divide-line">
        {s.agents.map((a) => (
          <li key={a.id} className="py-2.5">
            <div className="flex items-center gap-2">
              <span className={cn("h-2 w-2 shrink-0 rounded-full", a.missing.length ? "bg-neg" : a.last?.status === "failed" ? "bg-warn" : a.pending ? "bg-accent" : "bg-pos")} />
              <span className="flex-1 text-[14px] font-medium">{a.number} · {a.name}</span>
              <B onClick={() => run(a.id)} disabled={a.missing.length > 0}>Run</B>
            </div>
            <div className="mt-0.5 pl-4 text-[12px] text-muted">
              {a.role}. {a.schedule ? `Schedule ${a.schedule} UTC` : "Event-driven"} · {a.pending} queued · {usd(a.spentUsd, false)} of {usd(a.budgetUsd, false)} this month
              {a.last && <> · last {a.last.status} {agoText(a.last.at)}</>}
              {a.missing.length > 0 && <span className="text-neg"> · needs {a.missing.join(", ")}</span>}
              {a.last?.error && <span className="block text-warn">{a.last.error}</span>}
            </div>
          </li>
        ))}
      </ul>
    </Drawer>
  );
}
