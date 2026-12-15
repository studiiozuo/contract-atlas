import { unsubscribe } from "@/lib/unsubscribe";

export const dynamic = "force-dynamic";

/** RFC 8058 one-click unsubscribe (POST) — signed token, no login required. */
export async function POST(req: Request) {
  const ok = await unsubscribe(new URL(req.url).searchParams.get("t"));
  return Response.json({ ok }, { status: ok ? 200 : 400 });
}
