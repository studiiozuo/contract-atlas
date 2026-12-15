// Bid instructions for one solicitation, read from its own attachments.
// Deterministic: every item is a sentence found in the documents, with the document and page it came from.
// Nothing is inferred beyond what the text says; what isn't found is listed as "not found" so the reader
// knows to look for it by eye. Pure functions (no I/O) so they can be tested.

export interface GuideDoc {
  name: string;
  url: string;
  kind: "pdf" | "docx" | "other";
  pages: string[];
  scanned?: boolean;
  error?: string;
}

export interface Cite {
  doc: string;
  /** 1-based page; omitted for Word documents, which have no fixed pages. */
  page?: number;
  quote: string;
}

export interface GuideItem {
  text: string;
  cite?: Cite;
  tone?: "warn" | "info";
}

export interface GuideStep {
  id: string;
  title: string;
  items: GuideItem[];
  /** Things this step normally covers that were not found in the attachments. */
  notFound: string[];
}

export interface NoticeFacts {
  title: string;
  solNumber?: string;
  setAside?: string | null;
  deadline?: string | null;
  contacts?: { name?: string; email?: string; phone?: string }[];
  url: string;
}

export interface SolicitationGuide {
  form?: { name: string; blocks?: string; cite?: Cite };
  steps: GuideStep[];
  emails: { email: string; cite: Cite }[];
  readable: number;
  unreadable: { name: string; why: string }[];
}

const ws = (s: string) => s.replace(/\s+/g, " ").trim();

interface Hit { doc: string; page?: number; sentence: string; index: number }

/** Split a page into sentence-like pieces (forms break text across lines without periods). */
function sentences(text: string): { s: string; i: number }[] {
  const t = ws(text);
  const out: { s: string; i: number }[] = [];
  // A period ends a sentence only before whitespace, so "52.212-1" and "name@agency.gov" stay whole.
  const re = /(?:[^.!?•]|[.!?](?!\s|$))+(?:[.!?](?=\s|$)|•|$)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(t))) {
    const s = m[0].trim();
    if (s.length > 12) out.push({ s: s.replace(/\.{4,}/g, " … ").replace(/\s+/g, " "), i: m.index });
  }
  return out;
}

function corpus(docs: GuideDoc[]) {
  const out: { doc: string; page?: number; text: string }[] = [];
  for (const d of docs) d.pages.forEach((p, i) => out.push({ doc: d.name, page: d.kind === "pdf" ? i + 1 : undefined, text: p }));
  return out;
}

function find(docs: GuideDoc[], test: (s: string) => boolean, limit = 3): Hit[] {
  const hits: Hit[] = [];
  const seen = new Set<string>();
  for (const p of corpus(docs)) {
    for (const { s, i } of sentences(p.text)) {
      if (!test(s)) continue;
      const key = s.toLowerCase().slice(0, 120);
      if (seen.has(key)) continue;
      seen.add(key);
      hits.push({ doc: p.doc, page: p.page, sentence: s, index: i });
      if (hits.length >= limit) return hits;
    }
  }
  return hits;
}

/** The cited words: the whole sentence, or about 240 characters around `focus` when the sentence is long (clause lists). */
function cite(h: Hit, focus?: RegExp): Cite {
  let quote = h.sentence;
  const m = focus ? new RegExp(focus.source, focus.flags.replace("g", "")).exec(quote) : null;
  if (m && quote.length > 240) {
    let a = Math.max(0, m.index - 60);
    let b = Math.min(quote.length, m.index + m[0].length + 180);
    if (a > 0) a = quote.indexOf(" ", a) + 1 || a;
    if (b < quote.length) b = quote.lastIndexOf(" ", b) > m.index ? quote.lastIndexOf(" ", b) : b;
    quote = `${a > 0 ? "…" : ""}${quote.slice(a, b).trim()}${b < quote.length ? "…" : ""}`;
  } else if (quote.length > 360) {
    quote = quote.slice(0, quote.lastIndexOf(" ", 357) > 200 ? quote.lastIndexOf(" ", 357) : 357) + "…";
  }
  return { doc: h.doc, page: h.page, quote };
}

