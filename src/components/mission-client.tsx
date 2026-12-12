"use client";
import Link from "next/link";
import { Fragment, useMemo, useState } from "react";
import { STAGES as STAGES_LIST } from "@/lib/missions/stages";
import { AWARDS, AWARDS_SOURCE, BEAUMONT, COMPLIANCE, GROK_IMPORT, type ComplianceClass } from "@/lib/missions/beaumont";
import { priceBid, readiness, stressTest, type PricingInputs, type SupplierState } from "@/lib/engine/bid-pricing";
import type { MissionState, MissionSupplier, SupplierStatus } from "@/lib/missions/state";
import { Badge, Btn, Card, Stat, cn, inputCls, type Tone } from "./ui";
import { api } from "./client-utils";

const TABS = ["Overview", "Documents", "Line items", "Incumbents", "Suppliers", "Negotiations", "Financials", "Compliance", "Bid builder", "Agent activity"] as const;
type Tab = (typeof TABS)[number];
const STATUS_LABEL: Record<SupplierStatus, string> = { discovered: "Discovered", contact_verified: "Contact verified", qualification_pending: "Qualification pending", qualified: "Qualified", quote_received: "Quote received", approved: "Approved", rejected: "Rejected" };
const STATUS_TONE: Record<SupplierStatus, Tone> = { discovered: "neutral", contact_verified: "accent", qualification_pending: "warn", qualified: "pos", quote_received: "pos", approved: "pos", rejected: "neg" };
const COMP_LABEL: Record<ComplianceClass, string> = { verified_compliant: "Verified compliant", pending_verification: "Pending verification", clarification_required: "Clarification required", noncompliant: "Noncompliant", not_applicable: "Not applicable" };
const COMP_TONE: Record<ComplianceClass, Tone> = { verified_compliant: "pos", pending_verification: "warn", clarification_required: "warn", noncompliant: "neg", not_applicable: "neutral" };
const usd = (n: number, d = 2) => (n < 0 ? "−$" : "$") + Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
const usd0 = (n: number) => (n < 0 ? "−$" : "$") + Math.abs(Math.round(n)).toLocaleString("en-US");
const when = (s: string) => new Date(s).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

type Comp = (typeof COMPLIANCE)[number] & { evidenceNote?: string; updatedAt?: string };

export function MissionClient({ initial, approvals }: { initial: MissionState; approvals: { id: string; title: string; status: string; to?: string }[] }) {
  const [s, setS] = useState(initial);
  const [tab, setTab] = useState<Tab>("Overview");
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState<{ tone: Tone; text: string } | null>(null);
  const act = async (key: string, payload: object, done?: string) => {
    setBusy(key); setMsg(null);
    try { setS(await api<MissionState>(`/api/missions/${BEAUMONT.id}`, "POST", payload)); if (done) setMsg({ tone: "pos", text: done }); return true; }
    catch (e) { setMsg({ tone: "neg", text: (e as Error).message }); return false; }
    finally { setBusy(""); }
  };

  const comp: Comp[] = COMPLIANCE.map((r) => ({ ...r, status: s.compliance[r.id]?.status ?? r.status, evidenceNote: s.compliance[r.id]?.evidence, updatedAt: s.compliance[r.id]?.at }));
  const material = comp.filter((r) => r.material);
  const resolved = material.filter((r) => r.status === "verified_compliant" || r.status === "not_applicable");
  const hardFail = comp.some((r) => r.material && r.status === "noncompliant");

  const best = bestQuotes(s.suppliers);
  const inputs = useMemo<PricingInputs>(() => s.pricing ?? defaultInputs(best), [s.pricing, best]);
  const pricing = inputs.lines.every((l) => l.supplierUnitCost > 0) ? priceBid(inputs) : null;
  const supState: SupplierState = best.covered === 3 ? "quoted_all" : best.covered > 0 ? "quoted_partial" : s.suppliers.some((x) => x.status === "qualified" || x.status === "approved") ? "qualified" : s.suppliers.length ? "discovered" : "none";
  const hours = (new Date(BEAUMONT.deadline).getTime() - Date.now()) / 36e5;
  const score = readiness({ supplier: supState, pricing, complianceMaterialTotal: material.length, complianceMaterialResolved: resolved.length, hardFailure: hardFail, delivery: s.suppliers.some((x) => x.status === "approved") ? "confirmed" : "unknown", hoursToDeadline: hours, recurring: true });

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[12px] font-semibold uppercase tracking-wide text-accent">Live mission · Federal Bureau of Prisons</div>
          <h1 className="mt-1 text-[26px] font-semibold leading-tight sm:text-[30px]">{BEAUMONT.name}</h1>
          <p className="mt-1 text-[14px] text-muted">Solicitation {BEAUMONT.solicitation} · “{BEAUMONT.samTitle}” · NAICS {BEAUMONT.naics} · PSC {BEAUMONT.psc} · <a href={BEAUMONT.samUrl} target="_blank" rel="noreferrer" className="text-accent hover:underline">SAM.gov notice ↗</a></p>
        </div>
        <div className={cn("rounded-lg border px-4 py-2.5", hours < 72 ? "border-warn/50 bg-warn/10" : "border-line")} suppressHydrationWarning>
          <div className="text-[11px] font-semibold uppercase tracking-wide text-muted">Quotes due</div>
          <div className="text-[17px] font-semibold">{BEAUMONT.deadlineText}</div>
          <div className={cn("text-[13px]", hours < 72 ? "text-warn" : "text-muted")}>{hours > 0 ? `${Math.floor(hours / 24)} days ${Math.floor(hours % 24)} hours left` : "Deadline passed"}</div>
        </div>
      </div>

      <div className="mb-4 flex gap-1 overflow-x-auto border-b border-line [scrollbar-width:none]" role="tablist">
        {TABS.map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={cn("shrink-0 border-b-2 px-3 py-2.5 text-[14px]", tab === t ? "border-accent font-medium text-accent" : "border-transparent text-muted hover:text-fg")}>{t}</button>
        ))}
      </div>
      {msg && <div className={cn("mb-3 rounded-md border px-3 py-2 text-[13.5px]", msg.tone === "neg" ? "border-neg/40 bg-neg/10 text-neg" : "border-pos/40 bg-pos/10 text-pos")}>{msg.text}</div>}

      {tab === "Overview" && <Overview s={s} score={score} comp={comp} pricing={pricing} busy={busy} act={act} approvals={approvals} />}
      {tab === "Documents" && <Documents />}
      {tab === "Line items" && <LineItems />}
      {tab === "Incumbents" && <Incumbents />}
      {tab === "Suppliers" && <Suppliers s={s} busy={busy} act={act} />}
      {tab === "Negotiations" && <Negotiations s={s} approvals={approvals} best={best} />}
      {tab === "Financials" && <Financials inputs={inputs} best={best} busy={busy} act={act} savedAt={s.pricing?.savedAt} />}
      {tab === "Compliance" && <Compliance comp={comp} busy={busy} act={act} />}
      {tab === "Bid builder" && <BidBuilder pricing={pricing} inputs={inputs} comp={comp} score={score} />}
      {tab === "Agent activity" && <Activity s={s} />}
    </div>
  );
}

