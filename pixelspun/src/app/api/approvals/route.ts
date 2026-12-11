import { db } from "@/lib/db/store";
import { route } from "@/lib/http";

export const GET = route("viewer", async (req, s) => {
  const st = new URL(req.url).searchParams.get("status");
  const where = st && ["pending", "approved", "rejected", "revision_requested", "expired"].includes(st) ? { status: st as "pending" } : {};
  return { approvals: await db().list("approval_requests", s.orgId, where, { orderBy: "created_at", desc: true, limit: 100 }) };
});
