import { db } from "@/lib/db";
import type { Activity } from "@/lib/types";

export const dynamic = "force-dynamic";

/** Cheap change token for live dashboards: id of the newest activity entry. */
export async function GET() {
  const rows = await db.list<Activity>("activity_log");
  let latest = "";
  for (const r of rows) if (r.id > latest) latest = r.id;
  return Response.json({ version: latest, count: rows.length }, { headers: { "Cache-Control": "no-store" } });
}