type Act = (key: string, payload: object, done?: string) => Promise<boolean>;
type Best = ReturnType<typeof bestQuotes>;

function bestQuotes(sups: MissionSupplier[]) {
  const by: Record<string, { cost: number; supplier: string; ref: string } | undefined> = {};
  for (const x of sups) {
    if (x.status === "rejected") continue;
    for (const q of x.quotes) if (q.written && (!by[q.clin] || q.unitCost < by[q.clin]!.cost)) by[q.clin] = { cost: q.unitCost, supplier: x.name, ref: q.documentRef };
  }
  return { by, covered: ["0001", "0002", "0003"].filter((c) => by[c]).length };
}

function defaultInputs(best: Best): PricingInputs {
  return {
    lines: BEAUMONT.lineItems.map((l) => ({ clin: l.clin, qty: l.qty, supplierUnitCost: best.by[l.clin]?.cost ?? 0, priceDecimals: l.unit === "EA" ? 4 : 2, costVerified: Boolean(best.by[l.clin]) })),
    weeks: 13, freightPerWeek: 0, insurance: 0, admin: 0, financingRatePct: 0, contingencyPct: 3, marginPct: 8,
    supplierTermsDays: 0, govPayDays: 30, deposit: 0, cashAvailable: 0, committedFinancing: 0,
  };
}

