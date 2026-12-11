import { z } from "zod";
import { audit } from "@/lib/audit";
import { ROLE_RANK } from "@/lib/auth/session";
import { getLimits } from "@/lib/budget";
import { db } from "@/lib/db/store";
import { payloadHash, signDecision } from "@/lib/engine/approvals";
import { body, HttpError, route } from "@/lib/http";
import { getSettings, updateSettings } from "@/lib/org";

const Settings = z.object({
  autonomy_mode: z.enum(["manual", "semi_autonomous", "autopilot"]),
  quality_min_score: z.number().int().min(50).max(100),
  viral_auto_render_min: z.number().int().min(0).max(100),
  report_hour_utc: z.number().int().min(0).max(23),
  report_enabled: z.boolean(),
  income_target_usd: z.number().min(0).max(10_000_000),
  estimated_compute_cost_per_render_minute_usd: z.number().min(0).max(10),
}).partial();
const Limits = z.object({
  daily_spend_limit_usd: z.number().min(0).max(100_000),
  paid_services_authorized: z.boolean(),
  daily_render_limit: z.number().int().min(0).max(1000),
  concurrent_jobs: z.number().int().min(1).max(16),
  max_source_seconds: z.number().int().min(60).max(86_400),
  max_daily_tokens: z.number().int().min(0).max(100_000_000),
  max_campaign_exposure_usd: z.number().min(0).max(1_000_000),
  max_storage_bytes: z.number().int().min(100_000_000).max(10_000_000_000_000),
}).partial();
// Changing these can spend money → owner only, recorded as a signed budget authorization.
const SPEND_KEYS = ["daily_spend_limit_usd", "paid_services_authorized", "max_daily_tokens", "max_campaign_exposure_usd"] as const;

export const GET = route("viewer", async (_req, s) => ({ settings: await getSettings(s.orgId), limits: await getLimits(s.orgId), role: s.role }));

export const PATCH = route("admin", async (req, s) => {
  const i = await body(req, z.object({ settings: Settings.optional(), limits: Limits.optional() }));
  const actor = { type: "user" as const, id: s.userId };
  if (i.settings?.autonomy_mode === "autopilot" && ROLE_RANK[s.role] < ROLE_RANK.owner) throw new HttpError(403, "owner_required", "Only the owner can enable autopilot mode");
  const out: Record<string, unknown> = {};
  if (i.settings && Object.keys(i.settings).length) out.settings = await updateSettings(s.orgId, i.settings, actor);
  if (i.limits && Object.keys(i.limits).length) {
    const cur = await getLimits(s.orgId);
    const spendChange = SPEND_KEYS.filter((k) => i.limits![k] !== undefined && i.limits![k] !== cur[k]);
    const raises = spendChange.filter((k) => (k === "paid_services_authorized" ? i.limits![k] === true : (i.limits![k] as number) > (cur[k] as number)));
    if (raises.length && ROLE_RANK[s.role] < ROLE_RANK.owner) throw new HttpError(403, "owner_required", "Only the owner can authorize paid spending or raise spend limits");
    const store = db();
    if (raises.length) {
      const payload = { before: Object.fromEntries(spendChange.map((k) => [k, cur[k]])), after: Object.fromEntries(spendChange.map((k) => [k, i.limits![k]])) };
      const at = new Date().toISOString();
      const a = await store.insert("approval_requests", { org_id: s.orgId, kind: "budget_authorization", subject_table: "budget_limits", subject_id: cur.id, title: "Spending authorization", summary: `Owner authorized: ${raises.join(", ")}`, payload, payload_hash: payloadHash(payload), status: "pending" });
      await store.update("approval_requests", s.orgId, a.id, { status: "approved", decided_by: s.userId, decided_at: at, decision_note: "Authorized in Settings", signature: signDecision(a, "approved", s.userId, at) });
      await audit(s.orgId, actor, "budget.authorize", { table: "approval_requests", id: a.id }, payload);
    }
    out.limits = await store.update("budget_limits", s.orgId, cur.id, i.limits);
    await audit(s.orgId, actor, "budget.update", { table: "budget_limits", id: cur.id }, i.limits);
  }
  return out;
});
