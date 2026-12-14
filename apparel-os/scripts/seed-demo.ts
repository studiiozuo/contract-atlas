// Seeds CLEARLY LABELLED demo data so the operator can explore Live Orders, fulfillment tracking and the
// customer inbox before any store is connected. Every record carries `demo: true`, renders with a DEMO badge,
// and is excluded from analytics, milestones and finance. Remove it with: npm run seed:demo -- --clear
//
// Run: npm run seed:demo        (uses the same store as the app: .data/ locally, or Supabase when configured)
import { db, now } from "@/lib/db";
import type { CustomerInquiry, FulfillmentEvent, Order, Product } from "@/lib/types";

async function clear() {
  let n = 0;
  for (const c of ["orders", "customer_inquiries"] as const) {
    for (const d of await db.list<{ id: string; demo?: boolean }>(c)) if (d.demo) { await db.remove(c, d.id); n++; }
  }
  for (const e of await db.list<FulfillmentEvent>("fulfillment_events")) if (e.orderId.startsWith("ord_demo_")) { await db.remove("fulfillment_events", e.id); n++; }
  console.log(`Removed ${n} demo record(s).`);
}

async function seed() {
  const products = await db.list<Product>("products");
  const p = products[0];
  const item = (i: number) => ({
    sku: p?.variants[0]?.sku ?? `DEMO-SKU-${i}`,
    title: p ? `${p.name} (demo)` : "Demo Graphic Tee",
    quantity: 1 + (i % 2),
    unitPrice: 30,
    productId: p?.id,
    designId: p?.designId,
    size: ["M", "L", "XL"][i % 3],
    color: p?.colors[0]?.name ?? "White",
    mapped: false,
  });
  const statuses: Order["status"][] = ["paid", "in_production", "shipped", "delivered", "exception"];
  for (let i = 0; i < 5; i++) {
    const id = `ord_demo_${i + 1}`;
    const items = [item(i)];
    const subtotal = items.reduce((a, x) => a + x.quantity * x.unitPrice, 0);
    const at = new Date(Date.now() - (5 - i) * 86400_000).toISOString();
    const order: Order = {
      id, channel: (["etsy", "shopify", "woocommerce"] as const)[i % 3], externalId: `DEMO-${1000 + i}`, number: `DEMO-${1000 + i}`, createdAt: at,
      customerLabel: ["J.D. · Austin, TX", "M.K. · Leeds, UK", "A.R. · Denver, CO", "S.P. · Toronto, ON", "L.W. · Portland, OR"][i],
      items, subtotal, shipping: 4.99, total: subtotal + 4.99, currency: "USD", status: statuses[i],
      tracking: statuses[i] === "shipped" || statuses[i] === "delivered" ? [{ carrier: "Demo carrier", number: `DEMO${900000 + i}` }] : [],
      exceptions: statuses[i] === "exception" ? ["Demo: no verified Tapstitch mapping for this SKU"] : [],
      syncedAt: now(), demo: true,
    };
    await db.upsert("orders", order);
    const evs: FulfillmentEvent[] = [{ id: `fe_${id}_1`, orderId: id, at, type: "received", detail: "Demo order received", source: "demo seed" }];
    if (i >= 1) evs.push({ id: `fe_${id}_2`, orderId: id, at, type: "in_production", detail: "Demo: in production", source: "demo seed" });
    if (i >= 2 && i <= 3) evs.push({ id: `fe_${id}_3`, orderId: id, at, type: "shipped", detail: "Demo: shipped", source: "demo seed" });
    if (i === 4) evs.push({ id: `fe_${id}_x`, orderId: id, at, type: "exception", detail: "Demo: missing supplier mapping", source: "demo seed" });
    for (const e of evs) await db.upsert("fulfillment_events", e);
  }
  const inq: CustomerInquiry[] = [
    { id: "inq_demo_1", channel: "etsy", orderId: "ord_demo_2", subject: "Where is my order?", message: "Hi! Just checking when my shirt will ship. Thanks!", category: "order_status", status: "new", createdAt: now(), demo: true },
    { id: "inq_demo_2", channel: "email", orderId: "ord_demo_4", subject: "Shirt arrived damaged", message: "The print is cracked on arrival. Can I get a refund?", category: "damaged", status: "new", createdAt: now(), demo: true },
  ];
  for (const x of inq) await db.upsert("customer_inquiries", x);
  console.log(`Seeded 5 demo orders and 2 demo inquiries (driver: ${db.driver}). All are labelled DEMO and excluded from analytics.`);
}

(process.argv.includes("--clear") ? clear() : seed()).catch((e) => { console.error(e); process.exit(1); });
