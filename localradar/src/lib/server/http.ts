import "server-only";
import { NextResponse } from "next/server";
import { z } from "zod";
import { PlacesError } from "../places/core";
import { BudgetError } from "./usage";
import { currentUser } from "../supabase/server";
import { hasSupabase } from "./env";

export function json(data: unknown, init?: number | ResponseInit) {
  return NextResponse.json(data, typeof init === "number" ? { status: init } : init);
}

export function errorResponse(e: unknown) {
  if (e instanceof BudgetError) return json({ error: e.message, code: "budget", estimate: e.estimate }, 402);
  if (e instanceof PlacesError) return json({ error: e.message, code: e.code }, e.status);
  if (e instanceof z.ZodError) return json({ error: "Invalid input", code: "invalid_input", issues: e.issues.slice(0, 5) }, 400);
  if (e instanceof AuthError) return json({ error: e.message, code: "unauthorized" }, 401);
  console.error("[localradar]", e);
  return json({ error: "Unexpected server error", code: "server" }, 500);
}

export class AuthError extends Error {}

/**
 * Paid routes: same-origin browser requests only, and — when Supabase auth is
 * configured — a signed-in user.
 */
export async function requireCaller(req: Request): Promise<{ userId: string | null }> {
  const site = req.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") throw new AuthError("Cross-site requests are not allowed");
  const origin = req.headers.get("origin");
  if (origin && new URL(origin).host !== new URL(req.url).host) throw new AuthError("Cross-origin requests are not allowed");
  if (!hasSupabase()) return { userId: null };
  const user = await currentUser();
  if (!user) throw new AuthError("Sign in to use live Google data");
  return { userId: user.id };
}
