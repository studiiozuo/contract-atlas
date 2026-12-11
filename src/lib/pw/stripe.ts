import "server-only";
// Stripe adapter for direct PixelSpun.com payments. Without STRIPE_SECRET_KEY the storefront falls back to
// quote requests and manual reconciliation — it never pretends a payment happened.
import Stripe from "stripe";
import type { Order } from "./types";

export const stripeConfigured = () => !!process.env.STRIPE_SECRET_KEY;
let client: Stripe | null = null;
const stripe = () => (client ??= new Stripe(process.env.STRIPE_SECRET_KEY!));

export async function createCheckout(order: Order, productName: string, appUrl: string) {
  const session = await stripe().checkout.sessions.create({
    mode: "payment",
    customer_email: order.customerEmail,
    line_items: [{ quantity: 1, price_data: { currency: "usd", unit_amount: Math.round(order.quoteUsd * 100), product_data: { name: `PixelSpun — ${productName}` } } }],
    metadata: { orderId: order.id },
    payment_intent_data: { metadata: { orderId: order.id } },
    success_url: `${appUrl}/portal/${order.portalToken}?paid=1`,
    cancel_url: `${appUrl}/store?cancelled=${order.id}`,
  });
  return { id: session.id, url: session.url };
}

/** Verify the webhook signature with STRIPE_WEBHOOK_SECRET. Throws on an invalid signature. */
export async function verifyWebhook(rawBody: string, signature: string) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) throw new Error("STRIPE_WEBHOOK_SECRET is not configured");
  return stripe().webhooks.constructEventAsync(rawBody, signature, secret);
}

export async function testStripe(): Promise<{ ok: boolean; detail: string }> {
  try {
    const b = await stripe().balance.retrieve();
    return { ok: true, detail: `Connected (${b.livemode ? "live" : "test"} mode)` };
  } catch (e) {
    return { ok: false, detail: e instanceof Error ? e.message : String(e) };
  }
}
