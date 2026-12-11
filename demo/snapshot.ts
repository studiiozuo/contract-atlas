// Turns raw SAM.gov notices into Contract Atlas feed items using the app's own code,
// and adds typical-award benchmarks from USAspending (same method as src/lib/sources/benchmarks.ts).
import { readFileSync, statSync, writeFileSync } from "node:fs";
import { normalizeSamNotice, isDefense, type SamNotice } from "@/lib/sources/sam";
import { searchAwards } from "@/lib/sources/usaspending";
import { realSetAside, submitVia, whoCanBid } from "@/lib/bid-guide";
import { contactsOf, everydaySupply, groupOf, kindOf, prettyAgency, sectorOf, sizeOf, statedValueIn } from "@/lib/feed-view";

const [out, ...files] = process.argv.slice(2);
const notices: SamNotice[] = files.flatMap((f) => JSON.parse(readFileSync(f, "utf8")).opportunitiesData ?? []);
const seen = new Set<string>();
const money = (n: number) => (n >= 1e6 ? `$${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `$${Math.round(n / 1e3)}K` : `$${Math.round(n)}`);
const q = (s: number[], p: number) => {
  const i = (s.length - 1) * p, lo = Math.floor(i), hi = Math.ceil(i);
  return s[lo] + (s[hi] - s[lo]) * (i - lo);
};

type Value = { amount: number; low?: number; high?: number; basis: "stated" | "typical"; note: string };

const items = notices.flatMap((n) => {
  if (seen.has(n.noticeId)) return [];
  seen.add(n.noticeId);
  const o = normalizeSamNotice(n, "live-feed");
  if (o.status !== "open" || groupOf(n) !== "Solicitation") return [];
  if (!everydaySupply({ psc: n.classificationCode, title: n.title, restricted: Boolean(o.signals.restricted) })) return [];
  const path = (n.fullParentPathName ?? "").split(".").map((s) => s.trim()).filter(Boolean);
  const defense = isDefense(n.fullParentPathName ?? "");
  const size = sizeOf(n);
  const stated = Number(n.award?.amount);
  const inTitle = statedValueIn(n.title ?? "", true);
  const value: Value | undefined =
    stated > 0 ? { amount: stated, basis: "stated", note: "Amount stated on the SAM.gov notice" }
    : inTitle ? { amount: inTitle.amount, low: inTitle.low, high: inTitle.high, basis: "stated", note: `From the notice title: ${inTitle.quote}` }
    : undefined;
  return [{
    id: n.noticeId, oppId: o.id, title: n.title,
    agency: prettyAgency((defense && path[1] ? path[1] : path[0]) ?? "Unknown agency"),
    dept: path[0] ? prettyAgency(path[0]) : "Unknown agency",
    sub: path[1] && path[1] !== path[0] ? prettyAgency(path[1]) : undefined,
    office: path.length > 1 ? prettyAgency(path[path.length - 1]) : undefined,
    group: "Solicitation", setAside: realSetAside(n.typeOfSetAsideDescription ?? n.typeOfSetAside),
    naics: n.naicsCode, sector: sectorOf(n.naicsCode), psc: n.classificationCode, kind: kindOf(n.classificationCode),
    size: size.size, sizeWhy: size.why, source: defense ? "defense" : "federal",
    value,
    solNumber: n.solicitationNumber, posted: n.postedDate, deadline: o.deadline, open: true, defense,
    restricted: Boolean(o.signals.restricted),
    place: [n.placeOfPerformance?.city?.name, n.placeOfPerformance?.state?.code].filter(Boolean).join(", ") || undefined,
    url: `https://sam.gov/opp/${n.noticeId}/view`,
    contacts: contactsOf(n.pointOfContact),
    whoCanBid: whoCanBid(realSetAside(n.typeOfSetAsideDescription ?? n.typeOfSetAside)),
    submitVia: submitVia({ agency: (defense && path[1] ? path[1] : path[0]) ?? "", dept: path[0] }),
  }];
});

// One USAspending request per (NAICS, DoD-or-all) pair: last 12 months, awards over $2,500, at least 5 of them.
const pairs = [...new Set(items.filter((i) => !i.value && /^\d{6}$/.test(i.naics ?? "")).map((i) => `${i.naics}|${i.defense ? "dod" : "all"}`))];
const bench: Record<string, { median: number; p25: number; p75: number; n: number } | null> = {};
const end = new Date();
const start = new Date(Date.now() - 365 * 86_400_000);
let k = 0;
let errs = 0;
await Promise.all(Array.from({ length: 6 }, async () => {
  while (k < pairs.length) {
    const key = pairs[k++];
    const [code, scope] = key.split("|");
    try {
      const rows = await searchAwards({ naics: [code], agencyName: scope === "dod" ? "Department of Defense" : undefined, startDate: start.toISOString().slice(0, 10), endDate: end.toISOString().slice(0, 10) }, 100, "Start Date");
      const a = rows.map((r) => r.amount).filter((x) => x >= 2500).sort((x, y) => x - y);
      bench[key] = a.length >= 5 ? { median: Math.round(q(a, 0.5)), p25: Math.round(q(a, 0.25)), p75: Math.round(q(a, 0.75)), n: a.length } : null;
    } catch (e) {
      bench[key] = null;
      if (errs++ < 3) console.error(code, String(e).slice(0, 300));
    }
  }
}));
for (const i of items) {
  if (i.value) continue;
  const b = bench[`${i.naics}|${i.defense ? "dod" : "all"}`];
  if (b) i.value = { amount: b.median, low: b.p25, high: b.p75, basis: "typical", note: `Typical ${i.defense ? "Department of Defense" : "federal"} award in NAICS ${i.naics}: median of ${b.n} ${i.defense ? "DoD" : "federal"} awards in the last 12 months (USAspending), middle half ${money(b.p25)}–${money(b.p75)}. Not the value of this notice.` };
}
const total = JSON.parse(readFileSync(files[0], "utf8")).totalRecords;
// "Pulled" time = when the SAM.gov pages were downloaded, not when this script ran.
writeFileSync(out, JSON.stringify({ fetchedAt: statSync(files[0]).mtime.toISOString(), totalOnSam: total, pulled: notices.length, items }));
console.log({ notices: notices.length, items: items.length, pairs: pairs.length, benchOk: Object.values(bench).filter(Boolean).length, withValue: items.filter((i) => i.value).length });
