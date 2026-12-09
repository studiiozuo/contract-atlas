import { z } from "zod";
import { CATEGORIES } from "../categories";
import { RADIUS_OPTIONS_MI } from "../geo";

export const CATEGORY_IDS = CATEGORIES.map((c) => c.id) as [string, ...string[]];

/** Structured plan produced by COMMANDER. Every field is validated before execution. */
export const PlanSchema = z.object({
  intent: z.enum(["search", "filter", "compare", "campaign", "unknown"]),
  location: z
    .object({
      kind: z.enum(["current", "named", "map_center"]),
      query: z.string().max(120).nullable(),
    })
    .nullable(),
  categoryIds: z.array(z.enum(CATEGORY_IDS)).max(8),
  customKeywords: z.array(z.string().min(2).max(60)).max(4),
  radiusMiles: z.number().min(0.5).max(30).nullable(),
  filters: z.object({
    website: z.enum(["listed", "not_listed"]).nullable(),
    phone: z.enum(["listed", "not_listed"]).nullable(),
    minRating: z.number().min(0).max(5).nullable(),
    minReviews: z.number().int().min(0).max(100000).nullable(),
    openNow: z.boolean().nullable(),
  }),
  campaignName: z.string().max(80).nullable(),
  explanation: z.string().max(400),
});

export type Plan = z.infer<typeof PlanSchema>;

export const snapRadius = (mi: number) =>
  RADIUS_OPTIONS_MI.reduce((best, r) => (Math.abs(r - mi) < Math.abs(best - mi) ? r : best), RADIUS_OPTIONS_MI[0] as number);