/** A clause shown with an empty checkbox (☐) in a clause list is not selected for this purchase. */
function unchecked(s: string, re: RegExp): boolean {
  const m = new RegExp(re.source, re.flags.replace("g", "")).exec(s);
  if (!m) return false;
  const before = s.slice(Math.max(0, m.index - 30), m.index);
  const last = Math.max(before.lastIndexOf("☐"), before.lastIndexOf("☒"), before.lastIndexOf("☑"));
  return last >= 0 && before[last] === "☐";
}

/** Standard FAR text that appears in almost every solicitation and says nothing specific to this one. */
const BOILERPLATE = /debrief|source[- ]selection|paragraph identifier|full text of th(ose|ese) provisions|representations? and certifications?.{0,40}(paragraph|provision)|52\.212-5|incorporated by reference|clauses? (are|is) incorporated|office specified in this solicitation|notice of award|binding contract|\bmeans\b/i;

const CLAUSES: { re: RegExp; label: string; step: string; text: string; tone?: "warn" }[] = [
  { re: /52\.219-6\b/, label: "52.219-6", step: "eligibility", text: "Mentions 52.219-6 (Total Small Business Set-Aside). If it applies, only small businesses may quote.", tone: "warn" },
  { re: /52\.219-7\b/, label: "52.219-7", step: "eligibility", text: "Mentions 52.219-7 (Partial Small Business Set-Aside)." },
  { re: /52\.219-33\b/, label: "52.219-33", step: "eligibility", text: "Mentions 52.219-33 (Nonmanufacturer Rule). A small-business reseller must supply products made by a small U.S. manufacturer.", tone: "warn" },
  { re: /52\.219-14\b/, label: "52.219-14", step: "eligibility", text: "Mentions 52.219-14 (Limitations on Subcontracting): limits how much of the work you can pass to others." },
  { re: /52\.219-3\b|52\.219-4\b/, label: "HUBZone", step: "eligibility", text: "Mentions HUBZone clauses (52.219-3/-4)." },
  { re: /52\.219-27\b/, label: "52.219-27", step: "eligibility", text: "Mentions 52.219-27 (Service-Disabled Veteran-Owned set-aside).", tone: "warn" },
  { re: /52\.219-30\b/, label: "52.219-30", step: "eligibility", text: "Mentions 52.219-30 (Women-Owned Small Business set-aside).", tone: "warn" },
  { re: /52\.219-18\b/, label: "52.219-18", step: "eligibility", text: "Mentions 52.219-18 (8(a) program).", tone: "warn" },
  { re: /252\.204-7012\b|252\.204-7021\b|NIST SP 800-171|CMMC/i, label: "cyber", step: "eligibility", text: "Mentions DoD cybersecurity rules (DFARS 252.204-7012/-7021, NIST 800-171 or CMMC). Check whether they apply to this purchase before quoting.", tone: "warn" },
  { re: /52\.204-7\b/, label: "SAM", step: "eligibility", text: "Requires an active SAM.gov registration (52.204-7)." },
  { re: /52\.225-1\b|52\.225-2\b|252\.225-7001\b|Buy American/i, label: "Buy American", step: "price", text: "Buy American rules apply: say where the product is made, and expect domestic products to be preferred." },
  { re: /52\.211-6\b|brand name or equal/i, label: "brand", step: "price", text: "Brand name or equal: if you offer an equal product, show how it matches the listed brand's features." },
  { re: /52\.247-34\b|F\.?O\.?B\.? destination/i, label: "FOB", step: "price", text: "FOB destination: your price must include delivery to the buyer's address." },
  { re: /252\.211-7003\b|Item Unique Identification|\bIUID\b/i, label: "IUID", step: "price", text: "Item Unique Identification (IUID) marking may be required on delivered items." },
  { re: /52\.212-3\b/, label: "52.212-3", step: "form", text: "Offeror representations and certifications (52.212-3): complete them in your SAM.gov registration, or fill in the paragraphs the solicitation asks for." },
  { re: /52\.204-24\b|52\.204-26\b/, label: "telecom", step: "form", text: "Covered telecommunications representations (52.204-24/-26): answer whether you provide Huawei/ZTE-type equipment or services." },
  { re: /252\.232-7006\b|Wide Area Work ?Flow|\bWAWF\b|\bPIEE\b/i, label: "WAWF", step: "after", text: "Invoices go through PIEE (Wide Area WorkFlow). Register in PIEE before you deliver." },
  { re: /Invoice Processing Platform|\bIPP\b/, label: "IPP", step: "after", text: "Invoices go through the Invoice Processing Platform (IPP)." },
  { re: /52\.232-33\b|Electronic Funds Transfer/i, label: "EFT", step: "after", text: "Payment by electronic funds transfer (52.232-33): your bank details come from SAM.gov." },
];

