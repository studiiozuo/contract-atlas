import { route } from "@/lib/http";
import { commandCenter } from "@/lib/metrics";

export const GET = route("viewer", async (_req, s) => commandCenter(s.orgId));
