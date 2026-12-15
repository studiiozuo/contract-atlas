// Input validation for every writable record type (generic records API + forms).
import { z } from "zod";
import { PIPELINE_STAGES } from "./types";

const url = z.string().trim().max(2000).url().refine((u) => /^https?:\/\//i.test(u), "must be http(s)");
const optUrl = z.union([url, z.literal("").transform(() => undefined)]).optional();
/** Media may also be a file uploaded to local storage (served by /api/files). */
const mediaUrl = z.union([url, z.string().regex(/^\/api\/files\/[A-Za-z0-9_.-]+$/), z.literal("").transform(() => undefined)]).optional();
const str = (max = 500) => z.string().trim().max(max);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}/, "use YYYY-MM-DD");
const money = z.coerce.number().min(0).max(100_000_000);

export const RECORD_SCHEMAS = {
  contacts: z.object({
    companyId: str(40), name: str(120).min(2), title: str(120).min(2), email: z.union([z.string().trim().toLowerCase().email(), z.literal("").transform(() => undefined)]).optional(),
    emailSource: optUrl, profileUrl: optUrl, contactPageUrl: optUrl, source: str(2000).min(3), verification: z.enum(["verified", "unverified"]).default("unverified"),
    roleCategory: z.enum(["executive", "marketing", "creative", "music", "agency", "other"]).optional(),
  }),
  funding_events: z.object({
    companyId: str(40), kind: z.enum(["raised", "offering_target", "launch", "accelerator", "hiring"]), round: str(60).optional(), amountUsd: money.optional(),
    announcedOn: z.union([date, z.literal("").transform(() => undefined)]).optional(), sourceUrl: url, confidence: z.enum(["high", "medium", "low"]).default("medium"),
    provenance: z.enum(["verified", "unverified"]).default("verified"), summary: str(500).optional(),
  }),
  buying_signals: z.object({
    companyId: str(40).optional(), kind: z.enum(["rfp", "animation_request", "video_request", "hiring", "campaign", "freelance", "music_video", "education", "other"]),
    classification: z.enum(["confirmed", "speculative"]), title: str(200).min(3), summary: str(1000).default(""), evidence: str(2000).min(3), sourceUrl: url,
  }),
  portfolio_projects: z.object({
    title: str(160).min(2), category: str(80), description: str(2000).default(""), videoUrl: mediaUrl, thumbnailUrl: mediaUrl, externalUrl: optUrl,
    tags: z.array(str(40)).max(30).default([]), industries: z.array(str(80)).max(20).default([]), styles: z.array(str(60)).max(10).default([]),
    kind: z.enum(["demonstration", "commissioned"]), clientName: str(120).optional(),
  }),
  contracts: z.object({ companyId: str(40), proposalId: str(40).optional(), title: str(200).min(2), valueUsd: money, recurringMonthlyUsd: money.optional(), signedOn: date, status: z.enum(["active", "completed", "cancelled"]).default("active") }),
  payments: z.object({ contractId: str(40), companyId: str(40).optional(), amountUsd: money, receivedOn: date, note: str(300).optional() }),
  production_projects: z.object({ contractId: str(40), companyId: str(40).optional(), title: str(200).min(2), episodes: z.coerce.number().int().min(1).max(500), status: z.enum(["planned", "in_production", "review", "delivered"]), dueOn: z.union([date, z.literal("").transform(() => undefined)]).optional(), costUsd: money }),
  operating_expenses: z.object({ category: z.enum(["software", "ai_tools", "infrastructure", "contractor", "advertising", "other"]), description: str(200).min(2), amountUsd: money, incurredOn: date, recurring: z.boolean().optional() }),
  follow_ups: z.object({ companyId: str(40), dueAt: z.string().min(10), note: str(500).min(2), status: z.enum(["scheduled", "done", "cancelled"]).default("scheduled") }),
  suppression_list: z.object({ value: z.string().trim().toLowerCase().min(3).max(320), kind: z.enum(["email", "domain"]), reason: z.enum(["unsubscribed", "declined", "bounced", "manual", "do_not_contact"]).default("manual") }),
  communication_history: z.object({
    companyId: str(40), contactId: str(40).optional(), direction: z.enum(["outbound", "inbound", "note"]), channel: z.enum(["email", "linkedin", "contact_form", "social", "phone", "meeting", "other"]),
    summary: str(2000).min(2), outcome: z.enum(["sent", "responded", "declined", "unsubscribed", "meeting", "bounced", "note"]).optional(),
  }),
  industries: z.object({ name: str(80).min(2), fitWeight: z.coerce.number().min(0).max(1), recurringWeight: z.coerce.number().min(0).max(1), categories: z.array(str(80)).max(12).default([]) }),
} as const;
export type RecordTable = keyof typeof RECORD_SCHEMAS;

export const CompanyCreate = z.object({
  name: str(120).min(2),
  website: str(300).min(4),
  industry: str(80).min(2),
  country: str(80).optional(),
  state: str(40).optional(),
  city: str(80).optional(),
  description: str(1000).optional(),
});
export const CompanyPatch = CompanyCreate.partial().extend({
  stage: z.enum(PIPELINE_STAGES).optional(),
  sizeVerified: str(40).optional(),
  sizeSource: optUrl,
  logoUrl: optUrl,
  notes: str(5000).optional(),
});
