// Deterministic, explainable 100-point opportunity scoring.
// The score is a prioritisation aid. It is NOT a win probability and is stored separately from
// evidence confidence, eligibility status and the analyst's award-probability estimate.
import {
  SCORE_CATEGORIES,
  type CompanyProfile,
  type Opportunity,
  type ScoreCategoryKey,
  type ScoringProfile,
} from "../types";
import { buildFinancialModel, type FinancialModel } from "./financial";

export interface ScoreComponent {
  key: ScoreCategoryKey;
  label: string;
  max: number;
  points: number;
  ratio: number; // 0..1
  explanation: string;
  evidence: string[];
  missing: string[];
  assumptions: string[];
}

export type GateCode =
  | "closed"
  | "deadline_passed"
  | "ineligible"
  | "restricted"
  | "beyond_capacity"
  | "missing_qualification"
  | "missing_documents"
  | "cannot_meet_deadline"
  | "not_an_open_solicitation";

export interface Gate {
  code: GateCode;
  severity: "block" | "warn";
  message: string;
}

export type Tier = "S" | "A" | "B" | "C" | "D" | "F";
export type EligibilityStatus = "eligible" | "likely_eligible" | "unverified" | "ineligible";

export interface ScoreResult {
  total: number;
  tier: Tier;
  tierLabel: string;
  components: ScoreComponent[];
  gates: Gate[];
  eligibility: EligibilityStatus;
  confidence: number; // 0..100 evidence confidence, independent from total
  confidenceLabel: "High" | "Medium" | "Low";
  actionable: boolean;
  recommendation: string;
  scoredAt: string;
  lastVerifiedAt?: string;
  financial: FinancialModel;
}

export const DEFAULT_WEIGHTS: Record<ScoreCategoryKey, number> = Object.fromEntries(
  SCORE_CATEGORIES.map((c) => [c.key, c.max]),
) as Record<ScoreCategoryKey, number>;

export const DEFAULT_SCORING_PROFILE: ScoringProfile = {
  id: "default",
  name: "Contract Atlas default",
  weights: DEFAULT_WEIGHTS,
  targetMargin: 0.25,
  updatedAt: new Date(0).toISOString(),
};

export function tierFor(total: number): { tier: Tier; label: string } {
  if (total >= 90) return { tier: "S", label: "Exceptional opportunity" };
  if (total >= 80) return { tier: "A", label: "High priority" };
  if (total >= 70) return { tier: "B", label: "Attractive" };
  if (total >= 60) return { tier: "C", label: "Further investigation" };
  if (total >= 40) return { tier: "D", label: "Low priority" };
  return { tier: "F", label: "Avoid" };
}

export function normalizeWeights(w: Partial<Record<ScoreCategoryKey, number>>): Record<ScoreCategoryKey, number> {
  const merged = { ...DEFAULT_WEIGHTS, ...w };
  const sum = Object.values(merged).reduce((a, b) => a + Math.max(0, b), 0);
  if (sum <= 0) return { ...DEFAULT_WEIGHTS };
  const out = {} as Record<ScoreCategoryKey, number>;
  for (const k of Object.keys(merged) as ScoreCategoryKey[]) out[k] = (Math.max(0, merged[k]) * 100) / sum;
  return out;
}

const STOP = new Set(["and", "the", "for", "of", "to", "in", "a", "services", "service", "supplies", "with", "on", "or", "by", "&"]);
function tokens(s: string): Set<string> {
  return new Set(
    s
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((t) => t.length > 2 && !STOP.has(t)),
  );
}

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const days = (a: Date, b: Date) => (b.getTime() - a.getTime()) / 86_400_000;

