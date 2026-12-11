import { notFound } from "next/navigation";
import { db } from "@/lib/db/store";
import { plain, requireSession, uuidOr404 } from "@/lib/page";
import { CampaignDetail } from "@/components/radar/campaign-detail";

export const metadata = { title: "Campaign" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const s = await requireSession();
  const id = uuidOr404((await params).id);
  const store = db();
  const campaign = await store.get("campaigns", s.orgId, id);
  if (!campaign) notFound();
  const [rules, sources, approvals, tasks] = await Promise.all([
    store.list("campaign_rules", s.orgId, { campaign_id: id }, { orderBy: "created_at" }),
    store.list("source_assets", s.orgId, { campaign_id: id }, { orderBy: "created_at", desc: true }),
    store.list("approval_requests", s.orgId, { kind: "compliance_review", subject_id: id }, { orderBy: "created_at", desc: true }),
    store.list("agent_tasks", s.orgId, { campaign_id: id, task_type: ["campaign.parse_terms", "campaign.qualify", "campaign.compliance"] }, { orderBy: "created_at", desc: true, limit: 6 }),
  ]);
  return (
    <CampaignDetail
      campaign={plain(campaign)}
      rules={plain(rules)}
      sources={plain(sources)}
      pendingApprovalId={approvals.find((a) => a.status === "pending")?.id ?? null}
      humanApproved={approvals.some((a) => a.status === "approved")}
      checks={plain(tasks).map((t) => ({ id: t.id, type: t.task_type, status: t.status, error: t.error }))}
      canEdit={s.role !== "viewer"}
    />
  );
}
