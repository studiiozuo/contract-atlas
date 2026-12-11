// Turning stored SAM.gov notices into Live Feed rows, and filtering them by the URL's search parameters.
// Pure functions: used by the feed page on the server, so only one page of rows reaches the browser.
import type { SamNotice } from "./sources/sam";

export interface FeedItem {
  id: string;
  oppId: string;
  title: string;
  agency: string;
  /** Cabinet department or independent agency, e.g. "Department of Defense". */
  dept: string;
  /** Component under it, e.g. "Department of the Army". */
  sub?: string;
  office?: string;
  group: string;
  setAside?: string;
  naics?: string;
  sector?: string;
  kind?: "product" | "service";
  psc?: string;
  size: SizeHint;
  sizeWhy?: string;
  source: Source;
  /** "stated" = the notice or source gives a value; "typical" = median of past awards in this NAICS. */
  value?: { amount: number; low?: number; high?: number; basis: "stated" | "typical"; note: string };
  /** Contacts from the notice, primary first (SAM.gov pointOfContact). */
  contacts?: Contact[];
  /** SAM.gov URL of the notice text, used to look for a stated value on request. */
  descUrl?: string;
  /** The notice text has already been checked for a stated value. */
  valueChecked?: boolean;
  /** Leads from web research are unverified until checked on the buyer's site. */
  lead?: "lead" | "supplier_program";
  solNumber?: string;
  posted?: string;
  deadline?: string;
  open: boolean;
  defense: boolean;
  restricted: boolean;
  place?: string;
  url: string;
  match: string[];
  tracked: boolean;
}

export type SizeHint = "small" | "large" | "unknown";

export const GROUPS = ["Solicitation", "Pre-solicitation", "Sources sought", "Special notice"] as const;
const GROUP_RE: [RegExp, string][] = [
  [/combined|^solicitation/i, "Solicitation"],
  [/presol/i, "Pre-solicitation"],
  [/sources sought|rfi/i, "Sources sought"],
  [/special/i, "Special notice"],
];
export const groupOf = (n: Pick<SamNotice, "type" | "baseType">) => GROUP_RE.find(([re]) => re.test(n.type ?? n.baseType ?? ""))?.[1] ?? n.type ?? "Notice";

/** NAICS sectors (first two digits), in plain words. */
export const SECTORS: Record<string, string> = {
  "11": "Agriculture & forestry",
  "21": "Mining & oil/gas",
  "22": "Utilities",
  "23": "Construction",
  "31": "Manufacturing",
  "42": "Wholesale & supplies",
  "44": "Retail",
  "48": "Transportation & warehousing",
  "51": "Information & telecom",
  "52": "Finance & insurance",
  "53": "Real estate & equipment rental",
  "54": "Professional, scientific & technical",
  "55": "Management of companies",
  "56": "Admin, facilities & waste services",
  "61": "Education & training",
  "62": "Health care",
  "71": "Arts & recreation",
  "72": "Lodging & food service",
  "81": "Repair, maintenance & other services",
  "92": "Public administration",
};
export function sectorOf(naics?: string): string | undefined {
  const p = (naics ?? "").slice(0, 2);
  const k = ["31", "32", "33"].includes(p) ? "31" : p === "45" ? "44" : p === "49" ? "48" : p;
  return SECTORS[k] ? k : undefined;
}

/** Federal product/service codes start with a digit for goods and a letter for services. */
export function kindOf(psc?: string): "product" | "service" | undefined {
  const c = (psc ?? "").trim();
  if (!c) return undefined;
  return /^\d/.test(c) ? "product" : /^[A-Z]/i.test(c) ? "service" : undefined;
}

/**
 * A rough size hint. SAM.gov notices rarely state a dollar value, so this reads the procurement method:
 * a request for quotation (RFQ, or "Q" in a DoD-style solicitation number) usually means a simplified,
 * smaller purchase; an RFP, sealed bid (IFB) or IDIQ/multiple-award vehicle usually means a larger one.
 * It is a hint, not an estimate.
 */