const PORTALS: [RegExp, string][] = [
  [/\bPIEE\b.{0,60}solicitation|solicitation module/i, "PIEE Solicitation Module"],
  [/\bUnison\b/i, "Unison Marketplace"],
  [/\bDIBBS\b/i, "DLA DIBBS"],
  [/\beBuy\b/, "GSA eBuy"],
  [/\bFedConnect\b/i, "FedConnect"],
  [/\bOMS\b.{0,40}portal|Order Management Services/i, "GSA Order Management Services portal"],
];

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.(?:gov|mil|com|org|net|us)\b/g;
const DATE = /\b(\d{1,2}\/\d{1,2}\/\d{2,4}|\d{1,2} (?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]* \d{4}|(?:January|February|March|April|May|June|July|August|September|October|November|December) \d{1,2}(?:st|nd|rd|th)?,? \d{4})\b/i;

/** "2026-12-15T10:00:00-06:00" → "Dec 15, 2026, 10:00 AM (UTC-06:00)", keeping the buyer's own local time. */
export function localDeadline(iso: string): string {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?(?::\d{2}(?:\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?/);
  if (!m) return iso;
  const mon = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][Number(m[2]) - 1];
  let out = `${mon} ${Number(m[3])}, ${m[1]}`;
  if (m[4]) {
    const h = Number(m[4]);
    out += `, ${h % 12 || 12}:${m[5]} ${h < 12 ? "AM" : "PM"}`;
    if (m[6]) out += ` (UTC${m[6] === "Z" ? "" : m[6]})`;
  }
  return out;
}

