import { route, body, actorOf } from "@/lib/api";
import { HttpError, requireRole, createUser } from "@/lib/auth";
import { db, now } from "@/lib/db";
import type { AppSettings, AuditLog, Role, User } from "@/lib/types";
import { getSettings, saveSettings } from "@/lib/services/settings";
import { audit } from "@/lib/services/events";
import { listGarments } from "@/lib/services/catalog";

export const GET = route(async () => {
  const u = await requireRole("viewer");
  const users = u.role === "owner" ? (await db.list<User>("users")).map(({ passwordHash: _p, ...x }) => x) : [];
  const audits = u.role === "owner" ? (await db.list<AuditLog>("audit_logs")).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 80) : [];
  return { settings: await getSettings(), users, audits, garments: (await listGarments()).map((g) => ({ id: g.id, name: g.name, verified: g.verified })), role: u.role, appUrl: process.env.APP_URL ?? null };
});
export const PUT = route(async (req) => {
  const u = await requireRole("owner");
  const b = await body<Partial<AppSettings>>(req);
  const before = await getSettings();
  const next = await saveSettings(b);
  const changed: string[] = [];
  for (const k of ["permissions", "budgets"] as const) for (const [kk, vv] of Object.entries(next[k])) if ((before[k] as unknown as Record<string, unknown>)[kk] !== vv) changed.push(`${k}.${kk}: ${(before[k] as unknown as Record<string, unknown>)[kk]} → ${vv}`);
  await audit(actorOf(u), "settings.updated", undefined, changed.join("; ") || Object.keys(b).join(", "));
  return { settings: next };
});
export const POST = route(async (req) => {
  const u = await requireRole("owner");
  const b = await body<{ action: "create_user" | "disable_user" | "enable_user"; email?: string; name?: string; role?: Role; password?: string; id?: string }>(req);
  if (b.action === "create_user") {
    if (!b.email || !b.password || b.password.length < 10) throw new HttpError(400, "Email and a password of at least 10 characters are required");
    if (b.role === "owner") throw new HttpError(400, "There is one owner account (APP_PASSWORD)");
    const nu = await createUser({ email: b.email, name: b.name || b.email, role: b.role ?? "viewer", password: b.password });
    await audit(actorOf(u), "user.created", undefined, `${nu.email} (${nu.role})`);
    return { ok: true };
  }
  const t = b.id ? await db.get<User>("users", b.id) : null;
  if (!t || t.role === "owner") throw new HttpError(400, "User not found");
  await db.upsert("users", { ...t, disabled: b.action === "disable_user", createdAt: t.createdAt ?? now() });
  await audit(actorOf(u), `user.${b.action}`, undefined, t.email);
  return { ok: true };
});