export function sizeOf(n: Pick<SamNotice, "title" | "solicitationNumber">): { size: SizeHint; why?: string } {
  const t = ` ${(n.title ?? "").toLowerCase()} `;
  if (/\b(idiq|matoc|satoc|multiple[- ]award|indefinite[- ]delivery|ceiling)\b/.test(t)) return { size: "large", why: "IDIQ / multiple-award contract in the title" };
  const sol = (n.solicitationNumber ?? "").replace(/[^A-Za-z0-9]/g, "").toUpperCase();
  const dod = /^[A-Z0-9]{6}\d{2}([A-Z])/.exec(sol);
  if (dod?.[1] === "Q") return { size: "small", why: `Request for quotation (solicitation ${n.solicitationNumber})` };
  if (dod?.[1] === "R") return { size: "large", why: `Request for proposals (solicitation ${n.solicitationNumber})` };
  if (dod?.[1] === "B") return { size: "large", why: `Sealed bid / IFB (solicitation ${n.solicitationNumber})` };
  if (/\b(rfq|request for quot(e|ation)s?)\b/.test(t)) return { size: "small", why: "Request for quotation in the title" };
  if (/\b(rfp|request for proposals?|ifb|invitation for bids?)\b/.test(t)) return { size: "large", why: "RFP / IFB in the title" };
  return { size: "unknown" };
}

export const SIZE_LABEL: Record<SizeHint, string> = { small: "Quote request (RFQ)", large: "Proposal / bid (RFP, IFB, IDIQ)", unknown: "Method not stated" };

export type Source = "defense" | "federal";
export const SOURCES: [Source, string][] = [
  ["defense", "Department of Defense"],
  ["federal", "Civilian federal agencies"],
];

export type ValueBand = "u250" | "u1m" | "u10m" | "o10m" | "none";
export const VALUE_BANDS: [ValueBand, string][] = [
  ["u250", "Under $250K"],
  ["u1m", "$250K–$1M"],
  ["u10m", "$1M–$10M"],
  ["o10m", "$10M+"],
  ["none", "No value data"],
];
export function bandOf(amount?: number): ValueBand {
  if (amount === undefined) return "none";
  return amount < 250_000 ? "u250" : amount < 1_000_000 ? "u1m" : amount < 10_000_000 ? "u10m" : "o10m";
}

export interface FeedQuery {
  q: string;
  posted?: number;
  due?: string;
  open: boolean;
  types: string[];
  cat?: string;
  kind?: "product" | "service";
  value?: ValueBand;
  src: Source[];
  setaside: boolean;
  level?: "civil" | "defense";
  agency?: string;
  dept?: string;
  sub?: string;
  mine: boolean;
  sort: "posted" | "due" | "value";
  page: number;
  per: number;
}

type Params = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export function parseQuery(sp: Params): FeedQuery {
  const posted = Number(one(sp.posted));
  const kind = one(sp.kind);
  const value = one(sp.value);
  const level = one(sp.level);
  return {
    q: one(sp.q).slice(0, 200),
    posted: [1, 2, 3, 7].includes(posted) ? posted : undefined,
    due: ["7", "14", "30", "60", "none"].includes(one(sp.due)) ? one(sp.due) : undefined,
    open: one(sp.open) === "1",
    types: one(sp.type).split(",").filter((t) => (GROUPS as readonly string[]).includes(t)),
    cat: SECTORS[one(sp.cat)] ? one(sp.cat) : undefined,
    kind: kind === "product" || kind === "service" ? kind : undefined,
    value: VALUE_BANDS.some(([k]) => k === value) ? (value as ValueBand) : undefined,
    // Empty = all federal agencies (Department of Defense and civilian).
    src: one(sp.src).split(",").filter((x): x is Source => SOURCES.some(([k]) => k === x)),
    setaside: one(sp.setaside) === "1",
    level: level === "civil" || level === "defense" ? level : undefined,
    agency: one(sp.agency) || undefined,
    dept: one(sp.dept) || undefined,
    sub: one(sp.sub) || undefined,
    mine: one(sp.mine) === "1",
    sort: one(sp.sort) === "due" ? "due" : one(sp.sort) === "value" ? "value" : "posted",
    page: Math.max(1, Math.floor(Number(one(sp.page)) || 1)),
    per: [25, 50, 100].includes(Number(one(sp.per))) ? Number(one(sp.per)) : 50,
  };
}

type Facet = "type" | "cat" | "kind" | "value" | "agency" | "src" | "dept";

