// Stripe webhook: the ONLY way a storefront payment becomes "collected". Signature-verified, idempotent.
import { startProjectFromOrder, recordPayment } from "@/lib/pw/engine";
import { getSettings, notify } from "@/lib/pw/ops";
import { storeFor } from "@/lib/pw/store";
import { verifyWebhook } from "@/lib/pw/stripe";
import type { Order } from "@/lib/pw/types";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const raw = await req.text();
  let event;
  try {
    event = await verifyWebhook(raw, req.headers.get("stripe-signature") ?? "");
  } catch (e) {
    return Response.json({ error: `Invalid signature: ${e instanceof Error ? e.message : e}` }, { status: 400 });
  }
  if (event.type !== "checkout.session.completed") return Response.json({ received: true, ignored: event.type });
  const session = event.data.object as { id: string; payment_status?: string; amount_total?: number | null; payment_intent?: string | { id: string } | null; metadata?: Record<string, string> | null };
  if (session.payment_status !== "paid") return Response.json({ received: true, pending: true });
  const store = storeFor("live");
  const orderId = session.metadata?.orderId;
  const order = orderId ? await store.get<Order>("orders", orderId) : null;
  if (!order) return Response.json({ error: "Unknown order" }, { status: 404 });
  const ref = typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id ?? session.id;
  await store.upsert("orders", { ...order, status: order.status === "awaiting_payment" || order.status === "quote" ? "paid" : order.status });
  await recordPayment(store, { orderId: order.id, marketplace: "pixelspun", grossUsd: (session.amount_total ?? 0) / 100, reference: ref, verifiedBy: "stripe_webhook", payoutConfirmed: false }, "stripe");
  if ((await getSettings(store)).liveEnabled) await startProjectFromOrder(store, order.id);
  else await notify(store, { type: "order", title: "Paid order waiting", body: "Enable the live workforce to start production.", href: "/workforce/direct" });
  return Response.json({ received: true });
}