// ---------------------------------------------------------------- Overview
function Overview({ s, score, comp, pricing, busy, act, approvals }: { s: MissionState; score: ReturnType<typeof readiness>; comp: Comp[]; pricing: ReturnType<typeof priceBid> | null; busy: string; act: Act; approvals: { id: string; title: string; status: string }[] }) {
  const open = comp.filter((r) => r.material && !(r.status === "verified_compliant" || r.status === "not_applicable"));
  const coAp = approvals.find((a) => a.id === s.coQuestionsApprovalId);
  const [stage, setStage] = useState(""); const [ev, setEv] = useState("");
  const done = new Set(s.stages.map((e) => e.stage));
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4">
        <div className="rounded-lg border border-warn/50 bg-warn/10 p-4">
          <h2 className="text-[16px] font-semibold text-warn">Resolve before quoting: the set-aside conflict</h2>
          <p className="mt-1 text-[14px]">The SAM.gov listing says <b>no set-aside</b>, but the solicitation PDF marks <b>Small Business</b> in block 10 and includes <b>52.219-6 (Total Small Business Set-Aside)</b> and <b>52.219-33 (Nonmanufacturer Rule)</b> (pages 1, 3, 20). If those apply, only a small business may quote, and a reseller must supply bread baked by a small U.S. manufacturer: large plants such as Bimbo or Flowers would not qualify. Ask the contracting officer in writing today.</p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {coAp ? <Link href="/agents#approvals" className="text-[14px] font-medium text-accent hover:underline">Questions drafted: {coAp.status} in the Approval queue →</Link>
              : <Btn variant="primary" disabled={busy === "co"} onClick={() => act("co", { action: "draftCoQuestions" }, "Questions drafted. Review and approve them in the Approval queue, then send from your email.")}>{busy === "co" ? "Drafting…" : "Draft questions to the contracting officer"}</Btn>}
            <span className="text-[12.5px] text-muted">Nothing is sent automatically.</span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Stat label="Readiness" value={`${score.total}/100`} sub={score.tier} tone={score.blocked ? "neg" : score.total >= 75 ? "pos" : "warn"} title={score.note} />
          <Stat label="Open requirements" value={open.length} sub={`of ${comp.filter((r) => r.material).length} material`} tone={open.length ? "warn" : "pos"} />
          <Stat label="Suppliers" value={s.suppliers.length} sub={`${s.suppliers.filter((x) => x.quotes.some((q) => q.written)).length} with written quotes`} />
          <Stat label="Projected net profit" value={pricing ? usd0(pricing.netProfit) : "—"} sub={pricing ? `${pricing.marginPct}% · ${pricing.confidence === "low" ? "estimate" : "from written quotes"}` : "needs supplier costs"} />
        </div>

        <Card title="Acquisition readiness score" dense>
          <div className="divide-y divide-line/70">
            {score.parts.map((p) => (
              <div key={p.key} className="grid grid-cols-[minmax(0,1fr)_120px_56px] items-center gap-3 px-4 py-2 text-[13.5px]">
                <div className="min-w-0"><div className="font-medium">{p.label}</div><div className="truncate text-[12px] text-muted" title={p.why}>{p.why}</div></div>
                <div className="h-2 overflow-hidden rounded bg-panel-2"><div className={cn("h-full rounded", p.points / p.max >= 0.75 ? "bg-pos" : p.points ? "bg-warn" : "bg-neg/60")} style={{ width: `${(p.points / p.max) * 100}%` }} /></div>
                <div className="text-right font-semibold tabular-nums">{p.points}/{p.max}</div>
              </div>
            ))}
          </div>
          <p className="px-4 pb-3 pt-1 text-[12px] text-muted">{score.note} Hard compliance failures override the score.</p>
        </Card>

        <Card title="Business model for this contract">
          <div className="grid grid-cols-[minmax(0,1fr)] gap-3 md:grid-cols-2">
            <div className="rounded-md border border-line p-3 text-[13.5px]"><div className="font-semibold">Model A: you quote as prime and buy from a bakery</div><ul className="mt-1.5 list-disc space-y-1 pl-4 text-muted"><li>Needs your company active in SAM.gov with a UEI before Tuesday.</li><li>If the set-aside applies: you must be small, and the bread must come from a small U.S. bakery (nonmanufacturer rule).</li><li>You carry delivery and freshness risk; failure to deliver gets you removed from the bidders list (p.7).</li></ul><div className="mt-2 rounded border border-warn/40 bg-warn/10 px-2 py-1 text-[12.5px] font-medium text-warn">Feasible only after the set-aside answer and a written bakery quote</div></div>
            <div className="rounded-md border border-line p-3 text-[13.5px]"><div className="font-semibold">Model B: a bakery quotes; you provide bid services</div><ul className="mt-1.5 list-disc space-y-1 pl-4 text-muted"><li>Works if the bakery is SAM-active and wants to bid.</li><li>A fee paid only if the contract is won can breach federal contingent-fee policy (FAR 3.4) unless you are a bona fide agency. Get it reviewed before signing.</li><li>A flat fee for research and bid preparation avoids that issue.</li></ul><div className="mt-2 rounded border border-line px-2 py-1 text-[12.5px] font-medium text-muted">Needs a written agreement and review</div></div>
          </div>
        </Card>

        <Card title="Acquisition pipeline" dense>
          <ol className="divide-y divide-line/70 text-[13.5px]">
            {s.stages.map((e) => <li key={e.stage} className="px-4 py-2"><div className="flex flex-wrap justify-between gap-2"><span className="font-medium"><span className="text-pos">✓</span> {e.stage}</span><span className="text-[12px] text-muted" suppressHydrationWarning>{when(e.at)} · {e.actor}</span></div><div className="text-[12.5px] text-muted">{e.evidence}</div></li>)}
          </ol>
          <div className="grid gap-2 border-t border-line p-4 sm:grid-cols-[220px_minmax(0,1fr)_auto]">
            <select className={inputCls} value={stage} onChange={(e) => setStage(e.target.value)} aria-label="Next stage"><option value="">Record next stage…</option>{(STAGES_LIST as readonly string[]).filter((x) => !done.has(x)).map((x) => <option key={x}>{x}</option>)}</select>
            <input className={inputCls} value={ev} onChange={(e) => setEv(e.target.value)} placeholder="Evidence (required): what happened, with a document or email reference" />
            <Btn disabled={!stage || busy === "stage"} onClick={async () => { if (await act("stage", { action: "stage", stage, evidence: ev }, `Recorded: ${stage}`)) { setStage(""); setEv(""); } }}>Record</Btn>
          </div>
        </Card>
      </div>

      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-4">
        <Card title="Key facts" dense>
          <dl className="grid grid-cols-[110px_minmax(0,1fr)] gap-x-3 gap-y-2 p-4 text-[13.5px]">
            <dt className="text-muted">Agency</dt><dd>{BEAUMONT.agency}</dd>
            <dt className="text-muted">Type</dt><dd>{BEAUMONT.method}</dd>
            <dt className="text-muted">Evaluation</dt><dd>{BEAUMONT.evaluation}</dd>
            <dt className="text-muted">Award</dt><dd>Single award (p.7)</dd>
            <dt className="text-muted">Delivery</dt><dd>Weekly, Jan 4 – Mar 31, 2027 · first delivery Jan 8</dd>
            <dt className="text-muted">Deliver to</dt><dd>{BEAUMONT.deliverTo}</dd>
            <dt className="text-muted">Amendments</dt><dd>{BEAUMONT.amendments.note}</dd>
          </dl>
        </Card>
        <Card title="Contracting contacts" dense>
          <div className="divide-y divide-line/70 text-[13.5px]">
            {BEAUMONT.contacts.map((c) => <div key={c.email} className="px-4 py-2.5"><div className="font-medium">{c.name}</div><div className="text-[12.5px] text-muted">{c.role}</div><a className="text-accent hover:underline" href={`mailto:${c.email}`}>{c.email}</a></div>)}
            <p className="px-4 py-2.5 text-[12.5px] text-muted">Questions in writing to the contracting officer only. Don’t contact other government staff about the quote (p.6).</p>
          </div>
        </Card>
        <Card title="How to submit" dense>
          <div className="grid gap-1.5 p-4 text-[13.5px]"><div><b>Email</b> to both: {BEAUMONT.submission.email.join(" and ")}</div><div><b>USPS:</b> {BEAUMONT.submission.usps}</div><div><b>FedEx / carrier:</b> {BEAUMONT.submission.carrier}</div><div className="text-muted">Not accepted: {BEAUMONT.submission.notAccepted}. Pages {BEAUMONT.submission.page}.</div></div>
        </Card>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- Documents, line items, incumbents
function Documents() {
  return (
    <Card title="Solicitation documents" dense action={<a href={`/how-to-bid?notice=${BEAUMONT.noticeId}`} className="text-[13px] text-accent hover:underline">Step-by-step from the PDF →</a>}>
      <div className="divide-y divide-line/70 text-[14px]">
        {BEAUMONT.documents.map((d) => <div key={d.name} className="px-4 py-3"><a href={d.url} target="_blank" rel="noreferrer" className="font-medium text-accent hover:underline">{d.name} ↗</a><div className="text-[12.5px] text-muted">{d.file ? `${d.file} · ` : ""}retrieved {d.retrieved}. {d.note}</div></div>)}
        <div className="px-4 py-3 text-[13.5px]"><b>Amendments:</b> {BEAUMONT.amendments.note}</div>
        <div className="px-4 py-3 text-[13.5px]"><b>Quotation form:</b> the SF 1449 on pages 1–2 of the solicitation. Offeror completes blocks 12, 17, 23, 24 and 30, plus UEI and email on the schedule (p.1).</div>
      </div>
    </Card>
  );
}

function LineItems() {
  return (
    <div className="grid gap-3">
      {BEAUMONT.lineItems.map((l) => (
        <Card key={l.clin} title={`CLIN ${l.clin} · ${l.name}`}>
          <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_240px]">
            <p className="text-[14px] leading-relaxed">{l.spec}</p>
            <dl className="grid grid-cols-[90px_minmax(0,1fr)] gap-y-1.5 rounded-md bg-panel-2 p-3 text-[13.5px]">
              <dt className="text-muted">Quantity</dt><dd className="font-semibold">{l.qty.toLocaleString("en-US")} {l.unit}</dd>
              <dt className="text-muted">Unit</dt><dd>{l.unitLabel}</dd>
              <dt className="text-muted">Equals</dt><dd>{l.equivalent}</dd>
              <dt className="text-muted">Price</dt><dd>{l.priceBasis}</dd>
              <dt className="text-muted">Weekly</dt><dd>≈ {Math.round(l.qty / 13).toLocaleString("en-US")} {l.unit} (13 weeks; actual set after award)</dd>
              <dt className="text-muted">Source</dt><dd>Solicitation p.{l.page}</dd>
            </dl>
          </div>
        </Card>
      ))}
      <p className="text-[13px] text-muted">{BEAUMONT.delivery}</p>
    </div>
  );
}

