// Public storefront: create an order/quote. Writes to the LIVE store (real customers), never the demo store.
// With Stripe configured it returns a Checkout URL; payment is confirmed only by the signed webhook.
import { NextResponse } from "next/server";
import { z } from "zod";
import { notify } from "@/lib/pw/ops";
import { templateById } from "@/lib/pw/pipeline";
import { screenUntrusted } from "@/lib/pw/policy";
import { newId, nowIso, storeFor } from "@/lib/pw/store";
import { createCheckout, stripeConfigured } from "@/lib/pw/stripe";
import { take } from "@/lib/ratelimit";
import type { Order } from "@/lib/pw/types";

export const dynamic = "force-dynamic";

const Body = z.object({
  serviceTemplateId: z.string(),
  customerName: z.string().min(2).max(120),
  customerEmail: z.string().email(),
  requirements: z.string().min(20).max(8000),
  aiAssistanceConsent: z.literal(true, { message: "Consent to AI-assisted production with human review is required" }),
  references: z.array(z.object({ name: z.string().max(200), size: z.number().max(1_000_000), dataUrl: z.string().max(1_400_000).optional() })).max(3).default([]),
});

export async function POST(req: Request) {
  try {
    await take("pw-store-order");
    const b = Body.parse(await req.json());
    const t = templateById(b.serviceTemplateId);
    if (!t) return NextResponse.json({ error: "Unknown service" }, { status: 400 });
    const screened = screenUntrusted(b.requirements);
    const store = storeFor("live");
    const order: Order = {
      id: newId("ord_"), serviceTemplateId: t.id, customerName: b.customerName, customerEmail: b.customerEmail, requirements: screened.text, references: b.references,
      aiAssistanceConsent: true, quoteUsd: t.priceUsd, status: stripeConfigured() ? "awaiting_payment" : "quote", portalToken: `${newId("pt_")}${newId()}`,
      messages: [{ from: "pixelspun", body: stripeConfigured() ? "Thanks! Complete payment to start production." : "Thanks! We'll confirm your quote and send a payment link.", at: nowIso() }], revisionRequests: [], createdAt: nowIso(),
    };
    let checkoutUrl: string | null = null;
    if (stripeConfigured()) {
      const appUrl = process.env.APP_URL ?? new URL(req.url).origin;
      const s = await createCheckout(order, t.name, appUrl);
      order.stripeSessionId = s.id;
      checkoutUrl = s.url;
    }
    await store.upsert("orders", order);
    await notify(store, { type: "order", title: `New storefront ${order.status === "quote" ? "quote request" : "order"}: ${t.name}`, body: `${b.customerName} · $${t.priceUsd}${screened.flags.length ? " · prompt-injection patterns flagged" : ""}`, href: "/workforce/direct" });
    return NextResponse.json({ portal: `/portal/${order.portalToken}`, checkoutUrl });
  } catch (e) {
    const msg = e instanceof z.ZodError ? e.issues.map((i) => i.message).join("; ") : e instanceof Error ? e.message : "Error";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
