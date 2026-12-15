// Lead Scoring Agent — deterministic 100-point model. Pure function: same evidence, same score.
// Missing information earns zero points and is listed as missing; it is never treated as evidence.
import type { BuyingSignal, Company, Contact, FundingEvent, IndustryRow, LeadScore, Package, Provenance, ScoreCriterion, SocialAudit, Tier, WebsiteAudit } from "../types";

export interface ScoreInput {
  company: Company;
  industry: Omit<IndustryRow, "id">;
  audit?: WebsiteAudit | null;
  social: SocialAudit[];
  funding: FundingEvent[];
  signals: BuyingSignal[];
  contacts: Contact[];
  sourceCount: number;
  now?: Date;
}

export const TIER_LABEL: Record<Tier, string> = {
  elite: "Elite opportunity",
  immediate: "Immediate priority",
  high: "High priority",
  qualified: "Qualified",
  nurture: "Nurture",
  low: "Low priority",
};

export function tierFor(total: number): Tier {
  if (total >= 95) return "elite";
  if (total >= 90) return "immediate";
  if (total >= 80) return "high";
  if (total >= 70) return "qualified";
  if (total >= 60) return "nurture";
  return "low";
}

/** Map-marker colour bands from the brief: green 90–100, blue 80–89, yellow 70–79, orange 60–69, gray <60. */
export function priorityColor(score: number | undefined): { name: string; hex: string } {
  const s = score ?? 0;
  if (s >= 90) return { name: "Green", hex: "#16a34a" };
  if (s >= 80) return { name: "Blue", hex: "#2563eb" };
  if (s >= 70) return { name: "Yellow", hex: "#ca8a04" };
  if (s >= 60) return { name: "Orange", hex: "#ea580c" };
  return { name: "Gray", hex: "#94a3b8" };
}

const live = (x: { demo?: boolean }): Provenance => (x.demo ? "demo" : "verified");

