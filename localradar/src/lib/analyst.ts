/**
 * ANALYST research input/output schemas and the rule-based (no-AI) summary.
 * Shared by the /api/analyst route and the static demo build.
 */
import { z } from "zod";

export const AnalystInput = z.object({
  name: z.string().max(200),
  category: z.string().max(100).optional(),
  distanceMiles: z.number().optional(),
  rating: z.number().optional(),
  reviews: z.number().optional(),
  website: z.enum(["listed", "not_listed", "not_requested"]),
  phone: z.enum(["listed", "not_listed", "not_requested"]),
  status: z.string().max(40),
  check: z
    .object({ reachable: z.boolean(), https: z.boolean(), hasViewport: z.boolean().optional(), copyrightYear: z.number().optional(), responseMs: z.number().optional() })
    .optional(),
  score: z.number(),
  factors: z.array(z.string().max(200)).max(20),
  missing: z.array(z.string().max(200)).max(20),
  userNotes: z.array(z.string().max(1000)).max(10),
  campaign: z.string().max(200).optional(),
  demo: z.boolean().default(false),
});

export const AnalystOutput = z.object({
  summary: z.string(),
  strengths: z.array(z.string()),
  gaps: z.array(z.string()),
  nextSteps: z.array(z.string()),
});

export function analystRules(b: z.infer<typeof AnalystInput>): z.infer<typeof AnalystOutput> {
  const gaps = [...b.missing];
  const strengths: string[] = [];
  if (b.website === "not_listed") strengths.push("No website is listed on Google — verify by searching the name before assuming none exists.");
  if (b.check && !b.check.hasViewport) strengths.push("Independent check found no mobile viewport tag.");
  if (b.check && !b.check.https) strengths.push("Independent check found the site is not on HTTPS.");
  if (b.phone === "listed") strengths.push("A public phone number is listed for a personal call.");
  if (b.rating && b.reviews) strengths.push(`${b.rating}★ across ${b.reviews} reviews suggests an established customer base.`);
  return {
    summary: `${b.name} scores ${b.score}/100 on the transparent opportunity criteria. ${b.factors.slice(0, 3).join("; ")}.`,
    strengths,
    gaps,
    nextSteps: [
      b.website === "not_listed" ? "Search the business name to confirm whether a website exists elsewhere." : "Review the live website on a phone before reaching out.",
      "Note who you spoke to and when in the notes panel.",
    ],
  };
}
