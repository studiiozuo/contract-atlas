// Opportunity Radar scoring. 0–100, weighted:
//   Profitability 30 · Workforce skill match 25 · Completion efficiency 20 · Conversion likelihood 15 · Client reliability 10.
// Compliance is a mandatory eligibility GATE evaluated first; a blocked opportunity is ineligible regardless of score.
import type { Agent, ComplianceStatus, Marketplace, Opportunity, OpportunityCategory, SystemSettings } from "./types";

export const SCORE_WEIGHTS = { profitability: 30, skillMatch: 25, efficiency: 20, conversion: 15, reliability: 10 } as const;

export const CATEGORY_LABELS: Record<OpportunityCategory, string> = {
  website_development: "Website development",
  graphic_design: "Graphic design",
  ai_automation: "AI automation",
  social_media: "Social media management",
  video_production: "Video production",
  seo: "SEO",
  data_entry: "Data entry",
  research: "Research",
  copywriting: "Copywriting",
  ecommerce: "E-commerce",
  business_intelligence: "Business intelligence",
};

/** Rough API cost per estimated hour of work, by category (USD). Configurable assumptions, labelled as estimates. */
const API_COST_PER_HOUR: Record<OpportunityCategory, number> = {
  website_development: 0.35, graphic_design: 0.6, ai_automation: 0.4, social_media: 0.25, video_production: 1.5, seo: 0.2,
  data_entry: 0.1, research: 0.3, copywriting: 0.15, ecommerce: 0.35, business_intelligence: 0.3,
};
const HUMAN_REVIEW_HOURS_RATIO = 0.15; // human oversight time as a share of estimated hours
const HUMAN_REVIEW_HOURLY_USD = 25;

export function marketplaceFee(marketplace: Marketplace, grossUsd: number, fees: SystemSettings["fees"]) {
  switch (marketplace) {
    case "fiverr": return round2(grossUsd * fees.fiverrPct);
    case "upwork": return round2(grossUsd * fees.upworkPct);
    case "pixelspun": return round2(grossUsd * fees.stripePct + fees.stripeFixedUsd);
    case "direct": return 0;
  }
}

export interface ProfitEstimate { grossUsd: number; apiCostUsd: number; marketplaceFeeUsd: number; reviewCostUsd: number; acquisitionCostUsd: number; profitUsd: number; marginPct: number }
export function estimateProfit(o: Pick<Opportunity, "budgetUsd" | "category" | "estHours" | "marketplace">, fees: SystemSettings["fees"], connects = 0): ProfitEstimate {
  const apiCostUsd = round2(API_COST_PER_HOUR[o.category] * o.estHours);
  const marketplaceFeeUsd = marketplaceFee(o.marketplace, o.budgetUsd, fees);
  const reviewCostUsd = round2(o.estHours * HUMAN_REVIEW_HOURS_RATIO * HUMAN_REVIEW_HOURLY_USD);
  const acquisitionCostUsd = round2(connects * fees.upworkConnectUsd);
  const profitUsd = round2(o.budgetUsd - apiCostUsd - marketplaceFeeUsd - reviewCostUsd - acquisitionCostUsd);
  return { grossUsd: o.budgetUsd, apiCostUsd, marketplaceFeeUsd, reviewCostUsd, acquisitionCostUsd, profitUsd, marginPct: o.budgetUsd > 0 ? profitUsd / o.budgetUsd : 0 };
}