function Incumbents() {
  const total = AWARDS.filter((a) => !a.note?.includes("Cereal")).reduce((s, a) => s + a.amount, 0);
  const by = new Map<string, number>(); AWARDS.forEach((a) => by.set(a.recipient, (by.get(a.recipient) ?? 0) + 1));
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Prior awards found" value={AWARDS.length} sub="FCC Beaumont, verified" />
        <Stat label="Bread award total" value={usd0(total)} sub="since Apr 2025 (excl. cereal)" />
        <Stat label="Most awards" value="Bimbo" sub={`${by.get("Bimbo Bakeries USA, Inc.")} orders`} />
        <Stat label="Latest bread winners" value="Bimbo + East" sub="FY27 Q1 (split)" />
      </div>
      <Card title="Prior FCC Beaumont awards" dense>
        <div className="overflow-x-auto"><table className="w-full min-w-[720px] text-[13.5px]"><thead className="text-left text-[12px] text-muted"><tr><th className="px-4 py-2">Award</th><th>Winner</th><th className="text-right">Amount</th><th className="pl-4">Period</th><th className="pl-4">Description</th></tr></thead><tbody>
          {AWARDS.map((a) => <tr key={a.piid} className="border-t border-line/70"><td className="px-4 py-2 font-mono text-[12.5px]">{a.piid}</td><td>{a.recipient}</td><td className="text-right tabular-nums">{usd(a.amount)}</td><td className="pl-4 text-muted">{a.start} – {a.end}</td><td className="pl-4">{a.description}{a.note && <div className="text-[12px] text-muted">{a.note}</div>}</td></tr>)}
        </tbody></table></div>
        <p className="px-4 py-3 text-[12.5px] text-muted">{AWARDS_SOURCE} Procurement frequency: quarterly. Kosher items have sometimes been bought separately from resellers.</p>
      </Card>
      <Card title={`Imported research: ${GROK_IMPORT.title}`} dense>
        <div className="divide-y divide-line/70 text-[13.5px]">
          {GROK_IMPORT.claims.map((c) => <div key={c.claim} className="grid gap-1 px-4 py-2.5 sm:grid-cols-[130px_minmax(0,1fr)]"><div><Badge tone={c.status === "verified" ? "pos" : c.status === "conflict" ? "neg" : "warn"}>{c.status === "verified" ? "Verified" : c.status === "conflict" ? "Conflicts" : "Unverified"}</Badge></div><div><div>{c.claim}</div><div className="text-[12.5px] text-muted">{c.check}</div></div></div>)}
        </div>
        <p className="px-4 py-3 text-[12.5px] text-muted">Imported {GROK_IMPORT.imported} from <a href={GROK_IMPORT.url} target="_blank" rel="noreferrer" className="text-accent hover:underline">the GrokBot report ↗</a>. Historical award totals are not unit prices: per-unit prices from Houston are unverified reference points.</p>
      </Card>
    </div>
  );
}

// ---------------------------------------------------------------- Suppliers
function Suppliers({ s, busy, act }: { s: MissionState; busy: string; act: Act }) {
  const [f, setF] = useState<"all" | SupplierStatus>("all");
  const [open, setOpen] = useState<string | null>(null);
  const [imp, setImp] = useState(false);
  const list = s.suppliers.filter((x) => f === "all" || x.status === f);
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <div className="flex flex-wrap items-center gap-2">
        {(["all", ...Object.keys(STATUS_LABEL)] as const).map((k) => { const n = k === "all" ? s.suppliers.length : s.suppliers.filter((x) => x.status === k).length; return <button key={k} onClick={() => setF(k as typeof f)} className={cn("rounded-full border px-3 py-1.5 text-[13px]", f === k ? "border-accent bg-accent/10 text-accent" : "border-line text-muted hover:text-fg")}>{k === "all" ? "All" : STATUS_LABEL[k as SupplierStatus]} {n}</button>; })}
        <span className="flex-1" />
        <Btn onClick={() => setImp((v) => !v)}>{imp ? "Close import" : "Import research (JSON or CSV)"}</Btn>
      </div>
      {imp && <ResearchImport busy={busy} act={act} onDone={() => setImp(false)} />}
      <p className="text-[13px] text-muted">Every supplier starts as <b>Discovered</b>. None has been contacted. Statuses change only with evidence; “Approved” needs a written quote. Supplier map: not available yet (needs a Google Maps/Places key), so suppliers are listed by location.</p>
      <div className="grid gap-2">
        {list.map((x) => (
          <div key={x.id} className="rounded-lg border border-line bg-panel">
            <button className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 text-left" onClick={() => setOpen(open === x.id ? null : x.id)} aria-expanded={open === x.id}>
              <div className="min-w-0"><div className="truncate font-medium">{x.name}</div><div className="truncate text-[12.5px] text-muted">{[x.city, x.state].filter(Boolean).join(", ") || "Location unknown"}{x.type ? ` · ${x.type}` : ""}{x.fit ? ` · ${x.fit}` : ""}</div></div>
              <div className="flex items-center gap-2"><Badge tone={STATUS_TONE[x.status]}>{STATUS_LABEL[x.status]}</Badge>{x.quotes.length > 0 && <Badge tone="pos">{x.quotes.length} quote{x.quotes.length > 1 ? "s" : ""}</Badge>}</div>
            </button>
            {open === x.id && <SupplierDetail x={x} busy={busy} act={act} />}
          </div>
        ))}
      </div>
    </div>
  );
}

