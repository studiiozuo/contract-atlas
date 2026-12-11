import "server-only";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession, ROLE_RANK, type Session } from "./auth/session";
import { StoreError } from "./db/store";
import type { MemberRole } from "./db/types";

export class HttpError extends Error {
  constructor(public status: number, public code: string, message?: string, public details?: unknown) {
    super(message ?? code);
  }
}

export function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

/** Wrap a route handler: session + role check, zod errors → 400, HttpError → its status. */
export function route<C = unknown>(minRole: MemberRole, fn: (req: Request, s: Session, ctx: C) => Promise<Response | unknown>) {
  return async (req: Request, ctx: C) => {
    try {
      const s = await getSession();
      if (!s) throw new HttpError(401, "unauthorized", "Sign in required");
      if (ROLE_RANK[s.role] < ROLE_RANK[minRole]) throw new HttpError(403, "forbidden", `Requires ${minRole} role`);
      if (req.method !== "GET" && req.method !== "HEAD") checkOrigin(req);
      const out = await fn(req, s, ctx);
      return out instanceof Response ? out : json(out);
    } catch (e) {
      return errorResponse(e);
    }
  };
}

export function errorResponse(e: unknown) {
  if (e instanceof HttpError) return json({ error: e.code, message: e.message, details: e.details }, e.status);
  if (e instanceof z.ZodError) return json({ error: "invalid_input", message: "Invalid input", details: e.issues }, 400);
  if (e instanceof StoreError) {
    const status = e.code === "not_found" ? 404 : e.code === "unique_violation" ? 409 : e.code === "immutable" ? 409 : 400;
    return json({ error: e.code, message: e.message }, status);
  }
  console.error(e);
  return json({ error: "internal_error", message: "Unexpected server error" }, 500);
}

/** CSRF defence for cookie-authenticated mutations: same-origin requests only. */
export function checkOrigin(req: Request) {
  const origin = req.headers.get("origin");
  if (!origin) return; // non-browser clients (curl, worker) — cookie auth still required
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  try {
    if (new URL(origin).host !== host) throw new HttpError(403, "bad_origin", "Cross-origin request refused");
  } catch (e) {
    if (e instanceof HttpError) throw e;
    throw new HttpError(403, "bad_origin", "Cross-origin request refused");
  }
}

export async function body<T extends z.ZodTypeAny>(req: Request, schema: T): Promise<z.infer<T>> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    throw new HttpError(400, "invalid_json", "Body must be JSON");
  }
  return schema.parse(raw);
}

/** Read a dynamic route param (Next 16: params is a Promise). */
export async function param(ctx: unknown, key = "id"): Promise<string> {
  const p = await (ctx as { params: Promise<Record<string, string>> }).params;
  const v = p[key];
  if (!v || v.length > 200) throw new HttpError(400, "bad_param");
  return v;
}
export const actorOf = (s: Session) => ({ type: "user" as const, id: s.userId });
