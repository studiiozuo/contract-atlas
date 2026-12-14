import "server-only";
import { cookies, headers } from "next/headers";
import { scryptSync, randomBytes, timingSafeEqual } from "node:crypto";
import { db, newId, now } from "./db";
import type { Role, User } from "./types";
import { SESSION_COOKIE, authEnabled, verifySession } from "./auth-core";

export const OWNER_ID = "usr_owner";
const RANK: Record<Role, number> = { viewer: 0, editor: 1, owner: 2 };

export function hashPassword(pw: string) {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${scryptSync(pw, salt, 32).toString("hex")}`;
}
export function checkPassword(pw: string, stored: string) {
  const [salt, h] = stored.split(":");
  if (!salt || !h) return false;
  const a = Buffer.from(h, "hex");
  const b = scryptSync(pw, salt, 32);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** The owner account is backed by APP_PASSWORD; extra users (editor/viewer) are stored with scrypt hashes. */
export async function ensureOwner(): Promise<User> {
  const u = await db.get<User>("users", OWNER_ID);
  if (u) return u;
  const owner: User = { id: OWNER_ID, email: "owner", name: "Owner", role: "owner", createdAt: now() };
  await db.upsert("users", owner);
  return owner;
}

export async function login(email: string, password: string): Promise<User | null> {
  const id = email.trim().toLowerCase();
  if (!id || id === "owner") {
    const pw = process.env.APP_PASSWORD ?? "";
    if (!pw) return null;
    const a = Buffer.from(password);
    const b = Buffer.from(pw);
    return a.length === b.length && timingSafeEqual(a, b) ? ensureOwner() : null;
  }
  const user = (await db.list<User>("users")).find((u) => u.email.toLowerCase() === id && !u.disabled);
  return user?.passwordHash && checkPassword(password, user.passwordHash) ? user : null;
}

export async function currentUser(): Promise<User | null> {
  if (!authEnabled()) return { ...(await ensureOwner()), name: "Local operator" };
  const uid = await verifySession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!uid) return null;
  const u = uid === OWNER_ID ? await ensureOwner() : await db.get<User>("users", uid);
  return u && !u.disabled ? u : null;
}

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}
export async function requireRole(min: Role): Promise<User> {
  const u = await currentUser();
  if (!u) throw new HttpError(401, "Sign in required");
  if (RANK[u.role] < RANK[min]) throw new HttpError(403, `Requires ${min} role`);
  return u;
}
export function canEdit(u: User | null) {
  return !!u && RANK[u.role] >= RANK.editor;
}

export async function createUser(input: { email: string; name: string; role: Role; password: string }) {
  const user: User = { id: newId("usr_"), email: input.email.toLowerCase(), name: input.name, role: input.role, passwordHash: hashPassword(input.password), createdAt: now() };
  await db.upsert("users", user);
  return user;
}

export async function requestOrigin(): Promise<string> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3100";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https");
  return `${proto}://${host}`;
}
