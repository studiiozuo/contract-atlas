import "server-only";
// API helpers for workforce routes: actor resolution + RBAC.
// The app's password gate (src/proxy.ts) authenticates the operator; the authenticated session acts as the
// organization owner. PW_SESSION_ROLE can downgrade it (e.g. a shared "viewer" deployment). Multi-user roles
// via Supabase Auth are listed in BUILD_PROGRESS.md as remaining work.
import { NextResponse } from "next/server";
import { can, type Permission } from "./policy";
import type { Role } from "./types";

export interface Actor { id: string; role: Role }
export function actor(): Actor {
  const r = process.env.PW_SESSION_ROLE as Role | undefined;
  return { id: "usr_owner", role: r && ["owner", "admin", "operator", "viewer"].includes(r) ? r : "owner" };
}
export class Forbidden extends Error {}
export function requirePerm(a: Actor, p: Permission) {
  if (!can(a.role, p)) throw new Forbidden(`Role ${a.role} lacks permission ${p}`);
}
export function jsonError(e: unknown) {
  if (e instanceof Forbidden) return NextResponse.json({ error: e.message }, { status: 403 });
  if (e && typeof e === "object" && "issues" in e) return NextResponse.json({ error: `Invalid request: ${JSON.stringify((e as { issues: unknown }).issues)}` }, { status: 400 });
  const msg = e instanceof Error ? e.message : "Server error";
  // Storage/transport failures ([pw] …, network) are server errors; everything else thrown by the engine is a
  // business-rule rejection (not found, compliance gate, not approved, cap reached…) → 422.
  const server = !(e instanceof Error) || msg.startsWith("[pw]") || /ECONN|fetch failed|ENOENT|EACCES/.test(msg);
  if (server) console.error("[workforce api]", e);
  return NextResponse.json({ error: msg }, { status: server ? 500 : 422 });
}
