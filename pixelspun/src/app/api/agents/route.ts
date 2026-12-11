import { db } from "@/lib/db/store";
import { route } from "@/lib/http";

export const GET = route("viewer", async (_req, s) => ({ agents: await db().list("agents", s.orgId) }));
