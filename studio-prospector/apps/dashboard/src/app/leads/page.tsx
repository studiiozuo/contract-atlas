import type { Metadata } from "next";
import { COMPANY_STATUSES, type CompanyStatus } from "@sp/db";
import { PageHeader } from "@/components/page-header";
import { RunPipelineButton } from "@/components/run-pipeline";
import { listLeads, runDialogProps } from "@/lib/data";
import { LeadsTable } from "./leads-table";

export const metadata: Metadata = { title: "Leads" };

export default async function LeadsPage({ searchParams }: { searchParams: Promise<{ status?: string; q?: string }> }) {
  const sp = await searchParams;
  const [leads, run] = await Promise.all([listLeads(), runDialogProps()]);
  const status = COMPANY_STATUSES.includes(sp.status as CompanyStatus) ? (sp.status as CompanyStatus) : undefined;
  return (
    <>
      <PageHeader
        title="Leads"
        description={`${leads.length} companies. Select rows for bulk actions.`}
        actions={<RunPipelineButton {...run} />}
      />
      <LeadsTable leads={leads} initialStatus={status} initialQuery={sp.q ?? ""} />
    </>
  );
}
