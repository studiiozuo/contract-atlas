// Customer portal API. Access is by unguessable portal token; a customer sees only their own order (client isolation).
import { NextResponse } from "next/server";
import { z } from "zod";
import { notify } from "@/lib/pw/ops";
import { screenUntrusted } from "@/lib/pw/policy";
import { nowIso, storeFor } from "@/lib/pw/store";
import type { Order } from "@/lib/pw/types";

export const dynamic = "force-dynamic";
const Msg = z.object({ kind: z.enum(["message", "revision"]), body: z.string().min(2).max(4000) });

async function findOrder(token: string) {
  if (!/^[A-Za-z0-9_-]{8,80}$/.test(token)) return null;
  for (const env of ["live", "demo"] as const) {
    const o = (await storeFor(env).list<Order>("orders")).find((x) => x.portalToken === token);
    if (o) return { env, order: o };
  }
  return null;
}

export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const found = await findOrder((await params).token);
  if (!found) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const parsed = Msg.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: "Invalid message" }, { status: 400 });
  const body = screenUntrusted(parsed.data.body).text;
  const o = found.order;
  const next: Order = parsed.data.kind === "revision"
    ? { ...o, revisionRequests: [...o.revisionRequests, { body, at: nowIso() }], messages: [...o.messages, { from: "customer", body: `Revision request: ${body}`, at: nowIso() }] }
    : { ...o, messages: [...o.messages, { from: "customer", body, at: nowIso() }] };
  const store = storeFor(found.env);
  await store.upsert("orders", next);
  await notify(store, { type: "order", title: parsed.data.kind === "revision" ? "Customer requested a revision" : "New customer message", body: body.slice(0, 160), href: "/workforce/direct" });
  return NextResponse.json({ ok: true });
}