export function scoreLead(i: ScoreInput): Omit<LeadScore, "id" | "history"> {
  const c = i.company;
  const demo = Boolean(c.demo);
  const prov = (p: Provenance): Provenance => (demo ? "demo" : p);
  const crit = (key: ScoreCriterion["key"], label: string, max: number): ScoreCriterion => ({ key, label, max, points: 0, evidence: [], missing: [] });

  // 1. Animation service compatibility (20)
  const compat = crit("compatibility", "Animation service compatibility", 20);
  const fitPts = Math.round(i.industry.fitWeight * 12);
  compat.points += fitPts;
  compat.evidence.push({ text: `Industry "${c.industry}" fit ${Math.round(i.industry.fitWeight * 100)}% (studio's industry model)`, provenance: prov("estimate") });
  if (i.audit && !i.audit.error) {
    if (i.audit.productComplexityHints.length >= 2) {
      compat.points += 4;
      compat.evidence.push({ text: `Complex product signals on website: ${i.audit.productComplexityHints.slice(0, 4).join(", ")}`, source: i.audit.url, provenance: prov("verified") });
    } else if (i.audit.productComplexityHints.length === 1) compat.points += 2;
    const storyCues = i.audit.interpretation?.storytellingOpportunities?.length ?? 0;
    if (storyCues > 0 || (i.audit.headings.length >= 5 && i.audit.wordCount > 400)) {
      compat.points += 4;
      compat.evidence.push({ text: storyCues ? `${storyCues} storytelling opportunities identified (AI interpretation)` : "Substantial narrative content on website", source: i.audit.url, provenance: prov(storyCues ? "ai_interpretation" : "verified") });
    }
  } else compat.missing.push("Website audit not completed");

  // 2. Evidence of purchasing intent (20)
  const intent = crit("intent", "Evidence of purchasing intent", 20);
  const confirmed = i.signals.filter((s) => s.classification === "confirmed");
  const speculative = i.signals.filter((s) => s.classification === "speculative");
  if (confirmed.length) {
    intent.points = 20;
    for (const s of confirmed.slice(0, 3)) intent.evidence.push({ text: `Confirmed: ${s.title}`, source: s.sourceUrl, provenance: live(s) });
  } else if (speculative.length) {
    intent.points = Math.min(12, speculative.length * 6);
    for (const s of speculative.slice(0, 3)) intent.evidence.push({ text: `Speculative: ${s.title}`, source: s.sourceUrl, provenance: s.demo ? "demo" : "unverified" });
  } else intent.missing.push("No buying signals found");
  const hiring = i.funding.find((f) => f.kind === "hiring");
  if (hiring && intent.points < 20) {
    intent.points = Math.min(20, intent.points + 4);
    intent.evidence.push({ text: "Expanding marketing team", source: hiring.sourceUrl, provenance: live(hiring) });
  }

  // 3. Evidence of budget capacity (15) — only money actually raised counts
  const budget = crit("budget", "Evidence of budget capacity", 15);
  const raised = i.funding.filter((f) => f.kind === "raised" && f.confidence !== "low");
  const maxRaised = Math.max(0, ...raised.map((f) => f.amountUsd ?? 0));
  if (maxRaised >= 10_000_000) budget.points = 15;
  else if (maxRaised >= 2_000_000) budget.points = 12;
  else if (maxRaised > 0) budget.points = 9;
  else if (raised.length) budget.points = 7; // round announced, amount undisclosed
  for (const f of raised.slice(0, 3)) budget.evidence.push({ text: `${f.round ?? "Funding"}${f.amountUsd ? ` $${(f.amountUsd / 1e6).toFixed(1)}M` : " (amount undisclosed)"}${f.announcedOn ? `, ${f.announcedOn}` : ""}`, source: f.sourceUrl, provenance: live(f) });
  const targets = i.funding.filter((f) => f.kind === "offering_target");
  if (targets.length) budget.evidence.push({ text: `${targets.length} offering target(s) recorded — not counted as funds raised`, source: targets[0].sourceUrl, provenance: "unverified" });
  if (!budget.points && c.sizeVerified && /(\d+)/.test(c.sizeVerified) && Number(c.sizeVerified.match(/(\d+)/)![1]) >= 50) {
    budget.points = 8;
    budget.evidence.push({ text: `Verified company size ${c.sizeVerified}`, source: c.sizeSource, provenance: prov("verified") });
  } else if (!budget.points && c.sizeVerified && /(\d+)/.test(c.sizeVerified) && Number(c.sizeVerified.match(/(\d+)/)![1]) >= 11) {
    budget.points = 5;
    budget.evidence.push({ text: `Verified company size ${c.sizeVerified}`, source: c.sizeSource, provenance: prov("verified") });
  }
  if (!budget.points) budget.missing.push("No verified funding or company size");

  // 4. Marketing content opportunity (15)
  const content = crit("content", "Marketing content opportunity", 15);
  if (i.audit && !i.audit.error) {
    if (!i.audit.hasVideo) {
      content.points += 9;
      content.evidence.push({ text: "No video assets found on website — open space for animation", source: i.audit.url, provenance: prov("verified") });
    } else if (!i.audit.animationMentioned) {
      content.points += 6;
      content.evidence.push({ text: `${i.audit.videoEmbeds.length} video embed(s) but no animation found`, source: i.audit.url, provenance: prov("verified") });
    } else {
      content.points += 3;
      content.evidence.push({ text: "Already uses animation — upsell / series opportunity", source: i.audit.url, provenance: prov("verified") });
    }
  } else content.missing.push("Website audit not completed");
  const activeSocial = i.social.filter((s) => (s.postsLast30Days ?? 0) >= 2);
  if (activeSocial.length) {
    const noAnim = activeSocial.some((s) => s.hasAnimation === false);
    content.points += noAnim ? 6 : 3;
    content.evidence.push({ text: `Active on ${activeSocial.map((s) => s.platform).join(", ")}${noAnim ? " without original animation" : ""}`, source: activeSocial[0].url, provenance: live(activeSocial[0]) });
  } else if (i.social.length || c.socialLinks.length) {
    content.points += 2;
    content.evidence.push({ text: `${Math.max(i.social.length, c.socialLinks.length)} social profile(s) linked; posting cadence unknown`, provenance: prov("unverified") });
  } else content.missing.push("No social media data");
  content.points = Math.min(15, content.points);

  // 5. Recurring production potential (15)
  const recurring = crit("recurring", "Recurring production potential", 15);
  recurring.points += Math.round(i.industry.recurringWeight * 9);
  recurring.evidence.push({ text: `Industry recurring-content likelihood ${Math.round(i.industry.recurringWeight * 100)}%`, provenance: prov("estimate") });
  if (activeSocial.length) {
    recurring.points += 4;
    recurring.evidence.push({ text: "Publishes content regularly", provenance: live(activeSocial[0]) });
  }
  if ((i.audit?.interpretation?.products?.length ?? 0) >= 2) {
    recurring.points += 2;
    recurring.evidence.push({ text: `${i.audit!.interpretation!.products.length} products/services to cover`, provenance: prov("ai_interpretation") });
  }
  recurring.points = Math.min(15, recurring.points);

  // 6. Decision-maker accessibility (10)
  const access = crit("access", "Decision-maker accessibility", 10);
  const verified = i.contacts.filter((x) => x.verification === "verified");
  const withEmail = verified.filter((x) => x.email);
  if (withEmail.length) {
    access.points = 10;
    access.evidence.push({ text: `${withEmail[0].name} (${withEmail[0].title}) — publicly listed business email`, source: withEmail[0].emailSource ?? withEmail[0].source, provenance: live(withEmail[0]) });
  } else if (verified.length) {
    access.points = 6;
    access.evidence.push({ text: `${verified[0].name} (${verified[0].title}) identified; no public email`, source: verified[0].source, provenance: live(verified[0]) });
  } else if (i.contacts.length) {
    access.points = 4;
    access.evidence.push({ text: `${i.contacts.length} unverified contact(s)`, provenance: "unverified" });
  } else if (i.audit?.contactPages.length || i.audit?.emailsFound.length) {
    access.points = 3;
    access.evidence.push({ text: "Company contact page / general inbox available", source: i.audit.contactPages[0] ?? i.audit.emailsFound[0]?.pageUrl, provenance: prov("verified") });
  } else access.missing.push("No decision-maker identified");

  // 7. Research confidence (5)
  const conf = crit("confidence", "Research confidence", 5);
  const now = i.now ?? new Date();
  const fresh = i.audit && !i.audit.error && now.getTime() - new Date(i.audit.fetchedAt).getTime() < 30 * 86_400_000;
  conf.points = Math.min(5, (i.sourceCount >= 4 ? 3 : i.sourceCount >= 2 ? 2 : i.sourceCount >= 1 ? 1 : 0) + (fresh ? 2 : 0));
  conf.evidence.push({ text: `${i.sourceCount} independent source(s)${fresh ? ", website verified in last 30 days" : ""}`, provenance: prov("verified") });
  if (!fresh) conf.missing.push("Website not verified in last 30 days");

  const breakdown = [compat, intent, budget, content, recurring, access, conf];
  for (const b of breakdown) b.points = Math.max(0, Math.min(b.max, Math.round(b.points)));
  const total = breakdown.reduce((s, b) => s + b.points, 0);
  return { companyId: c.id, total, tier: tierFor(total), breakdown, computedAt: now.toISOString() };
}

