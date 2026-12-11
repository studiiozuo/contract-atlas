import { db } from "@/lib/db/store";
import { actorOf, route } from "@/lib/http";
import { recordPayout } from "@/lib/pipeline";

export const GET = route("viewer", async (_req, s) => ({ payouts: await db().list("payouts", s.orgId, {}, { orderBy: "received_at", desc: true }) }));
// Recording received cash is an admin action (it drives revenue + milestones).
export const POST = route("admin", async (req, s) => ({ payout: await recordPayout(s.orgId, actorOf(s), await req.json()) }));