export function buildGuide(docs: GuideDoc[], notice: NoticeFacts): SolicitationGuide {
  const readable = docs.filter((d) => !d.error && !d.scanned && d.pages.join("").trim().length > 0);
  const unreadable = docs
    .filter((d) => !readable.includes(d))
    .map((d) => ({ name: d.name, why: d.error ?? (d.scanned ? "Scanned image with no text: read it on SAM.gov" : "No text found") }));

  // ---- form and blocks
  let form: SolicitationGuide["form"];
  for (const p of corpus(readable)) {
    if (p.page && p.page > 3) continue;
    const t = ws(p.text);
    const f = t.match(/STANDARD FORM (1449|18|33|1442|30)\b|\bSF ?(1449|18|33|1442)\b/i);
    if (f && !form) {
      const num = f[1] ?? f[2];
      const bm = t.match(/(?:offeror|contractor) (?:to|shall|must) complete (?:blocks?|items?) ((?:\d+[a-z]?(?:\s*(?:,|and|&)\s*)*)+)/i);
      const blocks = bm?.[1]?.split(/\s*(?:,|and|&)\s*/i).filter(Boolean).join(", ");
      form = { name: `SF ${num}`, blocks, cite: { doc: p.doc, page: p.page, quote: bm ? bm[0].trim() : f[0] } };
    }
  }

  // ---- emails (with where they appear)
  const emails: SolicitationGuide["emails"] = [];
  for (const p of corpus(readable)) {
    for (const m of ws(p.text).matchAll(EMAIL)) {
      const e = m[0].replace(/\.$/, "");
      if (emails.some((x) => x.email.toLowerCase() === e.toLowerCase())) continue;
      emails.push({ email: e, cite: { doc: p.doc, page: p.page, quote: e } });
    }
  }

  const steps: GuideStep[] = [];
  const clauseItems = (step: string): GuideItem[] => {
    const items: GuideItem[] = [];
    for (const c of CLAUSES.filter((c) => c.step === step)) {
      const h = find(readable, (s) => c.re.test(s) && !unchecked(s, c.re), 1)[0];
      if (h) items.push({ text: c.text, cite: cite(h, c.re), tone: c.tone });
    }
    return items;
  };

  // 1. Eligibility
  {
    const items: GuideItem[] = [];
    const sa = notice.setAside && !/no set ?aside/i.test(notice.setAside) ? notice.setAside : null;
    items.push({ text: sa ? `SAM.gov listing: ${sa}.` : "SAM.gov listing: no set-aside (open to any business size).", tone: "info" });
    const cl = clauseItems("eligibility");
    items.push(...cl);
    const saClause = cl.some((c) => /set-aside|8\(a\)|HUBZone/i.test(c.text) && c.tone === "warn");
    if (!sa && saClause) items.push({ text: "The listing says no set-aside but the document mentions set-aside clauses. Ask the contracting officer in writing which applies before you quote.", tone: "warn" });
    for (const h of find(readable, (s) => /(must|shall) be (actively )?registered|registered in (SAM|the System)/i.test(s) && !BOILERPLATE.test(s), 1)) items.push({ text: "Registration requirement stated in the document.", cite: cite(h) });
    steps.push({ id: "eligibility", title: "Check that you can bid", items, notFound: [] });
  }

  // 2. Documents
  {
    const items: GuideItem[] = docs.map((d) => ({
      text: d.error || d.scanned ? `${d.name}: ${d.error ?? "scanned image, read it on SAM.gov"}` : `${d.name}${d.kind === "pdf" ? ` (${d.pages.length} page${d.pages.length === 1 ? "" : "s"})` : " (Word)"}`,
      tone: d.error || d.scanned ? ("warn" as const) : undefined,
    }));
    const amend = /acknowledge?(ment)?.{0,40}amendment|amendments?.{0,60}acknowledg/i;
    for (const h of find(readable, (s) => amend.test(s) && !BOILERPLATE.test(s), 1)) items.push({ text: "Acknowledge every amendment with your quote.", cite: cite(h, amend) });
    steps.push({ id: "documents", title: "Read every attachment", items, notFound: [] });
  }

  // 3. Questions
  {
    const items: GuideItem[] = [];
    const q = find(readable, (s) => /\bquestions?\b|inquir/i.test(s) && /(no later than|NLT|due|in writing|e-?mail|submitted|directed|answered|telephone|by \d)/i.test(s) && !BOILERPLATE.test(s), 3);
    for (const h of q) items.push({ text: "Questions:", cite: cite(h) });
    const c = (notice.contacts ?? []).filter((x) => x.email);
    if (c.length) items.push({ text: `Contracting contacts on the notice: ${c.map((x) => `${x.name ?? ""} ${x.email}`.trim()).join("; ")}.`, tone: "info" });
    steps.push({ id: "questions", title: "Ask questions in writing", items, notFound: q.length ? [] : ["A deadline or method for questions"] });
  }

  // 4. Price
  {
    const items: GuideItem[] = [];
    const ev = find(readable, (s) => /lowest price technically acceptable|\bLPTA\b|best value|trade-?off|lowest (evaluated |total )?price/i.test(s) && !/debrief|unbalanced|\bmeans\b/i.test(s), 2);
    for (const h of ev) items.push({ text: "How the winner is chosen:", cite: cite(h, /lowest price technically acceptable|\bLPTA\b|best value|trade-?off|lowest (evaluated |total )?price/i) });
    items.push(...clauseItems("price"));
    for (const h of find(readable, (s) => /\bsamples?\b/i.test(s) && /(submit|provide|furnish|request)/i.test(s) && !BOILERPLATE.test(s), 1)) items.push({ text: "Samples:", cite: cite(h) });
    for (const h of find(readable, (s) => /\ball or none\b|partial (quotes?|offers?|awards?)|multiple awards?|single award/i.test(s) && !BOILERPLATE.test(s), 1)) items.push({ text: "Award split:", cite: cite(h) });
    for (const h of find(readable, (s) => /deliver(y|ed)?.{0,80}(within \d+|\d+ (calendar |business )?days|ARO|after receipt of order|weekly|no later than)/i.test(s) && !BOILERPLATE.test(s), 2)) items.push({ text: "Delivery:", cite: cite(h) });
    steps.push({ id: "price", title: "Get supplier prices and price each line", items, notFound: ev.length ? [] : ["How the winner is chosen (look for 52.212-2 or an evaluation section)"] });
  }

  // 5. Form
  {
    const items: GuideItem[] = [];
    if (form) items.push({ text: form.blocks ? `Fill in ${form.name}, blocks ${form.blocks}, and sign it.` : `The quote form is ${form.name}.`, cite: form.cite });
    for (const h of find(readable, (s) => /(quote|quotation|offer|proposal)s? (must|shall|should) (include|contain|state|list|show|provide)|quot(e|ation) requirements|(include|provide|state) (the following )?(on|in|with) (your|the) (quote|quotation|offer)/i.test(s) && !BOILERPLATE.test(s), 3)) items.push({ text: "What the quote must include:", cite: cite(h) });
    items.push(...clauseItems("form"));
    steps.push({ id: "form", title: "Fill in the quote", items, notFound: form ? [] : ["A standard form (SF 1449/18/33): the buyer may want its own format or a letter quote"] });
  }

  // 6. Submit
  {
    const items: GuideItem[] = [];
    if (notice.deadline) items.push({ text: `Due (SAM.gov listing): ${localDeadline(notice.deadline)}.`, tone: "info" });
    for (const h of find(readable, (s) => /(due|no later than|NLT|closing|receipt of (quotes|offers))/i.test(s) && DATE.test(s) && !/question|inquir/i.test(s) && !BOILERPLATE.test(s), 2)) items.push({ text: "Due date in the document:", cite: cite(h, /due|no later than|NLT|closing/i) });
    const how = find(readable, (s) => /(submit|send|e-?mail|deliver|upload|accept)/i.test(s) && /(quot|offer|proposal|response|bid)/i.test(s) && /(e-?mail|@|portal|fax|mail|hand|carrier|upload|PIEE|Unison|DIBBS|eBuy)/i.test(s) && !/shall (list|include)|\(\d+\)|question|inquir|prompt payment/i.test(s) && !BOILERPLATE.test(s), 4);
    for (const h of how) items.push({ text: "How to send it:", cite: cite(h) });
    for (const [re, name] of PORTALS) {
      const h = find(readable, (s) => re.test(s), 1)[0];
      if (h) items.push({ text: `Portal mentioned: ${name}.`, cite: cite(h, re) });
    }
    const fax = /fax(ed)?.{0,50}(not|will not|won't) be accepted|no fax/i;
    for (const h of find(readable, (s) => fax.test(s), 1)) items.push({ text: "Fax:", cite: cite(h, fax), tone: "warn" });
    steps.push({ id: "submit", title: "Send the quote before the deadline", items, notFound: how.length ? [] : ["A submission method or address (look in the instructions to offerors, 52.212-1 addendum)"] });
  }

  // 7. After award
  {
    const items = clauseItems("after");
    steps.push({ id: "after", title: "After award: deliver and get paid", items, notFound: items.length ? [] : ["How to invoice"] });
  }

  return { form, steps, emails, readable: readable.length, unreadable };
}