/** Recommended package and estimated contract value — always labelled an estimate. */
export function estimateDeal(total: number, funding: FundingEvent[], recurringPoints: number, packages: Package[]) {
  const maxRaised = Math.max(0, ...funding.filter((f) => f.kind === "raised").map((f) => f.amountUsd ?? 0));
  const pick = (id: string) => packages.find((p) => p.id === id) ?? packages[0];
  let pkg = pick(total >= 90 ? "professional" : total >= 80 ? "season" : total >= 70 ? "starter" : "pilot");
  if (maxRaised >= 20_000_000 && total >= 85) pkg = pick("enterprise");
  const recurringPotential: "high" | "medium" | "low" = recurringPoints >= 12 ? "high" : recurringPoints >= 8 ? "medium" : "low";
  // Recurring estimate: a season every quarter (high) or twice a year (medium), spread per month.
  const season = pick("season").priceUsd;
  const recurringMonthlyUsd = recurringPotential === "high" ? Math.round(season / 3) : recurringPotential === "medium" ? Math.round(season / 6) : 0;
  return { packageId: pkg.id, estimatedValueUsd: pkg.priceUsd, recurringPotential, recurringMonthlyUsd };
}

export function nextActionFor(c: Pick<Company, "stage">, s: { total: number; breakdown: ScoreCriterion[] }): string {
  const missing = (k: ScoreCriterion["key"]) => (s.breakdown.find((b) => b.key === k)?.missing.length ?? 0) > 0;
  if (c.stage === "closed_lost") return "No action — closed lost";
  if (missing("compatibility") || missing("content")) return "Run website intelligence";
  if (missing("access")) return "Research decision-makers";
  if (s.total >= 80 && ["new", "researching", "qualified", "contact_identified"].includes(c.stage)) return "Generate concepts and draft outreach";
  if (c.stage === "outreach_drafted") return "Review drafts in the Outreach Approval Center";
  if (c.stage === "contacted") return "Wait for reply; follow-up scheduled";
  if (c.stage === "responded" || c.stage === "meeting_booked") return "Send proposal";
  if (s.total < 60) return "Nurture — revisit when new signals appear";
  return "Look for buying signals and funding";
}
