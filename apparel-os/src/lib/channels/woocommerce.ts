import "server-only";
// WooCommerce REST API v3 (WordPress). Auth: consumer key + secret via HTTP Basic over HTTPS.
import { getSecret } from "../secrets";
import { http, ChannelError } from "./http";
import type { ChannelAdapter, NormalizedOrder } from "./types";

async function cfg() {
  const site = (await getSecret("WOOCOMMERCE_SITE_URL"))?.replace(/\/$/, "");
  const key = await getSecret("WOOCOMMERCE_CONSUMER_KEY");
  const secret = await getSecret("WOOCOMMERCE_CONSUMER_SECRET");
  return site && key && secret ? { site, auth: `Basic ${Buffer.from(`${key}:${secret}`).toString("base64")}` } : null;
}
async function wc<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const c = await cfg();
  if (!c) throw new ChannelError("WooCommerce is not configured", undefined, true);
  if (!c.site.startsWith("https://") && !/localhost|127\.0\.0\.1/.test(c.site)) throw new ChannelError("WooCommerce site must use HTTPS for key authentication", undefined, true);
  return http<T>(`${c.site}/wp-json/wc/v3${path}`, { method: init.method ?? "GET", headers: { Authorization: c.auth, "Content-Type": "application/json" }, body: init.body ? JSON.stringify(init.body) : undefined, perMinute: 60 });
}
interface WcProduct { id: number; permalink: string; status: string; name: string }

export const woocommerce: ChannelAdapter = {
  channel: "woocommerce",
  label: "WordPress WooCommerce",
  secrets: [
    { key: "WOOCOMMERCE_SITE_URL", label: "Site URL", help: "https://yourstore.com", secret: false },
    { key: "WOOCOMMERCE_CONSUMER_KEY", label: "Consumer key", help: "WooCommerce → Settings → Advanced → REST API (ck_…, Read/Write)", secret: true },
    { key: "WOOCOMMERCE_CONSUMER_SECRET", label: "Consumer secret", help: "cs_…", secret: true },
  ],
  async configured() {
    return Boolean(await cfg());
  },
  async test() {
    const c = (await cfg())!;
    const root = await http<{ name?: string; url?: string }>(`${c.site}/wp-json/`, { perMinute: 60 });
    await wc<WcProduct[]>("/products?per_page=1");
    return { ok: true, account: root.name, detail: `REST API reachable at ${root.url ?? c.site}; product read access confirmed` };
  },
  async findBySku(sku) {
    const r = await wc<WcProduct[]>(`/products?sku=${encodeURIComponent(sku)}`);
    const p = r[0];
    return p ? { externalId: String(p.id), liveUrl: p.status === "publish" ? p.permalink : undefined, adminUrl: `${(await cfg())!.site}/wp-admin/post.php?post=${p.id}&action=edit`, state: p.status === "publish" ? "live" : "channel_draft" } : null;
  },
  async publish(p, l, opts) {
    const body = {
      name: l.title,
      type: "variable",
      status: opts.activate ? "publish" : "draft",
      sku: p.sku,
      description: l.description.replace(/\n/g, "<br/>"),
      short_description: l.seoDescription,
      tags: l.tags.map((name) => ({ name })),
      images: opts.imageUrls.map((src) => ({ src })),
      attributes: [
        { name: "Size", visible: true, variation: true, options: p.sizes },
        { name: "Color", visible: true, variation: true, options: p.colors.map((c) => c.name) },
      ],
    };
    const prod = opts.existingId ? await wc<WcProduct>(`/products/${opts.existingId}`, { method: "PUT", body }) : await wc<WcProduct>("/products", { method: "POST", body });
    if (!opts.existingId) {
      for (let i = 0; i < p.variants.length; i += 100) {
        await wc(`/products/${prod.id}/variations/batch`, { method: "POST", body: { create: p.variants.slice(i, i + 100).map((v) => ({ sku: v.sku, regular_price: v.price.toFixed(2), attributes: [{ name: "Size", option: v.size }, { name: "Color", option: v.color }] })) } });
      }
    }
    const live = prod.status === "publish";
    return { externalId: String(prod.id), liveUrl: live ? prod.permalink : undefined, adminUrl: `${(await cfg())!.site}/wp-admin/post.php?post=${prod.id}&action=edit`, state: live ? "live" : "channel_draft" };
  },
  async pause(externalId) {
    await wc(`/products/${externalId}`, { method: "PUT", body: { status: "draft" } });
  },
  async fetchOrders(since) {
    type O = { id: number; number: string; status: string; date_created_gmt: string; total: string; shipping_total: string; currency: string; shipping: { city: string; state: string }; line_items: { sku: string; name: string; quantity: number; price: number; meta_data: { key: string; value: string }[] }[]; meta_data: { key: string; value: unknown }[] };
    const orders = await wc<O[]>(`/orders?after=${encodeURIComponent(since.toISOString())}&per_page=100&orderby=date&order=desc`);
    return orders
      .filter((o) => !["pending", "failed", "checkout-draft"].includes(o.status))
      .map((o): NormalizedOrder => {
        const total = Number(o.total), shipping = Number(o.shipping_total);
        const trackMeta = o.meta_data.find((m) => /tracking/i.test(m.key));
        return {
          externalId: String(o.id),
          number: `#${o.number}`,
          createdAt: `${o.date_created_gmt}Z`,
          customerLabel: [o.shipping?.city, o.shipping?.state].filter(Boolean).join(", ") || "Customer",
          items: o.line_items.map((li) => ({ sku: li.sku, title: li.name, quantity: li.quantity, unitPrice: Number(li.price), size: li.meta_data.find((m) => /size/i.test(m.key))?.value, color: li.meta_data.find((m) => /colou?r/i.test(m.key))?.value })),
          subtotal: total - shipping,
          shipping,
          total,
          currency: o.currency,
          status: o.status === "completed" ? "shipped" : o.status === "refunded" ? "refunded" : o.status === "cancelled" ? "cancelled" : "paid",
          tracking: trackMeta && typeof trackMeta.value === "string" ? [{ number: trackMeta.value }] : [],
        };
      });
  },
};