function SupplierDetail({ x, busy, act }: { x: MissionSupplier; busy: string; act: Act }) {
  const [st, setSt] = useState<SupplierStatus>(x.status); const [ev, setEv] = useState("");
  const [q, setQ] = useState({ clin: "0001", unitCost: "", unitBasis: "per 12-pack, delivered", deliveryIncluded: true, validUntil: "", documentRef: "", note: "" });
  const [to, setTo] = useState(x.email ?? ""); const [pers, setPers] = useState("");
  return (
    <div className="grid gap-4 border-t border-line px-4 py-4 text-[13.5px] lg:grid-cols-2">
      <div className="grid content-start gap-1.5">
        {x.address && <div><span className="text-muted">Address: </span>{x.address}</div>}
        {x.website && <div><span className="text-muted">Website: </span><a href={x.website} target="_blank" rel="noreferrer" className="text-accent hover:underline">{x.website}</a></div>}
        {x.phone && <div><span className="text-muted">Phone: </span>{x.phone}</div>}
        {x.email && <div><span className="text-muted">Email: </span>{x.email}</div>}
        {x.contact && <div><span className="text-muted">Contact: </span>{x.contact}</div>}
        {x.kosherCert && <div><span className="text-muted">Kosher: </span>{x.kosherCert}</div>}
        {x.notes && <div className="text-muted">{x.notes}</div>}
        <div className="text-[12.5px] text-muted">Origin: {x.origin}{x.statusEvidence ? ` · Status evidence: ${x.statusEvidence}` : ""}</div>
        {x.sources.length > 0 && <div className="text-[12.5px]"><span className="text-muted">Sources: </span>{x.sources.map((u, i) => /^https?:/.test(u) ? <a key={i} href={u} target="_blank" rel="noreferrer" className="mr-2 break-all text-accent hover:underline">{new URL(u).hostname}</a> : <span key={i} className="mr-2">{u}</span>)}</div>}
        {x.quotes.length > 0 && <div className="mt-2 rounded-md bg-panel-2 p-2">{x.quotes.map((qq) => <div key={qq.id}>CLIN {qq.clin}: <b>{usd(qq.unitCost, 4)}</b> {qq.unitBasis} · {qq.documentRef}</div>)}</div>}
      </div>
      <div className="grid content-start gap-3">
        <div className="grid gap-2 rounded-md border border-line p-3"><div className="font-medium">Change status</div>
          <select className={inputCls} value={st} onChange={(e) => setSt(e.target.value as SupplierStatus)} aria-label="Status">{Object.entries(STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
          <input className={inputCls} value={ev} onChange={(e) => setEv(e.target.value)} placeholder="Evidence (e.g. spoke with sales 12/12, confirmed by email)" />
          <Btn disabled={busy === `st:${x.id}`} onClick={() => act(`st:${x.id}`, { action: "supplierStatus", supplierId: x.id, status: st, evidence: ev || undefined }, `${x.name}: ${STATUS_LABEL[st]}`)}>Save status</Btn></div>
        <div className="grid gap-2 rounded-md border border-line p-3"><div className="font-medium">Draft an RFQ (goes to your Approval queue)</div>
          <input className={inputCls} value={to} onChange={(e) => setTo(e.target.value)} placeholder="Recipient email (verified)" />
          <textarea className={cn(inputCls, "min-h-[64px]")} value={pers} onChange={(e) => setPers(e.target.value)} placeholder="Personal note for this supplier (optional)" />
          <Btn disabled={busy === `rfq:${x.id}`} onClick={() => act(`rfq:${x.id}`, { action: "draftRfq", supplierId: x.id, to: to || undefined, personalize: pers || undefined }, "RFQ drafted. It is waiting in the Approval queue and has not been sent.")}>{x.rfqApprovalId ? "Draft again" : "Draft RFQ"}</Btn></div>
        <div className="grid gap-2 rounded-md border border-line p-3"><div className="font-medium">Record a written quote</div>
          <div className="grid grid-cols-2 gap-2"><select className={inputCls} value={q.clin} onChange={(e) => setQ({ ...q, clin: e.target.value, unitBasis: e.target.value === "0003" ? "per 1 oz slice, delivered" : "per 12-pack, delivered" })} aria-label="Line item"><option value="0001">CLIN 0001 hamburger rolls</option><option value="0002">CLIN 0002 hot dog rolls</option><option value="0003">CLIN 0003 kosher bread</option></select>
            <input className={inputCls} inputMode="decimal" value={q.unitCost} onChange={(e) => setQ({ ...q, unitCost: e.target.value })} placeholder={q.clin === "0003" ? "Cost per slice" : "Cost per 12-pack"} /></div>
          <input className={inputCls} value={q.documentRef} onChange={(e) => setQ({ ...q, documentRef: e.target.value })} placeholder="Written quote reference (file name, or email date + sender)" />
          <label className="flex items-center gap-2"><input type="checkbox" checked={q.deliveryIncluded} onChange={(e) => setQ({ ...q, deliveryIncluded: e.target.checked })} /> Price includes delivery to Beaumont</label>
          <Btn disabled={busy === `q:${x.id}`} onClick={() => act(`q:${x.id}`, { action: "quote", supplierId: x.id, clin: q.clin, unitCost: Number(q.unitCost), unitBasis: q.unitBasis, deliveryIncluded: q.deliveryIncluded, documentRef: q.documentRef, validUntil: q.validUntil || undefined, note: q.note || undefined }, "Quote recorded.")}>Record quote</Btn>
          <p className="text-[12px] text-muted">For the kosher bread, divide the loaf price by slices per loaf.</p></div>
      </div>
    </div>
  );
}

function ResearchImport({ busy, act, onDone }: { busy: string; act: Act; onDone: () => void }) {
  const [txt, setTxt] = useState(""); const [err, setErr] = useState("");
  const run = async () => {
    setErr("");
    let data: unknown;
    try {
      const t = txt.trim();
      if (t.startsWith("{")) data = JSON.parse(t);
      else {
        const rows = parseCsv(t); const h = rows[0].map((x) => x.trim().toLowerCase());
        const col = (r: string[], k: string) => { const i = h.indexOf(k); return i >= 0 && r[i]?.trim() ? r[i].trim() : undefined; };
        data = { missionId: `csv-${Date.now()}`, agent: "CSV import", suppliers: rows.slice(1).filter((r) => r.some((c) => c.trim())).map((r) => ({ name: col(r, "name"), website: col(r, "website"), address: col(r, "address"), city: col(r, "city"), state: col(r, "state"), phone: col(r, "phone"), email: col(r, "email"), contactPerson: col(r, "contact"), products: col(r, "products")?.split(/;\s*/), sources: (col(r, "sources") ?? "").split(/\s+/).filter(Boolean) })) };
      }
    } catch (e) { setErr(`Couldn’t read it: ${(e as Error).message}`); return; }
    if (await act("imp", { action: "research", data }, "Research imported. New suppliers are marked Discovered (unverified).")) onDone();
  };
  return (
    <Card title="Import research (GrokBot or other)">
      <p className="mb-2 text-[13px] text-muted">Paste JSON in the documented schema (docs/RESEARCH_IMPORT.md) or CSV with columns <code>name, website, address, city, state, phone, email, contact, products, sources</code>. Every supplier needs at least one source URL. Imported data is treated as unverified, and duplicates by name are skipped.</p>
      <textarea className={cn(inputCls, "min-h-[140px] font-mono text-[12.5px]")} value={txt} onChange={(e) => setTxt(e.target.value)} aria-label="Research data" />
      {err && <div className="mt-2 text-[13px] text-neg">{err}</div>}
      <div className="mt-2"><Btn variant="primary" disabled={!txt.trim() || busy === "imp"} onClick={run}>{busy === "imp" ? "Importing…" : "Import"}</Btn></div>
    </Card>
  );
}
function parseCsv(t: string): string[][] {
  const out: string[][] = []; let row: string[] = [], cell = "", q = false;
  for (let i = 0; i < t.length; i++) { const c = t[i];
    if (q) { if (c === '"' && t[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c; }
    else if (c === '"') q = true; else if (c === ",") { row.push(cell); cell = ""; } else if (c === "\n" || c === "\r") { if (c === "\r" && t[i + 1] === "\n") i++; row.push(cell); out.push(row); row = []; cell = ""; } else cell += c; }
  row.push(cell); out.push(row); return out;
}

// ---------------------------------------------------------------- Negotiations
function Negotiations({ s, approvals, best }: { s: MissionState; approvals: { id: string; title: string; status: string; to?: string }[]; best: Best }) {
  const quoted = s.suppliers.filter((x) => x.quotes.length);
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <Card title="Outgoing drafts (Approval queue)" action={<Link href="/agents#approvals" className="text-[13px] text-accent hover:underline">Open queue →</Link>} dense>
        {approvals.length ? <div className="divide-y divide-line/70 text-[13.5px]">{approvals.map((a) => <div key={a.id} className="flex flex-wrap justify-between gap-2 px-4 py-2.5"><span className="min-w-0">{a.title}{a.to ? <span className="text-muted"> · to {a.to}</span> : ""}</span><Badge tone={a.status === "approved" ? "pos" : a.status === "rejected" ? "neg" : "warn"}>{a.status}</Badge></div>)}</div>
          : <p className="px-4 py-3 text-[13.5px] text-muted">No drafts yet. Draft RFQs from the Suppliers tab, and the contracting-officer questions from Overview.</p>}
        <p className="px-4 pb-3 text-[12.5px] text-muted">Approving a draft does not send it. No email integration is connected, so send approved drafts from your own email and record the reply here.</p>
      </Card>
      <Card title="Quote comparison (written quotes only)" dense>
        {quoted.length ? <div className="overflow-x-auto"><table className="w-full min-w-[560px] text-[13.5px]"><thead className="text-left text-[12px] text-muted"><tr><th className="px-4 py-2">Supplier</th><th>CLIN 0001 / pack</th><th>CLIN 0002 / pack</th><th>CLIN 0003 / slice</th><th>Status</th></tr></thead><tbody>
          {quoted.map((x) => { const c = (k: string) => { const v = x.quotes.filter((q) => q.clin === k).sort((a, b) => a.unitCost - b.unitCost)[0]; return v ? <span className={cn(best.by[k]?.supplier === x.name && "font-semibold text-pos")}>{usd(v.unitCost, k === "0003" ? 4 : 2)}{v.deliveryIncluded ? "" : " + freight"}</span> : <span className="text-muted">—</span>; };
            return <tr key={x.id} className="border-t border-line/70"><td className="px-4 py-2">{x.name}</td><td>{c("0001")}</td><td>{c("0002")}</td><td>{c("0003")}</td><td><Badge tone={STATUS_TONE[x.status]}>{STATUS_LABEL[x.status]}</Badge></td></tr>; })}
        </tbody></table></div> : <p className="px-4 py-3 text-[13.5px] text-muted">No written supplier quotes yet. Nothing here is estimated.</p>}
      </Card>
      <Card title="Negotiation priorities">
        <ul className="list-disc space-y-1.5 pl-5 text-[13.5px]">
          <li>Ask each bakery its size (employees) and where the bread is baked: this decides nonmanufacturer-rule eligibility if the set-aside applies.</li>
          <li>Ask for Net 30 or longer so supplier payments line up with government payment; the Financials tab shows the cash you need otherwise.</li>
          <li>Ask for a supply commitment that is contingent on award and holds the price for 60 days.</li>
          <li>For the kosher bread, get the certificate naming the product and agency, and the loaf weight and slice count.</li>
          <li>Never share other bidders’ prices or ask for nonpublic procurement information.</li>
        </ul>
      </Card>
    </div>
  );
}

// ---------------------------------------------------------------- Financials
function Financials({ inputs, best, busy, act, savedAt }: { inputs: PricingInputs; best: Best; busy: string; act: Act; savedAt?: string }) {
  const [v, setV] = useState<PricingInputs>(inputs);
  const ready = v.lines.every((l) => l.supplierUnitCost > 0);
  const r = ready ? priceBid(v) : null;
  const st = ready ? stressTest(v) : [];
  const num = (k: keyof PricingInputs) => (e: React.ChangeEvent<HTMLInputElement>) => setV({ ...v, [k]: Number(e.target.value) || 0 });
  const field = (label: string, k: keyof PricingInputs, hint?: string) => <label className="grid gap-1 text-[13px]"><span className="text-muted">{label}</span><input className={inputCls} inputMode="decimal" value={String(v[k])} onChange={num(k)} />{hint && <span className="text-[11.5px] text-muted">{hint}</span>}</label>;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 xl:grid-cols-[minmax(0,1fr)_400px]">
      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-4">
        <Card title="Supplier cost per government unit">
          <div className="grid gap-3">
            {v.lines.map((l, i) => { const li = BEAUMONT.lineItems[i]; const q = best.by[l.clin]; return (
              <div key={l.clin} className="grid items-end gap-2 sm:grid-cols-[minmax(0,1fr)_160px]">
                <div className="text-[13.5px]"><b>CLIN {l.clin}</b> {li.name} · {l.qty.toLocaleString("en-US")} {li.unit}<div className="text-[12px] text-muted">{q ? `Lowest written quote: ${usd(q.cost, 4)} from ${q.supplier}` : "No written quote yet: what you enter is an estimate."}</div></div>
                <input className={inputCls} inputMode="decimal" aria-label={`Cost CLIN ${l.clin}`} value={l.supplierUnitCost || ""} placeholder={li.unit === "EA" ? "$ per slice" : "$ per 12-pack"} onChange={(e) => { const lines = [...v.lines]; lines[i] = { ...l, supplierUnitCost: Number(e.target.value) || 0, costVerified: Boolean(q && Number(e.target.value) === q.cost) }; setV({ ...v, lines }); }} />
              </div>); })}
            <p className="text-[12px] text-muted">Reference only, not verified: the GrokBot report cites a Houston Q1 FY27 abstract (Bimbo ≈ $0.2375 per bun, $1.89 per kosher loaf ≈ $0.086 per slice at 22 slices). Not a historical winning price for Beaumont.</p>
          </div>
        </Card>
        <Card title="Costs, margin and terms">
          <div className="grid gap-3 sm:grid-cols-3">
            {field("Target margin on price (%)", "marginPct")}{field("Contingency (% of direct cost)", "contingencyPct")}{field("Freight per week ($)", "freightPerWeek", "0 if supplier prices are delivered")}
            {field("Insurance ($)", "insurance")}{field("Admin ($)", "admin")}{field("Weeks of delivery", "weeks")}
            {field("Supplier paid after (days)", "supplierTermsDays", "0 = on delivery; 30 = Net 30")}{field("Government pays after (days)", "govPayDays", "Prompt Payment Act: typically 30")}{field("Supplier deposit ($)", "deposit")}
            {field("Verified cash available ($)", "cashAvailable")}{field("Committed financing ($)", "committedFinancing", "Only if a lender committed in writing")}{field("Financing rate (% a year)", "financingRatePct")}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-3"><Btn variant="primary" disabled={!ready || busy === "pr"} onClick={() => act("pr", { action: "pricing", inputs: v }, "Pricing model saved.")}>Save pricing model</Btn>{savedAt && <span className="text-[12.5px] text-muted" suppressHydrationWarning>Last saved {when(savedAt)}</span>}</div>
        </Card>
        {r && <Card title="Stress tests (quoted prices held fixed)" dense><div className="overflow-x-auto"><table className="w-full min-w-[520px] text-[13.5px]"><thead className="text-left text-[12px] text-muted"><tr><th className="px-4 py-2">Scenario</th><th className="text-right">Net profit</th><th className="text-right">Margin</th><th className="pr-4 text-right">Peak cash need</th></tr></thead><tbody>{st.map((x) => <tr key={x.name} className="border-t border-line/70"><td className="px-4 py-2">{x.name}</td><td className={cn("text-right tabular-nums", x.netProfit < 0 && "text-neg")}>{usd0(x.netProfit)}</td><td className="text-right tabular-nums">{x.marginPct}%</td><td className={cn("pr-4 text-right tabular-nums", !x.fundable && "text-warn")}>{usd0(x.maxDeficit)}</td></tr>)}</tbody></table></div></Card>}
      </div>
      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-4">
        {!r ? <Card title="Result"><p className="text-[13.5px] text-muted">Enter a supplier cost for all three line items to price the bid.</p></Card> : <>
          <Card title="Quote prices" dense>
            <div className="divide-y divide-line/70 text-[13.5px]">{r.lines.map((l, i) => <div key={l.clin} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 px-4 py-2.5"><div>CLIN {l.clin}<div className="text-[12px] text-muted">break-even {usd(l.breakEvenUnit, v.lines[i].priceDecimals)}</div></div><div className="text-right"><div className="font-semibold tabular-nums">{usd(l.unitPrice, v.lines[i].priceDecimals)}</div><div className="text-[12px] tabular-nums text-muted">{usd(l.extended)}</div></div></div>)}
              <div className="flex justify-between px-4 py-2.5 font-semibold"><span>Total quotation</span><span className="tabular-nums">{usd(r.revenue)}</span></div></div>
          </Card>
          <Card title="Profit" dense><dl className="grid grid-cols-[minmax(0,1fr)_auto] gap-y-1.5 px-4 py-3 text-[13.5px] tabular-nums">
            <dt>Supplier cost</dt><dd>{usd(r.supplierCost)}</dd><dt>Freight</dt><dd>{usd(r.freight)}</dd><dt>Insurance + admin</dt><dd>{usd(r.insurance + r.admin)}</dd><dt>Financing</dt><dd>{usd(r.financing)}</dd><dt>Contingency</dt><dd>{usd(r.contingency)}</dd>
            <dt className="font-semibold">Gross profit</dt><dd className="font-semibold">{usd(r.grossProfit)}</dd><dt className="font-semibold">Net operating profit</dt><dd className={cn("font-semibold", r.netProfit < 0 ? "text-neg" : "text-pos")}>{usd(r.netProfit)} ({r.marginPct}%)</dd>
          </dl><p className="px-4 pb-3 text-[12px] text-muted">{r.confidence === "low" ? "Estimate: at least one cost is not from a written quote." : "All costs from written supplier quotes."} Projected, not booked revenue.</p></Card>
          <Card title="Working capital" dense><dl className="grid grid-cols-[minmax(0,1fr)_auto] gap-y-1.5 px-4 py-3 text-[13.5px] tabular-nums">
            <dt>Weekly purchases</dt><dd>{usd(r.weeklyPurchase)}</dd><dt>Peak cash need</dt><dd className="font-semibold">{usd(r.maxDeficit)}</dd><dt>Verified cash + committed financing</dt><dd>{usd(v.cashAvailable + v.committedFinancing)}</dd>
          </dl><div className="px-4 pb-3">{r.fundable ? <Badge tone="pos">Fundable with verified resources</Badge> : <Badge tone="neg">Short {usd0(r.fundingGap)}: not fundable yet</Badge>}</div></Card>
        </>}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- Compliance
function Compliance({ comp, busy, act }: { comp: Comp[]; busy: string; act: Act }) {
  const [edit, setEdit] = useState<string | null>(null); const [st, setSt] = useState<ComplianceClass>("verified_compliant"); const [ev, setEv] = useState("");
  return (
    <Card title="Compliance matrix" dense>
      <div className="overflow-x-auto"><table className="w-full min-w-[900px] text-[13px]"><thead className="text-left text-[12px] text-muted"><tr><th className="px-4 py-2">Requirement</th><th>Source · page</th><th>Clause</th><th>Evidence required</th><th>Owner</th><th>Status</th><th className="pr-4">Outstanding issue</th></tr></thead><tbody>
        {comp.map((r) => (<Fragment key={r.id}>
          <tr className="border-t border-line/70 align-top"><td className="px-4 py-2">{r.requirement}{r.material && <span className="ml-1 text-[11px] text-warn">material</span>}</td><td className="text-muted">p.{r.page}</td><td className="text-muted">{r.clause ?? "—"}</td><td>{r.evidence}{r.evidenceNote && <div className="mt-1 text-[12px] text-pos">✓ {r.evidenceNote}</div>}</td><td>{r.owner}</td><td><button onClick={() => { setEdit(edit === r.id ? null : r.id); setSt(r.status === "verified_compliant" ? "pending_verification" : "verified_compliant"); setEv(""); }} title="Change status"><Badge tone={COMP_TONE[r.status]}>{COMP_LABEL[r.status]}</Badge></button></td><td className="pr-4 text-muted">{r.issue ?? "—"}</td></tr>
          {edit === r.id && <tr><td colSpan={7} className="bg-panel-2 px-4 py-3"><div className="grid gap-2 sm:grid-cols-[220px_minmax(0,1fr)_auto]"><select className={inputCls} value={st} onChange={(e) => setSt(e.target.value as ComplianceClass)} aria-label="Status">{Object.entries(COMP_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select><input className={inputCls} value={ev} onChange={(e) => setEv(e.target.value)} placeholder="Evidence: what you checked and where (required to mark resolved)" /><Btn disabled={busy === `c:${r.id}`} onClick={async () => { if (await act(`c:${r.id}`, { action: "compliance", rowId: r.id, status: st, evidence: ev || undefined }, "Compliance updated.")) setEdit(null); }}>Save</Btn></div></td></tr>}
        </Fragment>))}
      </tbody></table></div>
      <p className="px-4 py-3 text-[12.5px] text-muted">Source: {comp[0]?.source.split(";")[0]}. Bid submission stays blocked while any material requirement is unresolved.</p>
    </Card>
  );
}

// ---------------------------------------------------------------- Bid builder
function BidBuilder({ pricing, inputs, comp, score }: { pricing: ReturnType<typeof priceBid> | null; inputs: PricingInputs; comp: Comp[]; score: ReturnType<typeof readiness> }) {
  const [loaf, setLoaf] = useState({ weight: "", slices: "" });
  const blockers = [
    ...comp.filter((r) => r.material && !(r.status === "verified_compliant" || r.status === "not_applicable")).map((r) => `Compliance: ${r.requirement}`),
    ...(pricing ? [] : ["Pricing: enter supplier costs for all three line items"]),
    ...(pricing && pricing.confidence === "low" ? ["Pricing: at least one cost is not from a written supplier quote"] : []),
    ...(pricing && !pricing.fundable ? ["Funding: peak cash need is not covered by verified cash or committed financing"] : []),
    ...(!loaf.weight || !loaf.slices ? ["CLIN 0003: state loaf size and slices per loaf"] : []),
    ...(score.blocked ? [`Readiness: ${score.tier}`] : []),
  ];
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
      <Card title="Quote schedule (SF 1449 continuation, Section B)" dense>
        <div className="overflow-x-auto"><table className="w-full min-w-[620px] text-[13.5px]"><thead className="text-left text-[12px] text-muted"><tr><th className="px-4 py-2">Item</th><th>Supplies</th><th className="text-right">Qty</th><th>Unit</th><th className="text-right">Unit price (23)</th><th className="pr-4 text-right">Amount (24)</th></tr></thead><tbody>
          {BEAUMONT.lineItems.map((l, i) => <tr key={l.clin} className="border-t border-line/70 align-top"><td className="px-4 py-2 font-mono">{l.clin}</td><td>{l.name}{l.clin === "0003" && <div className="mt-1 grid grid-cols-2 gap-2"><input className={inputCls} value={loaf.weight} onChange={(e) => setLoaf({ ...loaf, weight: e.target.value })} placeholder="Loaf size, e.g. 1.5 lb" /><input className={inputCls} value={loaf.slices} onChange={(e) => setLoaf({ ...loaf, slices: e.target.value })} placeholder="Slices per loaf" /></div>}</td><td className="text-right tabular-nums">{l.qty.toLocaleString("en-US")}</td><td>{l.unit}</td><td className="text-right tabular-nums">{pricing ? usd(pricing.lines[i].unitPrice, inputs.lines[i].priceDecimals) : "—"}</td><td className="pr-4 text-right tabular-nums">{pricing ? usd(pricing.lines[i].extended) : "—"}</td></tr>)}
          <tr className="border-t border-line font-semibold"><td className="px-4 py-2" colSpan={5}>Total</td><td className="pr-4 text-right tabular-nums">{pricing ? usd(pricing.revenue) : "—"}</td></tr>
        </tbody></table></div>
        <div className="grid gap-1 px-4 py-3 text-[13px] text-muted"><div>Block 17a (offeror name, address, phone, UEI) and block 30 (signature) come from your verified SAM.gov record and are signed by you. Contract Atlas never fills a signature, certification or UEI it hasn’t verified.</div><div>Block 12 discount terms: optional. Put all pricing only on the line items (p.6).</div></div>
      </Card>
      <Card title="Bid / no-bid" dense>
        <div className="px-4 py-3">
          {blockers.length ? <><Badge tone="neg">Not ready: {blockers.length} blocker{blockers.length > 1 ? "s" : ""}</Badge><ul className="mt-2 list-disc space-y-1 pl-4 text-[13px]">{blockers.map((b) => <li key={b}>{b}</li>)}</ul></> : <Badge tone="pos">Ready for your approval</Badge>}
          <p className="mt-3 text-[12.5px] text-muted">Submission needs your explicit approval and is sent by you to {BEAUMONT.submission.email.join(" and ")} before {BEAUMONT.deadlineText}. Contract Atlas does not submit bids.</p>
        </div>
      </Card>
    </div>
  );
}

// ---------------------------------------------------------------- Activity
function Activity({ s }: { s: MissionState }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
      <Card title="Activity log" dense>
        <ol className="divide-y divide-line/70 text-[13.5px]">{s.activity.map((a, i) => <li key={i} className="px-4 py-2.5"><div className="flex flex-wrap justify-between gap-2"><span className="font-medium">{a.action}</span><span className="text-[12px] text-muted" suppressHydrationWarning>{when(a.at)} · {a.actor}</span></div>{a.detail && <div className="text-[12.5px] text-muted">{a.detail}</div>}{a.sources?.length ? <div className="text-[12px]">{a.sources.map((u) => <a key={u} href={u} target="_blank" rel="noreferrer" className="mr-2 break-all text-accent hover:underline">{u.replace(/^https?:\/\//, "").slice(0, 60)}</a>)}</div> : null}</li>)}</ol>
      </Card>
      <Card title="Research imports" dense>
        <div className="divide-y divide-line/70 text-[13px]">{s.research.map((r) => <div key={r.id + r.at} className="px-4 py-2.5"><div className="font-medium">{r.id}</div><div className="text-muted" suppressHydrationWarning>{r.source} · {when(r.at)} · {r.claims} findings · {r.suppliers} suppliers</div></div>)}</div>
        <p className="px-4 py-3 text-[12px] text-muted">These entries are real actions only. Background agents are not running on a schedule for this mission yet.</p>
      </Card>
    </div>
  );
}
