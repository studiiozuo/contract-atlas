import { db } from "@/lib/db";
import type { CompanyProfile, Opportunity } from "@/lib/types";
import { getActiveProfile, getScoringProfile, getSettings } from "@/lib/services";
import { PageHeader } from "@/components/ui";
import { SettingsClient } from "@/components/settings-client";

export const dynamic = "force-dynamic";

export default async function Settings() {
  const profile = await getActiveProfile();
  const [all, scoring, settings, opps] = await Promise.all([db.list<CompanyProfile>("company_profiles"), getScoringProfile(profile), getSettings(), db.list<Opportunity>("opportunities")]);
  return (
    <div>
      <PageHeader title="Settings & Founder Profile" sub="Your company profile drives eligibility gates and scoring. Only mark a credential verified when you hold current documentation for it." />
      <SettingsClient profile={profile} profiles={all.map((p) => ({ id: p.id, name: p.name }))} scoring={scoring} budget={settings.aiMonthlyBudgetUsd} hasSample={opps.some((o) => o.isSample)} />
    </div>
  );
}