/** Map common set-aside codes (SAM.gov typeOfSetAside) to company designations. */
const SET_ASIDE_MAP: Record<string, string[]> = {
  SBA: ["SBA", "Small Business"],
  SBP: ["SBA", "Small Business"],
  "8A": ["8A", "8(a)"],
  "8AN": ["8A", "8(a)"],
  HZC: ["HUBZone"],
  HZS: ["HUBZone"],
  SDVOSBC: ["SDVOSB"],
  SDVOSBS: ["SDVOSB"],
  WOSB: ["WOSB", "EDWOSB"],
  WOSBSS: ["WOSB", "EDWOSB"],
  EDWOSB: ["EDWOSB"],
  EDWOSBSS: ["EDWOSB"],
  VSA: ["VOSB", "SDVOSB"],
  VSS: ["VOSB", "SDVOSB"],
};

export function scoreOpportunity(
  opp: Opportunity,
  profile: CompanyProfile,
  scoring: ScoringProfile = DEFAULT_SCORING_PROFILE,
  now: Date = new Date(),
): ScoreResult {
  const weights = normalizeWeights(scoring.weights);
  const fin = buildFinancialModel(opp.financial, opp.publishedValue);
  const gates: Gate[] = [];
  const comps: ScoreComponent[] = [];
  const push = (key: ScoreCategoryKey, ratio: number, explanation: string, evidence: string[], missing: string[], assumptions: string[]) => {
    const meta = SCORE_CATEGORIES.find((c) => c.key === key)!;
    const r = clamp01(ratio);
    comps.push({ key, label: meta.label, max: weights[key], points: r * weights[key], ratio: r, explanation, evidence, missing, assumptions });
  };

  // ---- Status gates
  if (opp.status === "closed" || opp.status === "cancelled" || opp.status === "awarded")
    gates.push({ code: "closed", severity: "block", message: `Solicitation is ${opp.status}.` });
  const deadline = opp.deadline ? new Date(opp.deadline) : undefined;
  if (deadline && deadline < now) gates.push({ code: "deadline_passed", severity: "block", message: "Response deadline has passed." });
  if (opp.signals.restricted)
    gates.push({ code: "restricted", severity: "block", message: `Restricted: ${opp.signals.restrictedReason ?? "controlled or sensitive content"}. Excluded from automated AI processing.` });
  if (opp.verificationClass !== "verified_open")
    gates.push({
      code: "not_an_open_solicitation",
      severity: "warn",
      message:
        opp.verificationClass === "supplier_registration"
          ? "Supplier registration program, not an open contract."
          : opp.verificationClass === "predicted"
            ? "Prediction from historical data, not an existing solicitation."
            : "Unverified lead: confirm on an official source before pursuing.",
    });

  // ---- 1. Capability alignment
  {
    const ev: string[] = [];
    const miss: string[] = [];
    const asm: string[] = [];
    let naicsScore = 0;
    let hasNaics = false;
    if (opp.naics) {
      hasNaics = true;
      const best = profile.naicsCodes.reduce((acc, code) => {
        if (code === opp.naics) return Math.max(acc, 1);
        if (code.slice(0, 4) === opp.naics!.slice(0, 4)) return Math.max(acc, 0.6);
        if (code.slice(0, 3) === opp.naics!.slice(0, 3)) return Math.max(acc, 0.4);
        if (code.slice(0, 2) === opp.naics!.slice(0, 2)) return Math.max(acc, 0.2);
        return acc;
      }, 0);
      naicsScore = best;
      ev.push(best === 1 ? `Exact NAICS match ${opp.naics}` : best > 0 ? `Partial NAICS match to ${opp.naics}` : `NAICS ${opp.naics} not in company profile`);
    } else miss.push("NAICS code");
    const oppT = tokens(`${opp.title} ${opp.category} ${opp.description.slice(0, 1200)}`);
    const profT = tokens(`${profile.industries.join(" ")} ${profile.capabilities.join(" ")} ${profile.productsServices}`);
    const hits = [...profT].filter((t) => oppT.has(t));
    const kw = clamp01(hits.length / 4);
    if (hits.length) ev.push(`Capability keywords matched: ${hits.slice(0, 8).join(", ")}`);
    else ev.push("No capability keyword overlap");
    const ratio = hasNaics ? 0.6 * naicsScore + 0.4 * kw : kw;
    if (!hasNaics) asm.push("Scored on keyword overlap only");
    push("capability", ratio, `NAICS fit ${Math.round(naicsScore * 100)}%, keyword fit ${Math.round(kw * 100)}%.`, ev, miss, asm);
  }

  // ---- 2. Eligibility & compliance readiness
  let eligibility: EligibilityStatus = "eligible";
  {
    const ev: string[] = [];
    const miss: string[] = [];
    const asm: string[] = [];
    const checks: { ok: boolean | null; label: string }[] = [];
    if (opp.buyerType === "federal" || opp.buyerType === "defense") {
      const sam = profile.samRegistered;
      checks.push({ ok: sam.verified ? true : null, label: "Active SAM.gov registration (UEI)" });
      if (!sam.verified) miss.push("Verified SAM.gov registration");
    }
    if (opp.setAside) {
      const code = opp.setAside.toUpperCase();
      const needed = SET_ASIDE_MAP[code] ?? [opp.setAside];
      const match = profile.designations.find((d) => needed.some((n) => d.name.toLowerCase() === n.toLowerCase()));
      if (!match) {
        checks.push({ ok: false, label: `Set-aside ${opp.setAside}` });
        gates.push({ code: "ineligible", severity: "block", message: `Set-aside ${opp.setAside} requires a designation the company does not hold.` });
      } else if (!match.verified) {
        checks.push({ ok: null, label: `Set-aside ${opp.setAside} (designation claimed, unverified)` });
        miss.push(`Verification of ${match.name} status`);
      } else checks.push({ ok: true, label: `Set-aside ${opp.setAside}` });
    }
    const mandatory = opp.requirements.filter((r) => r.mandatory && r.compliance !== "not_applicable");
    for (const r of mandatory) {
      checks.push({ ok: r.compliance === "verified_compliant" ? true : r.compliance === "not_compliant" ? false : null, label: r.text.slice(0, 80) });
      if (r.compliance === "not_compliant")
        gates.push({ code: "missing_qualification", severity: "block", message: `Mandatory requirement not met: ${r.text.slice(0, 120)}` });
    }
    if (opp.requirements.length === 0) {
      miss.push("Extracted solicitation requirements (run Document Intelligence)");
      asm.push("Requirements not yet extracted; readiness estimated from registrations only");
    }
    const ok = checks.filter((c) => c.ok === true).length;
    const pending = checks.filter((c) => c.ok === null).length;
    const failed = checks.filter((c) => c.ok === false).length;
    const ratio = checks.length ? (ok + pending * 0.4) / checks.length : 0.4;
    ev.push(`${ok} verified, ${pending} pending, ${failed} failed of ${checks.length} eligibility checks`);
    if (failed > 0) eligibility = "ineligible";
    else if (pending > 0 || opp.requirements.length === 0) eligibility = ok > 0 ? "likely_eligible" : "unverified";
    push("eligibility", failed > 0 ? 0 : ratio, "Share of eligibility checks verified (pending counts 40%).", ev, miss, asm);
  }

  // ---- 3. Profit margin
  {
    const ev = [`Contribution margin ${(fin.contributionMargin * 100).toFixed(1)}% on ${fin.revenueBasis}`];
    const miss: string[] = [];
    const asm: string[] = [];
    if (!opp.financial.supplierQuoteVerified) asm.push("Costs not backed by a verified supplier quotation");
    if (fin.revenue === 0) miss.push("Revenue basis");
    if (fin.revenue > 0 && !fin.costsKnown) miss.push("Direct costs (supplier quote, labor or transport) — margin unknown, scored 0");
    const ratio = fin.revenue > 0 && fin.costsKnown ? fin.contributionMargin / scoring.targetMargin : 0;
    push("margin", ratio, `Full points at ≥${Math.round(scoring.targetMargin * 100)}% contribution margin.`, ev, miss, asm);
  }

  // ---- 4. Working capital affordability
  {
    const peak = fin.peakWorkingCapital;
    const cash = profile.availableCash;
    const ev = [`Peak working capital $${Math.round(peak).toLocaleString()} vs available cash $${cash.toLocaleString()}`];
    if (peak > profile.maxWorkingCapital)
      gates.push({ code: "beyond_capacity", severity: "block", message: `Peak working capital ($${Math.round(peak).toLocaleString()}) exceeds the maximum you allow ($${profile.maxWorkingCapital.toLocaleString()}).` });
    const share = cash > 0 ? peak / cash : peak > 0 ? Infinity : 0;
    const ratio = share <= 0.25 ? 1 : share >= 1 ? 0 : 1 - (share - 0.25) / 0.75;
    push("workingCapital", ratio, "Full points when peak exposure ≤25% of available cash; zero at ≥100%.", ev, [], fin.flags.filter((f) => f.includes("payment")));
  }

  // ---- 5. Fulfillment feasibility
  {
    const ev: string[] = [];
    const miss: string[] = [];
    const asm: string[] = [];
    let r = 0.3;
    if (opp.signals.inHouseCapability) {
      r += 0.4;
      ev.push("In-house capability");
    }
    if (opp.signals.hasVerifiedSupplier) {
      r += 0.4;
      ev.push("Verified supplier identified");
    } else if (opp.financial.unitCost !== undefined) {
      r += 0.15;
      asm.push("Supplier identified but not verified");
    } else miss.push("Fulfillment partner or in-house plan");
    if (deadline && opp.financial.supplierLeadTimeDays > opp.financial.durationMonths * 30 + 30) {
      r -= 0.3;
      ev.push("Supplier lead time exceeds performance window");
    }
    asm.push("Limitations on subcontracting and sourcing rules must be verified before relying on a partner");
    push("fulfillment", r, "In-house capability and verified partners raise feasibility.", ev, miss, asm);
  }

  // ---- 6. Competitive position
  {
    const lvl = opp.signals.competition;
    const base = { low: 0.9, medium: 0.6, high: 0.25, unknown: 0.45 }[lvl];
    let r = base;
    const ev = [`Competition level: ${lvl}`];
    const asm: string[] = lvl === "unknown" ? ["Competition unknown; neutral assumption"] : [];
    if (opp.signals.incumbentKnown) {
      r -= 0.15;
      ev.push("Known incumbent");
    }
    if (opp.setAside) {
      r += 0.1;
      ev.push("Set-aside narrows field");
    }
    push("competition", r, "Based on public award history and solicitation scope.", ev, lvl === "unknown" ? ["Historical award competition data"] : [], asm);
  }

  // ---- 7. Deadline feasibility
  {
    const prep = opp.signals.prepDaysRequired ?? (opp.buyerType === "corporate" ? 10 : 14);
    const asm = opp.signals.prepDaysRequired ? [] : [`Assumed ${prep} preparation days`];
    let r = 0.5;
    const ev: string[] = [];
    if (deadline) {
      const left = days(now, deadline);
      ev.push(`${Math.max(0, Math.floor(left))} days until deadline; ~${prep} needed`);
      if (left < 0) r = 0;
      else if (left < prep) {
        r = 0;
        gates.push({ code: "cannot_meet_deadline", severity: left < prep / 2 ? "block" : "warn", message: `Only ${Math.floor(left)} days left; about ${prep} needed to prepare a compliant response.` });
      } else r = left >= prep * 2 ? 1 : 0.6;
    }
    push("deadline", r, "Full points at ≥2× required preparation time.", ev, deadline ? [] : ["Response deadline"], asm);
  }

  // ---- 8. Payment terms
  {
    const t = opp.financial.buyerPaymentTermsDays;
    const r = t <= 30 ? 1 : t <= 45 ? 0.75 : t <= 60 ? 0.5 : t <= 90 ? 0.2 : 0;
    const asm = opp.buyerType === "federal" || opp.buyerType === "defense" ? ["Prompt Payment Act baseline of 30 days assumed unless solicitation states otherwise"] : [];
    push("payment", r, "Shorter payment terms reduce financing need.", [`Buyer pays in ~${t} days after invoice`], [], asm);
  }

  // ---- 9. Buyer reliability & repeat potential
  {
    const base = { federal: 0.75, defense: 0.75, state: 0.65, municipal: 0.6, corporate: 0.5, international: 0.4 }[opp.buyerType];
    const repeat = opp.signals.buyerRepeatAwards ?? 0;
    let r = base + Math.min(0.25, repeat * 0.05);
    if (opp.signals.buyerPaysReliably === false) r -= 0.3;
    const ev = [`${opp.buyerType} buyer`, repeat ? `${repeat} historical awards in category` : "No award history loaded"];
    push("buyer", r, "Public buyers pay reliably; repeat purchasing adds points.", ev, repeat ? [] : ["Historical purchasing (run Award Intelligence)"], []);
  }

  // ---- Documents gate
  if (opp.verificationClass === "verified_open" && opp.documents.length === 0 && !opp.sourceUrl)
    gates.push({ code: "missing_documents", severity: "warn", message: "No solicitation documents or source link stored." });

  const total = Math.round(comps.reduce((a, c) => a + c.points, 0) * 10) / 10;
  const { tier, label } = tierFor(total);

  // ---- Evidence confidence (separate from score)
  let conf = 0;
  if (opp.verificationClass === "verified_open") conf += 30;
  else if (opp.verificationClass === "supplier_registration") conf += 15;
  if (opp.sourceUrl) conf += 10;
  if (opp.documents.length) conf += 10;
  if (opp.requirements.length) conf += 15;
  if (opp.financial.supplierQuoteVerified) conf += 15;
  if (opp.naics) conf += 5;
  if (opp.signals.competition !== "unknown") conf += 5;
  if (opp.lastVerifiedAt && days(new Date(opp.lastVerifiedAt), now) <= 3) conf += 10;
  else if (opp.lastVerifiedAt && days(new Date(opp.lastVerifiedAt), now) <= 14) conf += 5;
  if (opp.isSample) conf = Math.min(conf, 20);
  conf = Math.min(100, conf);
  const confidenceLabel = conf >= 70 ? "High" : conf >= 40 ? "Medium" : "Low";

  const blocking = gates.filter((g) => g.severity === "block");
  const actionable = blocking.length === 0 && eligibility !== "ineligible" && opp.verificationClass === "verified_open";
  let recommendation: string;
  if (blocking.length) recommendation = `Do not pursue: ${blocking[0].message}`;
  else if (opp.verificationClass === "supplier_registration") recommendation = "Register as a supplier; monitor for actual solicitations.";
  else if (opp.verificationClass === "predicted") recommendation = "Monitor: predicted opportunity. Prepare capability positioning.";
  else if (opp.verificationClass === "prospect_lead") recommendation = "Verify on the buyer's official procurement source before investing effort.";
  else if (tier === "S" || tier === "A") recommendation = eligibility === "eligible" ? "Pursue: start bid/no-bid review and request supplier quotes." : "High priority: close eligibility gaps, then bid/no-bid.";
  else if (tier === "B") recommendation = "Attractive: request quotations and validate assumptions.";
  else if (tier === "C") recommendation = "Investigate: fill missing information before deciding.";
  else recommendation = "Low priority: no action unless capacity is idle.";

  return {
    total,
    tier,
    tierLabel: label,
    components: comps,
    gates,
    eligibility,
    confidence: conf,
    confidenceLabel,
    actionable,
    recommendation,
    scoredAt: now.toISOString(),
    lastVerifiedAt: opp.lastVerifiedAt,
    financial: fin,
  };
}
