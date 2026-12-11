import { db } from "@/lib/db/store";
import { plain, requireSession } from "@/lib/page";
import { RadarBoard } from "@/components/radar/radar-board";

export const metadata = { title: "Campaign Radar" };

export default async function Page() {
  const s = await requireSession();
  const store = db();
  const [campaigns, approvals] = await Promise.all([
    store.list("campaigns", s.orgId, {}, { orderBy: "created_at", desc: true }),
    store.list("approval_requests", s.orgId, { kind: "compliance_review" }),
  ]);
  const humanApproved = [...new Set(approvals.filter((a) => a.status === "approved").map((a) => a.subject_id))];
  const pendingReview = Object.fromEntries(approvals.filter((a) => a.status === "pending").map((a) => [a.subject_id, a.id]));
  return <RadarBoard campaigns={plain(campaigns)} humanApproved={humanApproved} pendingReview={pendingReview} canEdit={s.role !== "viewer"} />;
}
