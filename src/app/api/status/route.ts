import { db } from "@/lib/db";
import { ok } from "@/lib/api";
import { getActiveProfile, getSettings, monthSpend } from "@/lib/services";
import type { Approval, Finding } from "@/lib/types";

export const dynamic = "force-dynamic";
export async function GET() {
  const [settings, profile, spend, approvals, findings] = await Promise.all([getSettings(), getActiveProfile(), monthSpend(), db.list<Approval>("approvals"), db.list<Finding>("findings")]);
  return ok({
    aiSpend: spend,
    aiBudget: settings.aiMonthlyBudgetUsd,
    pendingApprovals: approvals.filter((a) => a.status === "pending").length,
    newFindings: findings.filter((f) => !f.reviewed && Date.now() - new Date(f.at).getTime() < 86_400_000).length,
    profileName: profile.name,
  });
}