/** Does the row pass every filter (except the facet being counted, if given)? */
export function passes(i: FeedItem, f: FeedQuery, now: number, except?: Facet): boolean {
  if (f.mine && !i.match.length) return false;
  if (f.open && !i.open) return false;
  if (f.setaside && !i.setAside) return false;
  if (f.level && (f.level === "defense") !== i.defense) return false;
  if (except !== "src" && f.src.length && !f.src.includes(i.source)) return false;
  if (f.posted) {
    const cutoff = new Date(now - (f.posted - 1) * 86_400_000).toISOString().slice(0, 10);
    if (!i.posted || i.posted.slice(0, 10) < cutoff) return false;
  }
  if (f.due) {
    if (f.due === "none") {
      if (i.deadline) return false;
    } else {
      const t = i.deadline ? new Date(i.deadline).getTime() : NaN;
      if (!(t >= now && t <= now + Number(f.due) * 86_400_000)) return false;
    }
  }
  if (except !== "type" && f.types.length && !f.types.includes(i.group)) return false;
  if (except !== "cat" && f.cat && i.sector !== f.cat) return false;
  if (except !== "kind" && f.kind && i.kind !== f.kind) return false;
  if (except !== "value" && f.value && bandOf(i.value?.amount) !== f.value) return false;
  if (except !== "agency" && f.agency && i.agency !== f.agency) return false;
  if (except !== "dept" && f.dept && i.dept !== f.dept) return false;
  if (except !== "dept" && f.sub && i.sub !== f.sub) return false;
  if (f.q) {
    const hay = `${i.title} ${i.agency} ${i.office ?? ""} ${i.naics ?? ""} ${i.psc ?? ""} ${i.place ?? ""} ${i.solNumber ?? ""}`.toLowerCase();
    const words = f.q.toLowerCase().split(/[,\s]+/).filter((w) => w.length >= 2);
    if (!words.every((w) => hay.includes(w))) return false;
  }
  return true;
}

export interface Facets {
  type: Record<string, number>;
  cat: Record<string, number>;
  kind: Record<string, number>;
  value: Record<string, number>;
  src: Record<string, number>;
  agency: [string, number][];
  /** Departments with counts, largest first, each with its components. */
  dept: { name: string; count: number; subs: [string, number][] }[];
}

export function facetCounts(items: FeedItem[], f: FeedQuery, now: number): Facets {
  const count = (facet: Facet, key: (i: FeedItem) => string | undefined) => {
    const out: Record<string, number> = {};
    for (const i of items) {
      if (!passes(i, f, now, facet)) continue;
      const k = key(i);
      if (k) out[k] = (out[k] ?? 0) + 1;
    }
    return out;
  };
  const agency = Object.entries(count("agency", (i) => i.agency)).sort((a, b) => b[1] - a[1]);
  return {
    type: count("type", (i) => i.group),
    cat: count("cat", (i) => i.sector ?? "none"),
    kind: count("kind", (i) => i.kind ?? "none"),
    value: count("value", (i) => bandOf(i.value?.amount)),
    src: count("src", (i) => i.source),
    agency,
    dept: (() => {
      const m = new Map<string, { count: number; subs: Map<string, number> }>();
      for (const i of items) {
        if (!passes(i, f, now, "dept")) continue;
        const d = m.get(i.dept) ?? { count: 0, subs: new Map() };
        d.count++;
        if (i.sub) d.subs.set(i.sub, (d.subs.get(i.sub) ?? 0) + 1);
        m.set(i.dept, d);
      }
      return [...m.entries()].map(([name, d]) => ({ name, count: d.count, subs: [...d.subs.entries()].sort((a, b) => b[1] - a[1]) })).sort((a, b) => b.count - a.count);
    })(),
  };
}

export function sortItems(list: FeedItem[], sort: "posted" | "due" | "value") {
  if (sort === "value") return list.sort((a, b) => (b.value?.amount ?? -1) - (a.value?.amount ?? -1));
  if (sort === "due") return list.sort((a, b) => (a.deadline ? new Date(a.deadline).getTime() : Infinity) - (b.deadline ? new Date(b.deadline).getTime() : Infinity));
  return list.sort((a, b) => (b.posted ?? "").localeCompare(a.posted ?? ""));
}

