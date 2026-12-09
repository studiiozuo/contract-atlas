/**
 * PixelSpun opportunity score (0–100). Transparent and additive: every point has a
 * written reason. Unknown information scores 0 and is listed as "missing", never as a
 * negative. Scores are computed at display time only and are never stored.
 */
import type { Business, PipelineStage, WebsiteCheck } from "./types";
import { metersToMiles } from "./geo";

export type Campaign = {
  id: string;
  name: string;
  categoryIds: string[];
  radiusMiles: number | null;
  requireNoWebsite: boolean;
  requirePhone: boolean;
  minRating: number;
  notes: string;
  createdAt: string;
};

export type ScoreFactor = { label: string; points: number; kind: "positive" | "negative" | "info" };
export type Score = { score: number; tier: Tier; factors: ScoreFactor[]; missing: string[]; capped?: string };
export type Tier = "high" | "medium" | "research" | "low";

export const TIERS: Record<Tier, { label: string; range: string; color: string }> = {
  high: { label: "High priority", range: "80–100", color: "#22C55E" },
  medium: { label: "Medium priority", range: "60–79", color: "#38BDF8" },
  research: { label: "Research required", range: "40–59", color: "#F59E0B" },
  low: { label: "Low priority", range: "0–39", color: "#64748B" },
};

export const tierOf = (s: number): Tier => (s >= 80 ? "high" : s >= 60 ? "medium" : s >= 40 ? "research" : "low");

export type ManualAssessment = { delta: number; reason: string };

export function scoreBusiness(
  b: Business,
  opts: { check?: WebsiteCheck; stage?: PipelineStage; campaign?: Campaign | null; manual?: ManualAssessment } = {},
): Score {
  const factors: ScoreFactor[] = [{ label: "Baseline", points: 40, kind: "info" }];
  const missing: string[] = [];
  let capped: string | undefined;

  // Website listing (Google) + independent check
  if (b.websiteState === "not_listed") {
    factors.push({ label: "No website listed on Google (not confirmed absent)", points: 25, kind: "positive" });
  } else if (b.websiteState === "listed") {
    const c = opts.check;
    if (!c) {
      missing.push("Website quality not checked yet");
    } else if (!c.reachable) {
      factors.push({ label: `Listed website did not load (${c.error ?? c.status ?? "error"})`, points: 20, kind: "positive" });
    } else {
      let pts = 0;
      if (!c.https) {
        pts += 8;
        factors.push({ label: "Website not served over HTTPS", points: 8, kind: "positive" });
      }
      if (c.hasViewport === false) {
        pts += 8;
        factors.push({ label: "No mobile viewport tag (likely not mobile-friendly)", points: 8, kind: "positive" });
      }
      if (c.copyrightYear && c.copyrightYear <= new Date().getFullYear() - 3) {
        pts += 6;
        factors.push({ label: `Footer copyright ${c.copyrightYear} (possibly stale)`, points: 6, kind: "positive" });
      }
      if ((c.responseMs ?? 0) > 3000) {
        pts += 4;
        factors.push({ label: "Slow first response (>3 s)", points: 4, kind: "positive" });
      }
      if (pts === 0) factors.push({ label: "Listed website loads with HTTPS and mobile tag", points: -15, kind: "negative" });
    }
  } else {
    missing.push("Website field not retrieved");
  }

  // Contactability
  if (b.phoneState === "listed") factors.push({ label: "Public phone number listed", points: 10, kind: "positive" });
  else if (b.phoneState === "not_requested") missing.push("Phone not retrieved");
  else missing.push("No public phone listed");

  // Operating status
  if (b.status === "OPERATIONAL") factors.push({ label: "Operational", points: 5, kind: "positive" });
  else if (b.status === "UNKNOWN") missing.push("Operating status unknown");

  // Established business
  if (b.rating != null && b.userRatingCount != null) {
    if (b.rating >= 4 && b.userRatingCount >= 20) factors.push({ label: `Established: ${b.rating}★ from ${b.userRatingCount} reviews`, points: 5, kind: "positive" });
  } else missing.push("Rating not available");

  // Campaign fit
  const camp = opts.campaign;
  if (camp) {
    if (camp.categoryIds.length) {
      if (b.categoryId && camp.categoryIds.includes(b.categoryId)) factors.push({ label: `Industry matches "${camp.name}"`, points: 10, kind: "positive" });
      else factors.push({ label: `Industry outside "${camp.name}" targets`, points: -10, kind: "negative" });
    }
    if (camp.radiusMiles && b.distanceM != null) {
      if (metersToMiles(b.distanceM) <= camp.radiusMiles) factors.push({ label: `Within ${camp.radiusMiles} mi campaign area`, points: 5, kind: "positive" });
      else factors.push({ label: "Outside campaign area", points: -10, kind: "negative" });
    }
    if (camp.requirePhone && b.phoneState === "not_listed") factors.push({ label: "Campaign requires a public phone", points: -15, kind: "negative" });
    if (camp.minRating && b.rating != null && b.rating < camp.minRating) factors.push({ label: `Below campaign minimum ${camp.minRating}★`, points: -10, kind: "negative" });
    if (camp.requireNoWebsite && b.websiteState === "listed") factors.push({ label: "Campaign targets businesses without a listed website", points: -15, kind: "negative" });
  }

  // Contact history (user's own pipeline)
  if (opts.stage === "contacted" || opts.stage === "proposal_sent") factors.push({ label: "Already contacted — follow up, don't re-prospect", points: -10, kind: "info" });
  if (opts.stage === "interested") factors.push({ label: "Marked interested", points: 10, kind: "positive" });

  if (opts.manual && opts.manual.delta) {
    factors.push({ label: `Your assessment: ${opts.manual.reason || "manual adjustment"}`, points: opts.manual.delta, kind: opts.manual.delta > 0 ? "positive" : "negative" });
  }

  let score = factors.reduce((s, f) => s + f.points, 0);
  if (b.status === "CLOSED_PERMANENTLY") {
    capped = "Permanently closed — capped at 5";
    score = Math.min(score, 5);
  } else if (b.status === "CLOSED_TEMPORARILY") {
    capped = "Temporarily closed — capped at 35";
    score = Math.min(score, 35);
  }
  if (opts.stage === "not_interested" || opts.stage === "closed") {
    capped = opts.stage === "closed" ? "Deal closed" : "Marked not interested — capped at 10";
    score = Math.min(score, 10);
  }
  score = Math.max(0, Math.min(100, Math.round(score)));
  return { score, tier: tierOf(score), factors, missing, capped };
}
