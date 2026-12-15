import Link from "next/link";
import type { LeadFilter, LeadRow } from "@/lib/filters";
import type { Company } from "@/lib/types";
import { PIPELINE_STAGES, STAGE_LABEL } from "@/lib/types";
import { Badge, DemoTag, Empty, ScoreBadge, StageBadge, Table, td, usd } from "./ui";

const sel = "w-full rounded-lg border border-line bg-white px-2 py-1.5 text-[13px]";

/** GET form so filters work without JavaScript and survive reloads/bookmarks. */
export function FilterBar({ f, all, action, keep }: { f: LeadFilter; all: Company[]; action: string; keep?: Record<string, string> }) {
  const uniq = (xs: (string | undefined)[]) => [...new Set(xs.filter(Boolean) as string[])].sort();
  const countries = uniq(all.map((c) => c.country));
  const states = uniq(all.map((c) => c.state));
  const industries = uniq(all.map((c) => c.industry));
  return (
    <form action={action} className="mb-4 grid grid-cols-2 gap-2 rounded-xl border border-line bg-white p-3 sm:grid-cols-3 lg:grid-cols-6">
      {keep && Object.entries(keep).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <input name="q" defaultValue={f.q} placeholder="Search name, domain, keyword" className={`${sel} col-span-2 sm:col-span-3 lg:col-span-2`} />
      <select name="country" defaultValue={f.country} className={sel} aria-label="Country">
        <option value="">All countries</option>
        {countries.map((c) => <option key={c}>{c}</option>)}
      </select>
      <select name="state" defaultValue={f.state} className={sel} aria-label="State">
        <option value="">All states</option>
        {states.map((c) => <option key={c}>{c}</option>)}
      </select>
      <input name="city" defaultValue={f.city} placeholder="City" className={sel} />
      <select name="industry" defaultValue={f.industry} className={sel} aria-label="Industry">
        <option value="">All industries</option>
        {industries.map((c) => <option key={c}>{c}</option>)}
      </select>
      <select name="minScore" defaultValue={f.minScore} className={sel} aria-label="Minimum score">
        <option value="">Any score</option>
        <option value="90">90+ (green)</option>
        <option value="80">80+ (blue+)</option>
        <option value="70">70+ (qualified)</option>
        <option value="60">60+</option>
      </select>
      <select name="funding" defaultValue={f.funding} className={sel} aria-label="Funding">
        <option value="">Any funding status</option>
        <option value="raised">Verified funds raised</option>
        <option value="any">Any funding/launch signal</option>
        <option value="none">No funding info</option>
      </select>
      <select name="intent" defaultValue={f.intent} className={sel} aria-label="Buying intent">
        <option value="">Any intent</option>
        <option value="confirmed">Confirmed intent</option>
        <option value="any">Confirmed or speculative</option>
      </select>
      <select name="minValue" defaultValue={f.minValue} className={sel} aria-label="Estimated value">
        <option value="">Any est. value</option>
        <option value="2000">$2,000+</option>
        <option value="5000">$5,000+</option>
        <option value="10000">$10,000+</option>
      </select>
      <select name="contact" defaultValue={f.contact} className={sel} aria-label="Contact verification">
        <option value="">Any contact status</option>
        <option value="verified">Has verified contact</option>
        <option value="none">No verified contact</option>
      </select>
      <select name="stage" defaultValue={f.stage} className={sel} aria-label="Sales status">
        <option value="">Any sales status</option>
        {PIPELINE_STAGES.map((s) => <option key={s} value={s}>{STAGE_LABEL[s]}</option>)}
      </select>
      <select name="sort" defaultValue={f.sort} className={sel} aria-label="Sort">
        <option value="score">Sort: score</option>
        <option value="value">Sort: est. value</option>
        <option value="newest">Sort: newest</option>
        <option value="name">Sort: name</option>
      </select>
      <div className="col-span-2 flex gap-2 sm:col-span-1">
        <button className="flex-1 rounded-lg bg-slate-900 px-3 py-1.5 text-[13px] font-medium text-white">Apply</button>
        <Link href={action} className="rounded-lg border border-line px-3 py-1.5 text-[13px]">Reset</Link>
      </div>
    </form>
  );
}

export function LeadTable({ rows, limit = 200 }: { rows: LeadRow[]; limit?: number }) {
  if (!rows.length) return <div className="p-4"><Empty>No companies match these filters.</Empty></div>;
  return (
    <>
      {/* phone: cards */}
      <ul className="divide-y divide-line md:hidden">
        {rows.slice(0, limit).map((c) => (
          <li key={c.id}>
            <Link href={`/companies/${c.id}`} className="block px-4 py-3 active:bg-slate-50">
              <div className="flex items-start justify-between gap-2">
                <span className="font-medium">{c.name} <DemoTag demo={c.demo} /></span>
                <ScoreBadge score={c.score} tier={c.tier} />
              </div>
              <div className="mt-0.5 text-[12px] text-muted">{c.industry} · {[c.city, c.state, c.country].filter(Boolean).join(", ") || "Location unknown"}</div>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                <StageBadge stage={c.stage} />
                {c.signals.confirmed > 0 && <Badge tone="green">Confirmed intent</Badge>}
                {c.fundingRaisedUsd ? <Badge tone="blue">Raised {usd(c.fundingRaisedUsd)}</Badge> : null}
                {c.verifiedContacts > 0 && <Badge tone="violet">{c.verifiedContacts} contact{c.verifiedContacts > 1 ? "s" : ""}</Badge>}
              </div>
            </Link>
          </li>
        ))}
      </ul>
      {/* desktop: table */}
      <Table className="hidden md:block" head={["Company", "Industry", "Location", "Score", "Est. value", "Funding", "Intent", "Contacts", "Status"]}>
        {rows.slice(0, limit).map((c) => (
          <tr key={c.id} className="hover:bg-slate-50">
            <td className={td}>
              <Link href={`/companies/${c.id}`} className="font-medium hover:text-blue-700">{c.name}</Link> <DemoTag demo={c.demo} />
              <div className="text-[11.5px] text-muted">{c.domain}</div>
            </td>
            <td className={td}>{c.industry}</td>
            <td className={td}>{[c.city, c.state, c.country].filter(Boolean).join(", ") || <span className="text-muted">Unknown</span>}</td>
            <td className={td}><ScoreBadge score={c.score} tier={c.tier} /></td>
            <td className={`${td} num`}>{c.estimatedValueUsd ? <span title="Estimate">{usd(c.estimatedValueUsd)}*</span> : "—"}</td>
            <td className={td}>{c.fundingRaisedUsd ? usd(c.fundingRaisedUsd) : c.hasOfferingTarget ? <span className="text-[12px] text-muted" title="An offering target is not money raised">Offering target only</span> : "—"}</td>
            <td className={td}>{c.signals.confirmed ? <Badge tone="green">{c.signals.confirmed} confirmed</Badge> : c.signals.speculative ? <Badge tone="orange">{c.signals.speculative} speculative</Badge> : "—"}</td>
            <td className={`${td} num`}>{c.verifiedContacts || "—"}</td>
            <td className={td}><StageBadge stage={c.stage} /></td>
          </tr>
        ))}
      </Table>
      {rows.length > limit && <p className="px-4 py-2 text-[12px] text-muted">Showing {limit} of {rows.length}. Narrow the filters or export from the Database Explorer.</p>}
      <p className="px-4 pb-3 text-[11.5px] text-muted">* Estimated contract values are estimates, not quotes.</p>
    </>
  );
}