const SMALL = new Set(["of", "the", "and", "for", "on", "in", "to", "at"]);
const ACRONYM = new Set(["US", "USA", "NASA", "DLA", "DISA", "GSA", "FAA", "NIH", "VA", "DHS", "DOD", "DOE", "EPA", "IRS", "FBI", "NOAA", "USDA", "SBA", "SSA", "HHS", "ICE", "CBP", "TSA", "FEMA", "NGA", "NSA", "USACE", "AFRL", "NAVSEA", "NAVSUP", "NAVAIR", "NAVFAC", "SPAWAR", "USSOCOM", "DARPA", "II", "III"]);
/** "VETERANS AFFAIRS, DEPARTMENT OF" → "Department of Veterans Affairs"; "DEPT OF THE ARMY" → "Department of the Army". */
export function prettyAgency(raw: string): string {
  let s = raw.trim().replace(/\s+/g, " ");
  const inv = /^(.*), (DEPARTMENT|DEPT) OF( THE)?$/i.exec(s);
  if (inv) s = `DEPARTMENT OF${inv[3] ?? ""} ${inv[1]}`;
  s = s.replace(/\bDEPT\b\.?/gi, "DEPARTMENT");
  return s
    .split(" ")
    .map((w, i) => {
      const u = w.toUpperCase();
      if (ACRONYM.has(u.replace(/[^A-Z]/g, ""))) return u;
      // Office codes such as "W6QK", "ACC-APG" or "N00104" stay as written.
      if (/\d/.test(w) || /^[A-Z]{2,5}(-[A-Z]{2,5})+$/.test(u)) return u;
      // A short acronym in brackets, such as "(DHA)" or "(NAVSUP)", stays upper case.
      if (/^\([A-Z]{2,7}\)[,.]?$/.test(u)) return u;
      const l = w.toLowerCase();
      if (i > 0 && SMALL.has(l)) return l;
      return l.replace(/(^|[-/(])([a-z])/g, (_, a, b) => a + b.toUpperCase());
    })
    .join(" ");
}

// ---------- Contacts ----------

export interface Contact { name?: string; title?: string; email?: string; phone?: string; note?: string; primary: boolean }
export interface SamPoc { type?: string; fullName?: string | null; title?: string | null; email?: string | null; phone?: string | null }

function formatPhone(raw?: string | null): string | undefined {
  if (!raw) return undefined;
  const d = raw.replace(/\D/g, "");
  const ten = d.length === 11 && d.startsWith("1") ? d.slice(1) : d;
  if (ten.length === 10) return `(${ten.slice(0, 3)}) ${ten.slice(3, 6)}-${ten.slice(6)}`;
  return raw.trim() || undefined;
}

/**
 * Clean SAM.gov points of contact. Agencies sometimes put instructions or a phone number in the
 * name field ("Telephone: 6146930591", "Questions regarding this solicitation…"); those become a
 * phone number or a short note instead of a name.
 */
export function contactsOf(pocs?: SamPoc[] | null): Contact[] {
  const out: Contact[] = [];
  for (const p of [...(pocs ?? [])].sort((a, b) => (a.type === "primary" ? -1 : 0) - (b.type === "primary" ? -1 : 0))) {
    let name = (p.fullName ?? "").replace(/\s+/g, " ").trim();
    let phone = formatPhone(p.phone);
    let note: string | undefined;
    const tel = /^(telephone|phone|tel)\b[:.\s]*([\d().\s-]{7,})$/i.exec(name);
    if (tel) {
      phone = phone ?? formatPhone(tel[2]);
      name = "";
    } else if (name.length > 60 || /https?:|questions|please|see |refer /i.test(name)) {
      note = name.length > 160 ? name.slice(0, 157).trimEnd() + "…" : name;
      name = "";
    }
    const email = p.email?.trim() || undefined;
    if (!name && !email && !phone && !note) continue;
    out.push({ name: name || undefined, title: p.title?.trim() || undefined, email: email?.toLowerCase(), phone, note, primary: p.type === "primary" });
  }
  return out;
}

// ---------- Stated values in notice text ----------

export interface StatedValue { amount: number; low?: number; high?: number; quote: string }

const MONEY = /\$\s?(\d[\d,]*(?:\.\d+)?)\s*(billion|million|thousand|bn|mm|[bmk])?\b/gi;
const VALUE_WORDS = /estimat|value|magnitude|ceiling|not[- ]to[- ]exceed|\bNTE\b|budget|maximum|minimum|range|between|anticipat|approximat|funding|total|price/i;

function toNumber(n: string, unit?: string) {
  const v = Number(n.replace(/,/g, ""));
  const u = (unit ?? "").toLowerCase();
  return v * (u.startsWith("b") ? 1e9 : u === "m" || u === "mm" || u === "million" ? 1e6 : u === "k" || u === "thousand" ? 1e3 : 1);
}

/**
 * Find a dollar value the notice itself states (for example "estimated magnitude between $1M and $5M").
 * Only amounts of $1,000 or more next to value words count, except in a title, where any amount counts.
 * Returns the quote it came from so people can check it. Never estimates.
 */
export function statedValueIn(text: string, inTitle = false): StatedValue | undefined {
  const t = text.replace(/\s+/g, " ");
  const hits = [...t.matchAll(MONEY)].map((m) => ({ amount: toNumber(m[1], m[2]), at: m.index ?? 0, end: (m.index ?? 0) + m[0].length }));
  for (let k = 0; k < hits.length; k++) {
    const h = hits[k];
    if (h.amount < 1000) continue;
    const before = t.slice(Math.max(0, h.at - 120), h.at);
    if (!inTitle && !VALUE_WORDS.test(before)) continue;
    const next = hits[k + 1];
    const range = next && next.at - h.end < 12 && /^\s*(-|–|to|and)\s*$/i.test(t.slice(h.end, next.at)) && next.amount > h.amount ? next : undefined;
    const from = Math.max(0, h.at - 90);
    const to = Math.min(t.length, (range ?? h).end + 60);
    const quote = (from > 0 ? "…" : "") + t.slice(from, to).trim() + (to < t.length ? "…" : "");
    return range ? { amount: range.amount, low: h.amount, high: range.amount, quote } : { amount: h.amount, quote };
  }
  return undefined;
}

// ---------- Everyday supplies only ----------
//
// The feed is limited to purchases of ordinary goods (toilet paper, cups, cleaning and office supplies,
// packaging, furniture, clothing, food, fuel…) and screens out anything that looks sensitive. SAM.gov's
// listing data does not say whether a security clearance is needed (that is in the solicitation
// documents), so this is a screen on the product category code (PSC) and the title, not a guarantee.

/** PSC groups (first two digits) for everyday goods. */
export const SUPPLY_GROUPS: Record<string, string> = {
  "39": "Materials handling (forklifts, pallet jacks)",
  "40": "Rope, cable, chain",
  "41": "Refrigeration, air conditioning, fans",
  "45": "Plumbing, heating, sanitation",
  "51": "Hand tools",
  "52": "Measuring tools",
  "55": "Lumber and wood products",
  "56": "Construction materials",
  "62": "Lights and lamps",
  "65": "Medical and dental supplies",
  "67": "Photographic supplies",
  "71": "Furniture",
  "72": "Household and commercial furnishings",
  "73": "Food preparation and serving (cups, plates, kitchen)",
  "74": "Office machines",
  "75": "Office supplies",
  "76": "Books, maps, subscriptions",
  "77": "Musical instruments",
  "78": "Recreational and athletic equipment",
  "79": "Cleaning equipment and supplies",
  "80": "Brushes, paints, sealers, adhesives",
  "81": "Containers, packaging, packing supplies",
  "83": "Textiles, tents, flags",
  "84": "Clothing and individual equipment",
  "85": "Toiletries (toilet paper, soap, paper towels)",
  "87": "Agricultural supplies",
  "89": "Food (subsistence)",
  "91": "Fuels, lubricants, oils",
  "93": "Plastic and non-metal materials (bags, sheeting)",
  "94": "Non-metal crude materials",
};

/** Codes inside those groups that are not everyday goods. */
const EXCLUDED_PSC = new Set(["8470", "8475", "6505", "6508"]); // body armor, specialized flight clothing, drugs and biologicals

/** Title words that point to sensitive or controlled work. */
const SENSITIVE = /classif|top secret|\bsecret\b|clearance|\bitar\b|export[- ]control|\bcui\b|controlled unclass|noforn|\bjcp\b|joint certification|weapon|ammunition|\bammo\b|munition|explosive|missile|ordnance|\barmor|armour|crypt|tactical|lethal|firearm|rifle|pistol|warhead|nuclear|radioactive|biolog|pathogen|surveillance|intelligence|battle|combat/i;

export function everydaySupply(i: { psc?: string; title: string; restricted?: boolean }): boolean {
  const psc = (i.psc ?? "").toUpperCase();
  if (!SUPPLY_GROUPS[psc.slice(0, 2)] || EXCLUDED_PSC.has(psc.slice(0, 4))) return false;
  if (i.restricted || SENSITIVE.test(i.title)) return false;
  return true;
}
