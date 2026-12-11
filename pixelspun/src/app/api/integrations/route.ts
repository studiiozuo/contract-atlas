import { route } from "@/lib/http";
import { listIntegrations } from "@/lib/integrations";

export const GET = route("viewer", async (_req, s) => ({ integrations: await listIntegrations(s.orgId) }));
