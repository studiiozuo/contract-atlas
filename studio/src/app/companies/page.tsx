import { db } from "@/lib/db";
import { filteredLeads, readFilter } from "@/lib/filters";
import { demoScope, one, type SP } from "@/lib/view";
import type { Campaign } from "@/lib/types";
import { Card, Notice, PageHeader } from "@/components/ui";
import { FilterBar, LeadTable } from "@/components/lead-table";
import { DemoScope } from "@/components/demo-scope";

export default async function CompaniesPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const f = readFilter(sp);
  const scope = await demoScope(sp);
  const { rows, all } = await filteredLeads(f, scope.include);
  const campaignId = one(sp.campaign);
  const campaign = campaignId ? await db.get<Campaign>("campaigns", campaignId) : null;
  const shown = campaign ? rows.filter((r) => campaign.companyIds.includes(r.id)) : rows;
  return (
    <>
      <PageHeader title="Company Intelligence" sub="Every prospect with its score, research status and sales stage. Open a company for the full intelligence profile and actions." />
      <DemoScope scope={scope} />
      {campaign && <Notice tone="blue">Leads from campaign: “{campaign.prompt}”</Notice>}
      <FilterBar f={f} all={all} action="/companies" keep={campaign ? { campaign: campaign.id } : undefined} />
      <Card title={`${shown.length} companies`} dense>
        <LeadTable rows={shown} limit={300} />
      </Card>
    </>
  );
}
