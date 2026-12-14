import { route, body } from "@/lib/api";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import type { Notification } from "@/lib/types";

export const GET = route(async () => {
  await requireRole("viewer");
  const all = (await db.list<Notification>("notifications")).sort((a, b) => b.at.localeCompare(a.at));
  return { notifications: all.slice(0, 100), unread: all.filter((n) => !n.read).length };
});
export const POST = route(async (req) => {
  await requireRole("viewer");
  const b = await body<{ action: "read" | "read_all"; id?: string }>(req);
  const all = await db.list<Notification>("notifications");
  const target = b.action === "read_all" ? all.filter((n) => !n.read) : all.filter((n) => n.id === b.id);
  await db.upsertMany("notifications", target.map((n) => ({ ...n, read: true })));
  return { ok: true };
});
