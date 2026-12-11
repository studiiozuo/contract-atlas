import { plain, requireSession } from "@/lib/page";
import { workforceView } from "@/lib/views/agents";
import { Workforce } from "@/components/agents/workforce";

export const metadata = { title: "Agent Workforce" };

export default async function Page() {
  const s = await requireSession();
  const v = await workforceView(s.orgId);
  return <Workforce agents={plain(v.agents)} tasks={plain(v.tasks)} canOperate={s.role !== "viewer"} />;
}
