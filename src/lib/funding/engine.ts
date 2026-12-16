// Deterministic funding logic: qualification scoring, priority rules, dedupe keys, compliance checks
// and the Christmas sprint calendar. No I/O and no AI, so it is fully unit-testable.
// Scores are a ranking heuristic built from researched signals. They are NOT statistically validated
// probabilities of funding and must never be presented as such.
import type {
  CommanderBrief,
  ContactChannel,
  ExemptionChoice,
  FundingLead,
  FundingType,
  InvestorContact,
  LeadCategory,
  PriorityTier,
  Qualification,
  QualificationComponent,
  ResponseClass,
} from "./types";
import { isSecurities } from "./types";

export const DEFAULT_DEADLINE = "2026-12-24T23:59:00-08:00";
export const DEFAULT_TARGET = 500_000;

// ------------------------------------------------------------------ dedupe keys
export function normalizeDomain(url?: string): string | null {
  if (!url) return null;
  try {
    const u = new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`);
    const host = u.hostname.toLowerCase().replace(/^www\./, "");
    // directory / social hosts identify a person or company only together with the path
    const shared = ["linkedin.com", "crunchbase.com", "angel.co", "wellfound.com", "twitter.com", "x.com", "medium.com", "substack.com", "github.com", "youtube.com"];
    if (shared.some((s) => host === s || host.endsWith(`.${s}`))) return `${host}${u.pathname.replace(/\/+$/, "").toLowerCase()}`;
    return host;
  } catch {
    return null;
  }
}
export function slug(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/&/g, " and ")
    .replace(/\b(inc|llc|ltd|lp|llp|corp|corporation|co|the|fund|capital|ventures|partners)\b\.?/g, " ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}
export function leadDedupeKey(l: { name: string; website?: string }): string {
  const d = normalizeDomain(l.website);
  return d ? `d:${d}` : `n:${slug(l.name) || l.name.toLowerCase()}`;
}
export function contactDedupeKey(c: { leadId: string; name: string; channel: ContactChannel; value: string }): string {
  if (c.channel === "email") return `e:${c.value.trim().toLowerCase()}`;
  if (c.channel === "linkedin") return `l:${normalizeDomain(c.value) ?? c.value.toLowerCase()}`;
  return `c:${c.leadId}:${slug(c.name)}:${c.channel}`;
}
export function sourceDedupeKey(url: string, leadId?: string): string {
  let u = url.trim();
  try {
    const p = new URL(u);
    p.hash = "";
    for (const k of [...p.searchParams.keys()]) if (/^utm_|^ref$|^fbclid$|^gclid$/i.test(k)) p.searchParams.delete(k);
    u = p.toString().replace(/\/$/, "");
  } catch {
    /* keep raw */
  }
  return `${leadId ?? "-"}|${u.toLowerCase()}`;
}
export function taskDedupeKey(dealId: string, title: string) {
  return `${dealId}:${slug(title).slice(0, 80)}`;
}
export const EMAIL_RE = /^[^\s@<>()]+@[^\s@<>()]+\.[a-z]{2,}$/i;

// ------------------------------------------------------------------ priority rules
const PRIORITY_LABELS = [
  "",
  "Warm angel introduction",
  "Paid production contract with deposit",
  "Strategic entertainment investor",
  "Brand sponsorship advance",
  "Production financing / licensing partner",
  "Direct angel outreach",
  "Venture capital",
  "Accelerator / grant",
];
export function priorityRule(lead: Pick<FundingLead, "category" | "fundingType" | "warmIntro">): { rank: number; label: string } {
  const c: LeadCategory = lead.category;
  const t: FundingType = lead.fundingType;
  let rank: number;
  if ((c === "angel" || c === "family_office") && lead.warmIntro) rank = 1;
  else if (t === "production_contract" || c === "production_client") rank = 2;
  else if (c === "entertainment_investor" || c === "strategic_corporate" || c === "animation_executive") rank = 3;
  else if (t === "sponsorship" || c === "brand_sponsor") rank = 4;
  else if (c === "production_financier" || c === "licensing_partner" || t === "production_advance" || t === "licensing") rank = 5;
  else if (c === "angel" || c === "family_office") rank = 6;
  else if (c === "ai_vc" || c === "media_tech_investor") rank = 7;
  else rank = 8;
  return { rank, label: PRIORITY_LABELS[rank] };
}

// ------------------------------------------------------------------ contact accessibility
export function accessLevel(contacts: InvestorContact[], lead: Pick<FundingLead, "warmIntro">): { level: number; points: number; reason: string } {
  const live = contacts.filter((c) => !c.optedOut);
  const direct = (c: InvestorContact) => c.channel === "email" || c.channel === "phone";
  const dmVerified = live.find((c) => c.isDecisionMaker && direct(c) && c.verified);
  const dmSourced = live.find((c) => c.isDecisionMaker && direct(c) && c.sourceBacked);
  const anyDirect = live.find((c) => direct(c) && (c.sourceBacked || c.verified));
  const indirect = live.find((c) => !direct(c) && (c.sourceBacked || c.verified));
  if (dmVerified) return { level: 3, points: 15, reason: `Verified direct contact for decision-maker ${dmVerified.name}` };
  if (lead.warmIntro?.confirmedByFounder) return { level: 3, points: 14, reason: `Founder-confirmed warm introduction via ${lead.warmIntro.via}` };
  if (dmSourced) return { level: 2, points: 11, reason: `Decision-maker contact found on a cited source (not yet confirmed)` };
  if (lead.warmIntro) return { level: 2, points: 10, reason: `Possible warm introduction via ${lead.warmIntro.via} (not confirmed)` };
  if (anyDirect) return { level: 2, points: 8, reason: `Direct contact found, but not for the decision-maker` };
  if (indirect) return { level: 1, points: 5, reason: `Only an indirect channel (${indirect.channel.replace("_", " ")})` };
  return { level: 0, points: 0, reason: "No source-backed contact channel" };
}

// ------------------------------------------------------------------ qualification
const BASE_SPEED: Record<LeadCategory, number> = {
  angel: 20,
  production_client: 22,
  brand_sponsor: 16,
  family_office: 13,
  animation_executive: 14,
  entertainment_investor: 13,
  strategic_corporate: 11,
  production_financier: 12,
  licensing_partner: 10,
  media_tech_investor: 9,
  ai_vc: 8,
  accelerator: 6,
  grant: 4,
};

export function tierFor(total: number): PriorityTier {
  return total >= 90 ? "immediate" : total >= 75 ? "high" : total >= 60 ? "secondary" : "low";
}
export const TIER_LABEL: Record<PriorityTier, string> = { immediate: "Immediate priority", high: "High priority", secondary: "Secondary priority", low: "Low priority" };

const daysBetween = (a: Date, b: Date) => Math.round((b.getTime() - a.getTime()) / 86_400_000);
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));

export function qualify(lead: FundingLead, contacts: InvestorContact[], opts: { targetUsd: number; deadline: string; now?: Date }): Qualification {
  const now = opts.now ?? new Date();
  const deadline = new Date(opts.deadline);
  const s = lead.signals;
  const comps: QualificationComponent[] = [];

  // 1. AI + animation alignment (25)
  {
    const parts: string[] = [];
    let p = 0;
    if (s.invests.animation) (p += 10), parts.push("animation");
    if (s.invests.ai) (p += 8), parts.push("AI");
    if (s.invests.media) (p += 5), parts.push("media/entertainment");
    if (s.invests.creatorEconomy || s.invests.consumerIp) (p += 3), parts.push("creator economy / consumer IP");
    p = clamp(p, 0, 25);
    comps.push({ key: "alignment", label: "AI & animation alignment", points: p, max: 25, reason: parts.length ? `Thesis or portfolio covers ${parts.join(", ")}` : "No documented AI, animation or media focus" });
  }

  // 2. Rapid decision ability (30)
  {
    let p = BASE_SPEED[lead.category] ?? 8;
    const why: string[] = [`${lead.category.replace(/_/g, " ")} baseline ${p}`];
    if (s.individualDecisionMaker) (p += 4), why.push("+4 individual decision-maker");
    if (s.rollingDecisions) (p += 3), why.push("+3 rolling decisions");
    if (lead.warmIntro) (p += 3), why.push("+3 warm introduction");
    if (lead.decisionTimelineDays !== undefined) {
      if (lead.decisionTimelineDays <= 10) (p += 6), why.push(`+6 ~${lead.decisionTimelineDays}-day decision`);
      else if (lead.decisionTimelineDays <= 30) (p += 3), why.push(`+3 ~${lead.decisionTimelineDays}-day decision`);
      else if (lead.decisionTimelineDays > 90) (p -= 8), why.push(`−8 ~${lead.decisionTimelineDays}-day decision`);
    }
    if (lead.applicationDeadline) {
      const d = new Date(lead.applicationDeadline);
      if (d < now) (p = 0), why.push("application deadline has passed");
      else if (d > deadline && (lead.fundingType === "grant" || lead.fundingType === "accelerator")) (p -= 6), why.push("−6 cycle closes after Dec 24");
    }
    p = clamp(p, 0, 30);
    comps.push({ key: "speed", label: "Rapid decision ability", points: p, max: 30, reason: why.join("; ") });
  }

  // 3. Decision-maker access (15)
  const acc = accessLevel(contacts, lead);
  comps.push({ key: "access", label: "Decision-maker access", points: acc.points, max: 15, reason: acc.reason });

  // 4. Funding amount fit (15)
  {
    const lo = lead.checkSizeMin;
    const hi = lead.checkSizeMax ?? lead.checkSizeMin;
    let p: number;
    let why: string;
    if (lo === undefined && hi === undefined) (p = 5), (why = "Check size unknown");
    else {
      const a = lo ?? 0;
      const b = hi ?? a;
      const target = opts.targetUsd;
      if (b < 5_000) (p = 3), (why = "Typical amount under $5K");
      else if (a > target * 3) (p = 3), (why = `Minimum check ${fmt(a)} far above the ${fmt(target)} raise`);
      else if (b >= 25_000 && a <= target) (p = 15), (why = `${fmt(a)}–${fmt(b)} fits the raise`);
      else if (b >= 10_000) (p = 10), (why = `${fmt(a)}–${fmt(b)} is a partial fit`);
      else (p = 6), (why = `${fmt(a)}–${fmt(b)} is small`);
    }
    comps.push({ key: "amount", label: "Appropriate funding amount", points: p, max: 15, reason: why });
  }

  // 5. Recent investment activity (10)
  {
    let p = 2;
    let why = "No recent activity documented";
    if (s.lastDealDate) {
      const age = daysBetween(new Date(s.lastDealDate), now);
      p = age <= 90 ? 10 : age <= 180 ? 8 : age <= 365 ? 6 : 2;
      why = `Most recent documented deal ${age} days ago`;
    } else if (s.recentDeals12mo !== undefined) {
      p = s.recentDeals12mo >= 3 ? 8 : s.recentDeals12mo >= 1 ? 6 : 2;
      why = `${s.recentDeals12mo} documented deal(s) in the past 12 months`;
    }
    comps.push({ key: "activity", label: "Recent investment activity", points: p, max: 10, reason: why });
  }

  // 6. Geographic + strategic alignment (5)
  {
    let p = 0;
    const why: string[] = [];
    if (s.usActive) (p += 3), why.push("active in the US");
    if (["entertainment_investor", "animation_executive", "strategic_corporate", "licensing_partner", "production_client", "brand_sponsor"].includes(lead.category) || s.invests.animation)
      (p += 2), why.push("strategic fit with animation/IP");
    comps.push({ key: "strategic", label: "Geographic & strategic alignment", points: clamp(p, 0, 5), max: 5, reason: why.length ? why.join("; ") : "No geographic or strategic fit documented" });
  }

  const total = comps.reduce((a, c) => a + c.points, 0);
  const pr = priorityRule(lead);
  return {
    total,
    tier: tierFor(total),
    components: comps,
    priorityRule: pr.rank,
    priorityRuleLabel: pr.label,
    access: acc.level,
    scoredAt: now.toISOString(),
    note: "Heuristic ranking from researched signals — not a statistically validated probability of funding.",
  };
}

const TIER_ORDER: Record<PriorityTier, number> = { immediate: 0, high: 1, secondary: 2, low: 3 };
/** Sort: priority tier, then closing-speed priority rule, then verified contact accessibility, then score. */
export function compareLeads(a: FundingLead, b: FundingLead): number {
  const qa = a.qualification;
  const qb = b.qualification;
  if (a.status === "disqualified" !== (b.status === "disqualified")) return a.status === "disqualified" ? 1 : -1;
  if (!qa || !qb) return qa ? -1 : qb ? 1 : b.discoveredAt.localeCompare(a.discoveredAt);
  return (
    TIER_ORDER[qa.tier] - TIER_ORDER[qb.tier] ||
    qa.priorityRule - qb.priorityRule ||
    qb.access - qa.access ||
    qb.total - qa.total ||
    a.name.localeCompare(b.name)
  );
}

// ------------------------------------------------------------------ compliance
const PROHIBITED = [
  [/guarantee[sd]?/i, "Mentions a guarantee"],
  [/risk[- ]free/i, "Claims the investment is risk-free"],
  [/\b(can(no|')t|won'?t) lose\b/i, "Implies the investor cannot lose"],
  [/\b\d{1,3}\s?x (return|your money)/i, "Projects a return multiple"],
  [/\b\d{1,3}\s?% (return|roi|annual)/i, "Projects a percentage return"],
  [/\bassured (return|profit)/i, "Promises returns"],
  [/\bonce[- ]in[- ]a[- ]lifetime\b/i, "High-pressure language"],
  [/\b(act|invest) now\b|\bonly \d+ (spots|slots) left\b/i, "High-pressure language"],
] as const;

export function outreachComplianceFlags(text: string, fundingType: FundingType, exemption: ExemptionChoice): string[] {
  const flags: string[] = [];
  for (const [re, label] of PROHIBITED) if (re.test(text)) flags.push(label);
  if (isSecurities(fundingType)) {
    if (exemption === "undetermined") flags.push("Securities exemption not selected — confirm Rule 506(b)/506(c)/Reg CF with counsel before soliciting investors");
    if (exemption === "rule_506b") flags.push("Rule 506(b): no general solicitation — send only to investors with a pre-existing substantive relationship or a warm introduction");
    if (exemption === "rule_506c") flags.push("Rule 506(c): every purchaser must be a verified accredited investor");
    if (exemption === "reg_cf") flags.push("Reg CF: offers must be made through a registered funding portal; outside it only tombstone-style notices are allowed");
  }
  return flags;
}
/** Flags that block approval (as opposed to advisory notes). */
export function blockingFlags(flags: string[]): string[] {
  return flags.filter((f) => !/^Rule 506\(c\)|^Rule 506\(b\)|^Reg CF/.test(f));
}

export function wordCount(s: string) {
  return s.trim().split(/\s+/).filter(Boolean).length;
}

// ------------------------------------------------------------------ deadlines & sprint
/** Pacific-time calendar date (YYYY-MM-DD) for a moment. */
export function ptDate(d: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

export const SPRINT: { key: string; from: string; to: string; label: string; focus: string[] }[] = [
  { key: "discovery", from: "2026-12-15", to: "2026-12-16", label: "Dec 15–16 · Capital discovery", focus: ["Identify 300 relevant prospects", "Qualify the strongest 100", "Isolate the 30 most time-sensitive", "Verify decision-makers and contact channels", "Prepare personalized outreach"] },
  { key: "acquisition", from: "2026-12-17", to: "2026-12-18", label: "Dec 17–18 · Investor acquisition", focus: ["Send approved personalized outreach", "Warm introductions first", "Direct conversations with decision-makers", "Find investors who can decide fast", "Run sponsorships and production advances in parallel"] },
  { key: "weekend", from: "2026-12-19", to: "2026-12-20", label: "Dec 19–20 · Weekend execution", focus: ["Keep researching qualified prospects", "Prepare investor materials", "Answer incoming inquiries", "Clear documentation requirements", "Prepare Monday meeting agendas"] },
  { key: "negotiation", from: "2026-12-21", to: "2026-12-22", label: "Dec 21–22 · Negotiation", focus: ["Active investor conversations first", "Founder-approved follow-ups", "Resolve due-diligence questions", "Present appropriate funding structures", "Pursue written commitments"] },
  { key: "closing", from: "2026-12-23", to: "2026-12-24", label: "Dec 23–24 · Closing", focus: ["All resources on the most advanced deals", "Resolve closing requirements", "Prepare documents for professional review", "Track signed commitments", "Verify received funds"] },
];
export function sprintPhase(now = new Date()): CommanderBrief["phase"] {
  const d = ptDate(now);
  const p = SPRINT.find((s) => d >= s.from && d <= s.to);
  if (p) return { key: p.key, label: p.label, focus: p.focus };
  if (d < SPRINT[0].from) return { key: "pre", label: "Before the sprint", focus: SPRINT[0].focus };
  return { key: "post", label: "After the deadline", focus: ["Verify received funds", "Keep warm conversations alive for January"] };
}

export function fmt(n: number) {
  return n >= 1_000_000 ? `$${(n / 1_000_000).toFixed(n % 1_000_000 ? 1 : 0)}M` : n >= 1000 ? `$${Math.round(n / 1000)}K` : `$${n}`;
}

// ------------------------------------------------------------------ fallback reply classifier
/** Keyword classifier used when Claude is not configured. Conservative: unclear replies are "interested" only on explicit cues. */
export function classifyHeuristic(text: string): { cls: ResponseClass; reason: string } {
  const t = text.toLowerCase();
  const has = (re: RegExp) => re.test(t);
  if (has(/\bunsubscribe\b|remove me|stop (emailing|contacting)|do not contact|don'?t contact/)) return { cls: "opt_out", reason: "Asked not to be contacted" };
  if (has(/not (a )?(fit|interested|investing)|pass on this|we('| a)?re (going to |gonna )?pass|no thanks|not for us|outside (our|of our) (focus|thesis)|decline/)) return { cls: "not_interested", reason: "Declined" };
  if (has(/you should (talk|speak|reach out) to|introduce you to|cc'?ing|looping in|better fit for/)) return { cls: "referred", reason: "Referred to someone else" };
  if (has(/calendly|schedule a (call|meeting)|set up a (call|time|meeting)|free (on|at|next)|available (on|at|next)|let'?s (talk|meet|chat|hop on)|book a time|grab (time|coffee)/)) return { cls: "meeting_requested", reason: "Proposed a meeting" };
  if (has(/send (me|us|over)|share (the|your) (deck|materials|numbers)|can you send|could you share|do you have a (deck|one[- ]pager)|what are your|how much are you raising|terms\?/)) return { cls: "information_requested", reason: "Asked for information" };
  if (has(/(will|i'?ll|we'?ll) (take a look|review|circle back)|reviewing|looking (it|this) over|passing (this|it) to/)) return { cls: "reviewing_materials", reason: "Reviewing" };
  if (has(/interested|sounds (great|interesting)|love to (learn|hear)|intrigued|tell me more/)) return { cls: "interested", reason: "Expressed interest" };
  return { cls: "interested", reason: "Reply received; intent unclear — founder should read it" };
}
