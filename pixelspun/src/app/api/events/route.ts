import { db } from "@/lib/db/store";
import { route } from "@/lib/http";

// Real-time event log (polled). Supabase Realtime can replace polling when configured.
export const GET = route("viewer", async (req, s) => {
  const u = new URL(req.url);
  const since = u.searchParams.get("since");
  const limit = Math.min(200, Number(u.searchParams.get("limit") ?? 50) || 50);
  const events = await db().list("agent_events", s.orgId, {}, { orderBy: "created_at", desc: true, limit, ...(since && !isNaN(Date.parse(since)) ? { gte: ["created_at", new Date(Date.parse(since) + 1).toISOString()] as [string, string] } : {}) });
  return { events };
});
