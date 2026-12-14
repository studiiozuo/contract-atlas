import { NextResponse, after, type NextRequest } from "next/server";
import { createHmac, timingSafeEqual } from "node:crypto";
import { getSecret } from "@/lib/secrets";
import { drain, enqueue } from "@/lib/agents";
import { emit } from "@/lib/services/events";

/**
 * Order webhooks. Signatures are verified before anything happens; a valid webhook only triggers an order
 * sync (the order itself is always read back from the channel API, so a forged payload can't create orders).
 * Shopify: X-Shopify-Hmac-Sha256 = base64(HMAC-SHA256(secret, raw body)).
 * WooCommerce: X-WC-Webhook-Signature = base64(HMAC-SHA256(secret, raw body)).
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ channel: string }> }) {
  const { channel } = await params;
  const raw = Buffer.from(await req.arrayBuffer());
  const cfg = channel === "shopify" ? { secret: "SHOPIFY_WEBHOOK_SECRET", header: "x-shopify-hmac-sha256", id: "x-shopify-webhook-id" } : channel === "woocommerce" ? { secret: "WOO_WEBHOOK_SECRET", header: "x-wc-webhook-signature", id: "x-wc-webhook-delivery-id" } : null;
  if (!cfg) return NextResponse.json({ error: "Unknown channel" }, { status: 404 });
  const secret = await getSecret(cfg.secret);
  if (!secret) return NextResponse.json({ error: "Webhook secret not configured" }, { status: 503 });
  const got = Buffer.from(req.headers.get(cfg.header) ?? "", "base64");
  const want = createHmac("sha256", secret).update(raw).digest();
  if (got.length !== want.length || !timingSafeEqual(got, want)) {
    await emit({ agentId: "fulfillment", type: "webhook.rejected", level: "warn", message: `Rejected ${channel} webhook with an invalid signature` });
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }
  const delivery = req.headers.get(cfg.id) ?? createHmac("sha256", "id").update(raw).digest("hex").slice(0, 24);
  await enqueue("orders.sync", { webhook: channel }, { idempotencyKey: `wh:${channel}:${delivery}`, label: `Order sync (${channel} webhook)` });
  after(() => drain({ deadlineMs: 50_000 }).catch(() => undefined));
  return NextResponse.json({ ok: true });
}
