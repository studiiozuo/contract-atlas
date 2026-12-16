import { z } from "zod";

// Shapes of the Json columns, shared by the MCP server, agents and dashboard.

export const COMPANY_STATUSES = [
  "new", "researched", "qualified", "contacted", "replied", "won", "lost", "disqualified",
] as const;
export const MESSAGE_TYPES = ["initial", "followup1", "followup2"] as const;
export const MESSAGE_STATUSES = ["draft", "approved", "rejected", "sent", "bounced", "replied"] as const;

export const VideoEmbed = z.object({
  provider: z.enum(["youtube", "vimeo", "wistia", "html5", "other"]),
  url: z.string(),
});
export type VideoEmbed = z.infer<typeof VideoEmbed>;

export const TriggerEvent = z.object({
  type: z.enum(["product_launch", "funding", "hiring_marketers", "rebrand", "expansion", "other"]),
  detail: z.string(),
  source: z.string().optional(),
  date: z.string().optional(),
});
export type TriggerEvent = z.infer<typeof TriggerEvent>;

export const SocialPresence = z.record(z.string(), z.string());

export const ScoreComponent = z.object({ points: z.number(), max: z.number(), note: z.string().optional() });
export const ScoreBreakdown = z.object({
  industryFit: ScoreComponent,
  videoGap: ScoreComponent,
  budgetSignals: ScoreComponent,
  triggers: ScoreComponent,
  contactFound: ScoreComponent,
});
export type ScoreBreakdown = z.infer<typeof ScoreBreakdown>;

export const Icp = z.object({
  industries: z.array(z.string()),
  sizes: z.array(z.string()),
  locations: z.array(z.string()),
  notes: z.string(),
});
export type Icp = z.infer<typeof Icp>;

export const Offer = z.object({
  services: z.array(z.string()),
  priceMin: z.number(),
  priceMax: z.number(),
  currency: z.string(),
  pitch: z.string(),
});
export type Offer = z.infer<typeof Offer>;

export const SendSpacing = z.object({ min: z.number().int().positive(), max: z.number().int().positive() });

export function isValidTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

const HHMM = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use 24-hour HH:MM");
/** Hours in which email may go out, in the sender's time zone. Days: 0 = Sunday … 6 = Saturday. */
export const SendWindow = z.object({
  enabled: z.boolean(),
  days: z.array(z.number().int().min(0).max(6)).max(7),
  start: HHMM,
  end: HHMM,
  timeZone: z.string().refine(isValidTimeZone, "Unknown time zone"),
}).refine((w) => !w.enabled || (w.days.length > 0 && w.start < w.end), {
  message: "Pick at least one day, and a start time before the end time",
});
export type SendWindow = z.infer<typeof SendWindow>;

/** Normalize a URL or bare domain to "example.com" (lowercase, no scheme, no www, no path). */
export function normalizeDomain(input: string): string | null {
  const s = input.trim().toLowerCase();
  if (!s) return null;
  try {
    const host = new URL(s.includes("://") ? s : `https://${s}`).hostname;
    const d = host.replace(/^www\./, "").replace(/\.$/, "");
    return d.includes(".") ? d : null;
  } catch {
    return null;
  }
}

const ROLE_LOCALPARTS = new Set([
  "info", "hello", "contact", "marketing", "sales", "team", "office", "admin", "press",
  "media", "partnerships", "business", "enquiries", "inquiries", "studio", "support",
]);
/** True for shared role inboxes such as info@ or marketing@. */
export function isRoleAddress(email: string): boolean {
  const local = email.split("@")[0]?.toLowerCase() ?? "";
  return ROLE_LOCALPARTS.has(local);
}

const FREE_MAIL = new Set([
  "gmail.com", "googlemail.com", "yahoo.com", "ymail.com", "hotmail.com", "outlook.com", "live.com",
  "msn.com", "aol.com", "icloud.com", "me.com", "mac.com", "proton.me", "protonmail.com", "gmx.com",
  "gmx.net", "mail.com", "zoho.com", "yandex.com", "hey.com", "fastmail.com",
]);
/** Consumer mailbox providers. Outreach goes to business addresses only. */
export function isFreeMailDomain(domain: string): boolean {
  return FREE_MAIL.has(domain.toLowerCase());
}

export const MAX_INITIAL_WORDS = 90;
/**
 * Words in the pitch itself: everything before the sign-off, ignoring {{placeholders}}.
 * The sign-off starts at the first line containing {{senderName}}.
 */
export function pitchWordCount(body: string): number {
  const pitch = body.split(/^.*\{\{senderName\}\}.*$/m)[0] ?? body;
  return pitch.replace(/\{\{\w+\}\}/g, "").split(/\s+/).filter(Boolean).length;
}

/** Placeholders every outreach body must contain (filled in at send time). */
export const REQUIRED_PLACEHOLDERS = ["{{senderName}}", "{{postalAddress}}", "{{unsubscribeUrl}}"] as const;

/** Every placeholder the sender knows how to fill. */
export const KNOWN_PLACEHOLDERS = ["senderName", "studioName", "postalAddress", "unsubscribeUrl", "portfolioUrl"] as const;

export type DraftProblem = { code: "missing_placeholders" | "unknown_placeholders" | "too_long" | "empty"; message: string };

/** Rules every outreach email must meet, whether written by the copywriter or edited by hand. */
export function draftProblems(type: (typeof MESSAGE_TYPES)[number], subject: string, body: string): DraftProblem[] {
  const out: DraftProblem[] = [];
  if (!subject.trim() || !body.trim()) out.push({ code: "empty", message: "Subject and body can't be empty" });
  const missing: string[] = REQUIRED_PLACEHOLDERS.filter((p) => !body.includes(p));
  if (type === "initial" && !body.includes("{{portfolioUrl}}")) missing.push("{{portfolioUrl}}");
  if (missing.length) out.push({ code: "missing_placeholders", message: `Body is missing required placeholders: ${missing.join(", ")}` });
  const unknown = [...new Set([...`${subject}\n${body}`.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]!))]
    .filter((p) => !(KNOWN_PLACEHOLDERS as readonly string[]).includes(p));
  if (unknown.length) out.push({ code: "unknown_placeholders", message: `Unknown placeholders: ${unknown.map((u) => `{{${u}}}`).join(", ")}` });
  const words = pitchWordCount(body);
  if (words > MAX_INITIAL_WORDS) out.push({ code: "too_long", message: `Pitch is ${words} words; the limit is ${MAX_INITIAL_WORDS}` });
  return out;
}
