import { plain, requireSession } from "@/lib/page";
import { approvalQueue } from "@/lib/views/approvals";
import { ApprovalBoard } from "@/components/approvals/approval-board";

export const metadata = { title: "Approval Queue" };

export default async function Page() {
  const s = await requireSession();
  return <ApprovalBoard data={plain(await approvalQueue(s.orgId))} canDecide={s.role !== "viewer"} />;
}
