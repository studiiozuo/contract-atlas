import "server-only";
import { NextResponse, after, type NextRequest } from "next/server";
import { drain } from "./agents/queue";
import { HttpError, currentUser, requestOrigin } from "./auth";
import { PermanentError } from "./agents/queue";
import { ApprovalError } from "./services/designs";
import { ChannelError } from "./channels/http";
import { rememberOrigin } from "./services/commerce";
import type { User } from "./types";
import "./agents"; // registers every task handler

type Ctx<P> = { params: Promise<P> };

let lastKick = 0;
/** Opportunistically drain the persistent queue after a response (mutations always; reads at most every 10s). */
function kick(force: boolean) {
  if (process.env.DISABLE_INLINE_WORKER === "1") return;
  if (!force && Date.now() - lastKick < 10_000) return;
  lastKick = Date.now();
  after(() => drain({ deadlineMs: 50_000 }).catch((e) => console.error("[drain]", e)));
}

/** Route wrapper: JSON responses, typed errors → status codes, never leaks stack traces. */
export function route<P = Record<string, string>>(fn: (req: NextRequest, params: P) => Promise<unknown>) {
  return async (req: NextRequest, ctx: Ctx<P>) => {
    try {
      const out = await fn(req, (await ctx?.params) as P);
      // Mutations kick the persistent queue after the response is sent (cron + worker are the other drivers).
      kick(req.method !== "GET");
      if (out instanceof Response) return out;
      return NextResponse.json(out ?? { ok: true });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      const status = e instanceof HttpError ? e.status : e instanceof ApprovalError || e instanceof PermanentError ? 400 : e instanceof ChannelError ? 502 : 500;
      if (status === 500) console.error("[api]", req.nextUrl.pathname, e);
      return NextResponse.json({ error: status === 500 ? `Server error: ${msg}` : msg }, { status });
    }
  };
}

export async function body<T = Record<string, unknown>>(req: NextRequest): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    throw new HttpError(400, "Invalid JSON body");
  }
}

export function actorOf(u: User) {
  return u.name === "Local operator" ? "Operator" : u.name || u.email;
}

/** Records the deployment origin so background jobs build real absolute links. */
export async function touchOrigin() {
  try {
    await rememberOrigin(await requestOrigin());
  } catch {
    /* outside a request */
  }
}

export { currentUser };
