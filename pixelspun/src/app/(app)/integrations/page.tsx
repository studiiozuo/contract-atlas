import { listIntegrations } from "@/lib/integrations";
import { plain, requireSession } from "@/lib/page";
import { IntegrationHub } from "@/components/integrations/integration-hub";

export const metadata = { title: "Integration Hub" };

export default async function Page() {
  const s = await requireSession();
  return <IntegrationHub items={plain(await listIntegrations(s.orgId))} isAdmin={s.role === "admin" || s.role === "owner"} />;
}
