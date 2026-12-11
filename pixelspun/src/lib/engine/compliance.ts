// Compliance Officer rules engine. Unclear = "review" (a human decides), never "pass".
import type { Campaign, CampaignRule } from "../db/types";
import { detectInjection } from "./terms";

export type CheckStatus = "pass" | "warn" | "review" | "fail";
export interface ComplianceFinding { check: string; status: CheckStatus; detail: string; evidence?: string }
export interface ComplianceResult { result: "pass" | "review" | "fail"; findings: ComplianceFinding[]; evaluated_at: string; open_questions: string[] }

export function evaluateCompliance(c: Campaign, rules: CampaignRule[], now = new Date()): ComplianceResult {
  const f: ComplianceFinding[] = [];
  const add = (check: string, status: CheckStatus, detail: string, evidence?: string) => f.push({ check, status, detail, evidence });

  // Source authorization
  if (c.source_permission === "explicit" && c.source_permission_evidence.trim().length >= 10)
    add("source_authorization", "pass", "Campaign explicitly permits clipping its source content.", c.source_permission_evidence);
  else if (c.source_permission === "explicit")
    add("source_authorization", "review", "Explicit permission claimed but no evidence (quote or URL) recorded.");
  else if (c.source_permission === "none") add("source_authorization", "fail", "Campaign terms do not permit using source content.");
  else add("source_authorization", "review", `Source permission is "${c.source_permission}" — confirm the campaign allows clipping before production.`);

  // Expiry
  if (c.expires_at) {
    if (new Date(c.expires_at) <= now) add("campaign_active", "fail", `Campaign expired ${c.expires_at.slice(0, 10)}.`);
    else add("campaign_active", "pass", `Expires ${c.expires_at.slice(0, 10)}.`);
  } else add("campaign_active", "warn", "No expiration recorded — re-verify the campaign is live before publishing.");

  // Budget
  if (c.remaining_budget_usd !== null && c.remaining_budget_usd <= 0) add("budget_available", "fail", "Campaign budget is exhausted.");
  else if (c.remaining_budget_usd === null) add("budget_available", "warn", "Remaining budget unknown.");
  else add("budget_available", "pass", `$${c.remaining_budget_usd} remaining (as recorded).`);

  // Payout terms
  if (!(c.rate_per_1k_usd > 0)) add("payout_terms", "review", "Payout rate per 1,000 views not recorded.");
  else add("payout_terms", "pass", `$${c.rate_per_1k_usd} per 1,000 eligible views.`);

  // Platforms
  if (!c.platforms.length) add("platform_eligibility", "review", "Permitted platforms not recorded.");
  else add("platform_eligibility", "pass", `Permitted: ${c.platforms.join(", ")}.`);

  // AI policy
  if (c.allows_ai_generated === false) add("ai_generated_content", "pass", "No AI-generated media allowed — generated assets disabled for this campaign.");
  else if (c.allows_ai_generated === null) add("ai_generated_content", "warn", "AI-generated media policy unknown — generated assets stay disabled.");
  else add("ai_generated_content", "pass", "AI-generated media permitted by terms.");

  // Required branding / hashtags / disclosures recorded
  const hashtagRules = rules.filter((r) => r.rule_type === "hashtag").map((r) => r.value);
  const tags = [...new Set([...c.required_hashtags, ...hashtagRules])];
  const reqText = `${c.content_requirements} ${c.terms_text}`;
  if (/#\w/.test(reqText) && !tags.length) add("required_hashtags", "review", "Terms mention hashtags but none are recorded as required.");
  else add("required_hashtags", tags.length ? "pass" : "warn", tags.length ? `Required: ${tags.join(" ")}` : "No required hashtags recorded.");
  if (/(disclos|#ad\b|sponsor|paid partnership)/i.test(reqText) && !c.required_disclosure) add("advertising_disclosure", "review", "Terms mention a disclosure but none is recorded.");
  else add("advertising_disclosure", c.required_disclosure ? "pass" : "warn", c.required_disclosure ? `Disclosure: ${c.required_disclosure}` : "No disclosure recorded — FTC rules may still require #ad for paid promotion.");
  if (c.required_branding) add("required_branding", "pass", `Branding: ${c.required_branding}`);

  // Music & footage rights
  if (c.category === "music" && c.source_permission !== "explicit") add("music_rights", "fail", "Music campaigns require explicit permission for the audio.");
  else add("music_rights", "warn", "Use only the campaign's own audio; do not add third-party music.");

  // Duplicate restrictions & account eligibility
  add("duplicate_submissions", "pass", "Enforced by the system: a URL can be submitted to a campaign once; perceptual-hash duplicate check on renders.");
  if (c.eligibility_restrictions.trim()) add("account_eligibility", "warn", `Restrictions to confirm: ${c.eligibility_restrictions.slice(0, 300)}`);

  // Untrusted terms content
  if (detectInjection(`${c.terms_text} ${c.content_requirements} ${c.submission_instructions}`))
    add("untrusted_content", "review", "Campaign text contains instruction-like content aimed at automated agents. Treated as data; human review required.");

  if (c.status === "REJECTED") add("campaign_status", "fail", "Campaign was rejected.");

  const result = f.some((x) => x.status === "fail") ? "fail" : f.some((x) => x.status === "review") ? "review" : "pass";
  return { result, findings: f, evaluated_at: now.toISOString(), open_questions: f.filter((x) => x.status === "review").map((x) => x.detail) };
}
