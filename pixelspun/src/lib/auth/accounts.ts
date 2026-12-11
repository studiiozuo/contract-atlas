import "server-only";
// Accounts. Two providers behind one flow:
//  - Supabase Auth when SUPABASE_URL + SUPABASE_ANON_KEY are set (users.id = auth.users.id)
//  - local scrypt passwords otherwise
// Either way the app issues its own signed, httpOnly session cookie scoped to one organization.
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { audit } from "../audit";
import { hashPassword, verifyPassword } from "../crypto";
import { db } from "../db/store";
import type { User } from "../db/types";
import { HttpError } from "../http";
import { createOrganization } from "../org";

export const SignUp = z.object({ email: z.string().trim().toLowerCase().email().max(254), password: z.string().min(10, "Use at least 10 characters").max(200), display_name: z.string().trim().min(1).max(80), org_name: z.string().trim().min(2).max(120) });
export const SignIn = z.object({ email: z.string().trim().toLowerCase().email(), password: z.string().min(1).max(200) });

function supabaseAuth() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_ANON_KEY;
  return url && key ? createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }) : null;
}
export const authProvider = () => (supabaseAuth() ? "supabase" : "local");

export async function signUp(raw: unknown): Promise<{ user: User; orgId: string }> {
  const i = SignUp.parse(raw);
  const store = db();
  if (await store.findUserByEmail(i.email)) throw new HttpError(409, "email_taken", "An account with this email already exists");
  let user: User;
  const sb = supabaseAuth();
  if (sb) {
    const { data, error } = await sb.auth.signUp({ email: i.email, password: i.password });
    if (error || !data.user) throw new HttpError(400, "signup_failed", error?.message ?? "Sign-up failed");
    user = await store.insert("users", { id: data.user.id, email: i.email, display_name: i.display_name, password_hash: null, auth_provider: "supabase" });
  } else {
    user = await store.insert("users", { email: i.email, display_name: i.display_name, password_hash: hashPassword(i.password), auth_provider: "local" });
  }
  const org = await createOrganization(i.org_name, user.id);
  return { user, orgId: org.id };
}

export async function signIn(raw: unknown): Promise<{ user: User; orgId: string }> {
  const i = SignIn.parse(raw);
  const store = db();
  const user = await store.findUserByEmail(i.email);
  const fail = () => new HttpError(401, "invalid_credentials", "Email or password is incorrect");
  if (!user) {
    verifyPassword(i.password, "scrypt$AAAAAAAAAAAAAAAAAAAAAA==$" + "A".repeat(86)); // equalize timing
    throw fail();
  }
  if (user.auth_provider === "supabase") {
    const sb = supabaseAuth();
    if (!sb) throw new HttpError(503, "auth_unavailable", "Supabase Auth is not configured");
    const { error } = await sb.auth.signInWithPassword({ email: i.email, password: i.password });
    if (error) throw fail();
  } else if (!verifyPassword(i.password, user.password_hash)) throw fail();
  const members = await store.membershipsForUser(user.id);
  const orgs = await Promise.all(members.map((m) => store.getGlobal("organizations", m.org_id)));
  const primary = orgs.find((o) => o && !o.is_demo) ?? orgs.find(Boolean);
  if (!primary) throw new HttpError(403, "no_organization", "Account has no organization");
  await audit(primary.id, { type: "user", id: user.id }, "auth.sign_in");
  return { user, orgId: primary.id };
}

export async function orgsForUser(userId: string) {
  const store = db();
  const ms = await store.membershipsForUser(userId);
  const orgs = await Promise.all(ms.map(async (m) => ({ membership: m, org: await store.getGlobal("organizations", m.org_id) })));
  return orgs.filter((x) => x.org).map((x) => ({ id: x.org!.id, name: x.org!.name, is_demo: x.org!.is_demo, role: x.membership.role }));
}
