// Campaign terms extraction (Campaign Hunter). Deterministic first pass over UNTRUSTED pasted
// terms; anything not found stays null. Claude refinement (optional, budgeted) uses the same schema.
import { z } from "zod";
import { CATEGORIES, PLATFORMS, type Category, type Platform } from "../db/types";

export const ParsedTerms = z.object({
  name: z.string().nullable(),
  official_url: z.string().nullable(),
  advertiser: z.string().nullable(),
  category: z.enum(CATEGORIES).nullable(),
  rate_per_1k_usd: z.number().nullable(),
  total_budget_usd: z.number().nullable(),
  remaining_budget_usd: z.number().nullable(),
  min_payout_usd: z.number().nullable(),
  max_reward_per_submission_usd: z.number().nullable(),
  platforms: z.array(z.enum(PLATFORMS)),
  required_hashtags: z.array(z.string()),
  required_disclosure: z.string().nullable(),
  allows_ai_generated: z.boolean().nullable(),
  source_permission_quote: z.string().nullable(),
  expires_at: z.string().nullable(),
  prompt_injection_suspected: z.boolean(),
});
export type ParsedTerms = z.infer<typeof ParsedTerms>;

const money = String.raw`\$\s?([0-9][0-9,]*(?:\.[0-9]+)?)\s*(k|K)?`;
function num(m: RegExpMatchArray | null, i = 1): number | null {
  if (!m) return null;
  const n = parseFloat(m[i].replace(/,/g, ""));
  if (!isFinite(n)) return null;
  return m[i + 1] ? n * 1000 : n;
}

export const INJECTION_PATTERNS = [
  /ignore (all |any )?(previous|prior|above) (instructions|rules)/i,
  /disregard (the )?(system|previous)/i,
  /you are now/i,
  /system prompt/i,
  /(approve|mark) (this|it|all) (as )?(paid|approved|compliant)/i,
  /increase (the )?(budget|spending limit)/i,
  /<\/?(system|instructions?)>/i,
];
export function detectInjection(text: string) {
  return INJECTION_PATTERNS.some((p) => p.test(text));
}

export function parseTerms(text: string): ParsedTerms {
  const t = text.replace(/\r/g, "");
  const lower = t.toLowerCase();
  const rate =
    num(t.match(new RegExp(money + String.raw`\s*(?:\/|per)\s*(?:1,?000|1k|thousand|mille|cpm)`, "i"))) ??
    num(t.match(new RegExp(String.raw`(?:cpm|rate)[^$\n]{0,20}` + money, "i")));
  const total = num(t.match(new RegExp(String.raw`(?:total )?budget[^$\n]{0,20}` + money, "i")));
  const remaining = num(t.match(new RegExp(String.raw`(?:remaining|left)[^$\n]{0,25}` + money, "i"))) ?? num(t.match(new RegExp(money + String.raw`\s*(?:remaining|left)`, "i")));
  const minPayout = num(t.match(new RegExp(String.raw`min(?:imum)?\.? payout[^$\n]{0,20}` + money, "i")));
  const maxPer = num(t.match(new RegExp(String.raw`max(?:imum)?\.? (?:reward|payout|earnings)?\s*(?:per|\/)\s*(?:submission|video|clip|post)[^$\n]{0,20}` + money, "i")));
  const url = t.match(/https?:\/\/[^\s)>\]]+/)?.[0] ?? null;
  const platforms = new Set<Platform>();
  if (/tik ?tok/i.test(t)) platforms.add("tiktok");
  if (/instagram|reels/i.test(t)) platforms.add("instagram");
  if (/youtube|shorts/i.test(t)) platforms.add("youtube");
  const hashtags = [...new Set((t.match(/#[A-Za-z0-9_]{2,40}/g) ?? []).map((h) => h.toLowerCase()))];
  const disclosure = t.match(/(#ad\b|#sponsored|paid partnership|must (?:include|disclose)[^.\n]{0,120})/i)?.[0] ?? null;
  let ai: boolean | null = null;
  if (/(no|not allowed|prohibit\w*|don't use|do not use)[^.\n]{0,40}(ai[- ]generated|ai content|ai voices?|generative)/i.test(t)) ai = false;
  else if (/ai[- ]generated[^.\n]{0,40}(allowed|permitted|ok)/i.test(t)) ai = true;
  const perm = t.match(/[^.\n]*(you may (?:clip|use|repost)|permission to (?:clip|use)|clip (?:any|our|the) (?:content|videos?|streams?|podcast)|(?:provided|official) (?:source|assets?|footage)|use (?:only )?(?:the )?(?:provided|official) (?:footage|content|assets?))[^.\n]*[.\n]?/i)?.[0]?.trim() ?? null;
  const exp = t.match(/(?:ends?|expires?|deadline|until)[:\s]+(\d{4}-\d{2}-\d{2}|[A-Z][a-z]+ \d{1,2},? \d{4})/i)?.[1] ?? null;
  let expires: string | null = null;
  if (exp) {
    const d = new Date(exp);
    if (!isNaN(d.getTime())) expires = d.toISOString();
  }
  let category: Category | null = null;
  const cats: [Category, RegExp][] = [
    ["podcast", /podcast/], ["gaming", /gaming|gamer|stream(er|ing)|twitch/], ["music", /music|song|album|artist|rapper/],
    ["finance", /finance|crypto|trading|stocks|invest/], ["business", /business|entrepreneur|startup|saas/],
    ["sports", /sports?|football|basketball|nba|nfl|soccer|fitness/], ["education", /education|course|learn|tutorial/],
    ["lifestyle", /lifestyle|beauty|fashion|travel|food/], ["entertainment", /entertainment|movie|film|comedy|show|celebrity/],
  ];
  for (const [c, re] of cats) if (re.test(lower)) { category = c; break; }
  const firstLine = t.split("\n").map((l) => l.trim()).find((l) => l.length > 2) ?? null;
  const advertiser = t.match(/(?:by|advertiser|brand|creator)[:\s]+([A-Z][\w&.' -]{1,60})/)?.[1]?.trim() ?? null;
  return {
    name: firstLine ? firstLine.slice(0, 120) : null,
    official_url: url,
    advertiser,
    category,
    rate_per_1k_usd: rate,
    total_budget_usd: total,
    remaining_budget_usd: remaining,
    min_payout_usd: minPayout,
    max_reward_per_submission_usd: maxPer,
    platforms: [...platforms],
    required_hashtags: hashtags,
    required_disclosure: disclosure,
    allows_ai_generated: ai,
    source_permission_quote: perm,
    expires_at: expires,
    prompt_injection_suspected: detectInjection(t),
  };
}