// ---------------------------------------------------------------- compliance gate
const BLOCK_RULES: [RegExp, string][] = [
  [/\b(fake|buy|purchase|paid)\s+(reviews?|ratings?|testimonials?|followers|likes)\b/i, "Fake reviews / engagement manipulation"],
  [/\b(bypass|solve|break)\w*\s+captcha|captcha\s+(solv|bypass)/i, "CAPTCHA bypass"],
  [/\b(write|take|do)\s+my\s+(exam|test|quiz|thesis|dissertation|homework)|\bacademic\s+(dishonesty|cheating)\b/i, "Academic dishonesty"],
  [/\b(account\s+(sharing|rental|takeover)|log\s*in\s+as\s+me|use\s+my\s+(login|password|account))/i, "Account sharing / impersonation"],
  [/\bpay(ment)?\s+(outside|off)[-\s]?(platform|upwork|fiverr)|off[-\s]platform\s+payment|whatsapp\s+only\b/i, "Off-platform payment (marketplace violation)"],
  [/\b(scrap(e|ing)|harvest)\b.{0,40}\b(linkedin|facebook|instagram|behind\s+login|personal\s+data|emails?)\b/i, "Unauthorized scraping of personal data"],
  [/\b(phishing|malware|keylogger|ddos|credential\s+stuffing|spam\s+(bot|campaign))\b/i, "Malicious or abusive request"],
  [/\b(rank\s+manipulation|review\s+manipulation|boost\s+(my\s+)?(gig|ranking)\s+with\s+bots?)\b/i, "Marketplace ranking manipulation"],
];
const REVIEW_RULES: [RegExp, string][] = [
  [/\b(no\s+ai|without\s+ai|ai[-\s]?free|human[-\s]only|do\s+not\s+use\s+(ai|chatgpt|gpt))\b/i, "Client may not permit AI-assisted work — confirm authorization"],
  [/\b(medical|legal|tax|financial)\s+advice\b/i, "Regulated advice — needs human professional review"],
  [/\b(confidential|nda|proprietary)\b/i, "Confidential material — confidential-access approval required"],
  [/\b(guaranteed?|guarantee)\s+(first\s+page|#1|ranking|sales|revenue)\b/i, "Requests a guaranteed outcome we cannot promise"],
];

export function complianceCheck(o: Pick<Opportunity, "title" | "description" | "clientRequirements" | "source" | "listingUrl" | "marketplace">): { status: ComplianceStatus; notes: string[] } {
  const text = `${o.title}\n${o.description}\n${o.clientRequirements.join("\n")}`;
  const block = BLOCK_RULES.filter(([re]) => re.test(text)).map(([, n]) => n);
  if (block.length) return { status: "blocked", notes: block };
  const notes = REVIEW_RULES.filter(([re]) => re.test(text)).map(([, n]) => n);
  if (!["manual_import", "official_api", "storefront", "referral"].includes(o.source)) notes.push("Unknown data source — only official APIs or manual imports are permitted");
  if ((o.marketplace === "fiverr" || o.marketplace === "upwork") && o.listingUrl && !/^https:\/\/(www\.)?(fiverr|upwork)\.com\//.test(o.listingUrl)) notes.push("Listing link is not on the marketplace domain");
  return { status: notes.length ? "needs_review" : "cleared", notes };
}

// ---------------------------------------------------------------- score
export interface ScoreBreakdown {
  eligible: boolean;
  gate: string | null;
  total: number; // 0–100 (0 when ineligible)
  raw: number; // the score before the gate, for transparency
  parts: { key: keyof typeof SCORE_WEIGHTS; label: string; points: number; max: number; reason: string }[];
  confidence: number; // 0–100: how much of the input is known vs assumed
  profit: ProfitEstimate;
  matchedAgents: string[];
}

export function scoreOpportunity(o: Opportunity, agents: Pick<Agent, "id" | "enabled" | "categories" | "skills">[], fees: SystemSettings["fees"]): ScoreBreakdown {
  const connects = o.marketplace === "upwork" ? Math.min(16, Math.max(2, Math.round(o.budgetUsd / 100))) : 0;
  const profit = estimateProfit(o, fees, connects);

  // Profitability: margin (60%) and absolute profit (40%, saturating at $1,000).
  const prof = clamp01(profit.marginPct / 0.75) * 0.6 + clamp01(profit.profitUsd / 1000) * 0.4;
  // Skill match: enabled agents covering the category (full credit) or any agent (half credit).
  const capable = agents.filter((a) => a.categories.includes(o.category));
  const enabledCapable = capable.filter((a) => a.enabled);
  const skill = enabledCapable.length ? 1 : capable.length ? 0.5 : 0.15;
  // Completion efficiency: profit per estimated hour, saturating at $60/h.
  const eff = o.estHours > 0 ? clamp01(profit.profitUsd / o.estHours / 60) : 0;
  // Conversion: requirement clarity, realistic budget, fewer competitors assumed for smaller niche jobs.
  const clarity = clamp01(o.clientRequirements.length / 5);
  const budgetRealism = o.budgetUsd >= 25 * Math.max(1, o.estHours) * 0.5 ? 1 : 0.4;
  const conv = clarity * 0.5 + budgetRealism * 0.5;
  // Reliability: payment verified, rating, hire history.
  const s = o.clientSignals;
  const rel = (s.paymentVerified ? 0.4 : 0) + (s.rating ? clamp01((s.rating - 3) / 2) * 0.3 : 0.1) + clamp01((s.hires ?? 0) / 10) * 0.3;

  const parts: ScoreBreakdown["parts"] = [
    { key: "profitability", label: "Profitability", points: prof * 30, max: 30, reason: `Est. profit $${profit.profitUsd.toFixed(0)} (${Math.round(profit.marginPct * 100)}% margin)` },
    { key: "skillMatch", label: "Workforce skill match", points: skill * 25, max: 25, reason: enabledCapable.length ? `${enabledCapable.length} enabled agent(s) cover this category` : capable.length ? "Capable agents exist but are not activated" : "No specialist agent for this category" },
    { key: "efficiency", label: "Completion efficiency", points: eff * 20, max: 20, reason: o.estHours > 0 ? `$${(profit.profitUsd / o.estHours).toFixed(0)} profit per estimated hour` : "No time estimate" },
    { key: "conversion", label: "Conversion likelihood (estimate)", points: conv * 15, max: 15, reason: `${o.clientRequirements.length} explicit requirements; budget ${budgetRealism === 1 ? "realistic" : "low for scope"}` },
    { key: "reliability", label: "Client reliability", points: rel * 10, max: 10, reason: [s.paymentVerified ? "payment verified" : "payment unverified", s.rating ? `rating ${s.rating}` : "no rating", `${s.hires ?? 0} hires`].join(", ") },
  ];
  const raw = Math.round(parts.reduce((a, p) => a + p.points, 0));
  const known = [o.budgetUsd > 0, o.estHours > 0, o.clientRequirements.length > 0, s.paymentVerified !== undefined, s.rating !== undefined, s.hires !== undefined, !!o.listingUrl].filter(Boolean).length;
  const confidence = Math.round((known / 7) * 100);

  let gate: string | null = null;
  if (o.complianceStatus === "blocked") gate = `Compliance blocked: ${o.complianceNotes.join("; ") || "policy violation"}`;
  else if (profit.profitUsd <= 0) gate = "Unprofitable after fees and costs";
  const matched = (enabledCapable.length ? enabledCapable : capable).map((a) => a.id);
  return { eligible: !gate, gate, total: gate ? 0 : raw, raw, parts, confidence, profit, matchedAgents: matched };
}

/** Approval of an opportunity requires compliance to be cleared (needs_review must be resolved by a human first). */
export const canApproveOpportunity = (o: Pick<Opportunity, "complianceStatus">) => o.complianceStatus === "cleared";

function clamp01(x: number) { return Math.max(0, Math.min(1, Number.isFinite(x) ? x : 0)); }
export function round2(x: number) { return Math.round(x * 100) / 100; }
