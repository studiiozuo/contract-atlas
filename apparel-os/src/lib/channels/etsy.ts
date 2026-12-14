import "server-only";
// Etsy Open API v3. Auth: x-api-key (app keystring — Etsy's docs specify the exact format for your app) +
// OAuth 2.0 bearer token with listings_w, listings_r, transactions_r scopes. Access tokens expire after 1h and
// are refreshed with the stored refresh token. Listings are created as drafts; activation costs a listing fee
// and only happens when the operator has allowed listing fees.
import { getSecret, setSecret } from "../secrets";
import { http, ChannelError } from "./http";
import type { ChannelAdapter, NormalizedOrder } from "./types";

const BASE = "https://openapi.etsy.com/v3/application";
async function apiKey() {
  const k = await getSecret("ETSY_API_KEY");
  if (!k) throw new ChannelError("ETSY_API_KEY is not set", undefined, true);
  return k;
}
async function refresh(): Promise<string> {
  const refreshToken = await getSecret("ETSY_REFRESH_TOKEN");
  const clientId = (await apiKey()).split(":")[0];
  if (!refreshToken) throw new ChannelError("Etsy OAuth refresh token missing — reconnect Etsy on the Integrations page", 401, true);
  const r = await http<{ access_token: string; refresh_token: string; expires_in: number }>("https://api.etsy.com/v3/public/oauth/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "refresh_token", client_id: clientId, refresh_token: refreshToken }).toString(),
  });
  await setSecret("ETSY_ACCESS_TOKEN", r.access_token);
  await setSecret("ETSY_REFRESH_TOKEN", r.refresh_token);
  await setSecret("ETSY_ACCESS_TOKEN_EXPIRES", String(Date.now() + r.expires_in * 1000));
  return r.access_token;
}
async function token() {
  const exp = Number((await getSecret("ETSY_ACCESS_TOKEN_EXPIRES")) ?? 0);
  const t = await getSecret("ETSY_ACCESS_TOKEN");
  if (t && exp > Date.now() + 60_000) return t;
  return refresh();
}
async function etsyApi<T>(path: string, init: { method?: string; body?: unknown; form?: FormData; auth?: boolean } = {}): Promise<T> {
  const headers: Record<string, string> = { "x-api-key": await apiKey() };
  if (init.auth !== false) headers.Authorization = `Bearer ${await token()}`;
  if (init.body) headers["Content-Type"] = "application/json";
  return http<T>(`${BASE}${path}`, { method: init.method ?? "GET", headers, body: init.form ?? (init.body ? JSON.stringify(init.body) : undefined), perMinute: 50 });
}
async function shopId() {
  const s = await getSecret("ETSY_SHOP_ID");
  if (!s) throw new ChannelError("ETSY_SHOP_ID is not set", undefined, true);
  return s;
}
interface EtsyListing { listing_id: number; url: string; state: string }
const money = (m: { amount: number; divisor: number }) => m.amount / m.divisor;

export const etsy: ChannelAdapter = {
  channel: "etsy",
  label: "Etsy",
  secrets: [
    { key: "ETSY_API_KEY", label: "API key (x-api-key)", help: "Etsy developer portal → Your apps → keystring (format per Etsy's current docs)", secret: true },
    { key: "ETSY_SHOP_ID", label: "Shop ID", help: "Numeric shop_id", secret: false },
    { key: "ETSY_REFRESH_TOKEN", label: "OAuth refresh token", help: "From Etsy's OAuth 2.0 PKCE flow with listings_w listings_r transactions_r", secret: true },
    { key: "ETSY_TAXONOMY_ID", label: "Taxonomy ID (T-shirts)", help: "GET /v3/application/seller-taxonomy/nodes — choose your T-shirt node", secret: false },
    { key: "ETSY_SHIPPING_PROFILE_ID", label: "Shipping profile ID", help: "Shop shipping profile used for printed tees", secret: false },
    { key: "ETSY_READINESS_STATE_ID", label: "Processing profile (readiness_state_id)", help: "Made-to-order processing profile", secret: false },
    { key: "ETSY_PRODUCTION_PARTNER_ID", label: "Production partner ID (Tapstitch)", help: "Declare Tapstitch in Shop Manager → Settings → Production partners, then GET …/production-partners", secret: false },
  ],
  async configured() {
    return Boolean((await getSecret("ETSY_API_KEY")) && (await getSecret("ETSY_SHOP_ID")) && (await getSecret("ETSY_REFRESH_TOKEN")));
  },
  async test() {
    await etsyApi<{ application_id: number }>("/openapi-ping", { auth: false });
    const shop = await etsyApi<{ shop_name: string; url: string }>(`/shops/${await shopId()}`);
    return { ok: true, account: shop.shop_name, detail: `API key valid; OAuth token refreshed; shop ${shop.url}` };
  },
  async findBySku(sku) {
    // Etsy has no SKU search endpoint; our idempotency relies on the stored listing_id (see publishing service).
    void sku;
    return null;
  },
  async publish(p, l, opts) {
    const sid = await shopId();
    const need = { taxonomy_id: await getSecret("ETSY_TAXONOMY_ID"), shipping_profile_id: await getSecret("ETSY_SHIPPING_PROFILE_ID"), readiness_state_id: await getSecret("ETSY_READINESS_STATE_ID") };
    const missing = Object.entries(need).filter(([, v]) => !v).map(([k]) => k);
    if (missing.length) throw new ChannelError(`Etsy configuration missing: ${missing.join(", ")}`, undefined, true);
    const partner = await getSecret("ETSY_PRODUCTION_PARTNER_ID");
    let listing: EtsyListing;
    if (opts.existingId) listing = await etsyApi<EtsyListing>(`/shops/${sid}/listings/${opts.existingId}`, { method: "PATCH", body: { title: l.title, description: l.description, tags: l.tags, price: l.price } });
    else {
      listing = await etsyApi<EtsyListing>(`/shops/${sid}/listings`, {
        method: "POST",
        body: {
          quantity: 999,
          title: l.title,
          description: l.description,
          price: l.price,
          who_made: "i_did",
          when_made: "made_to_order",
          taxonomy_id: Number(need.taxonomy_id),
          shipping_profile_id: Number(need.shipping_profile_id),
          readiness_state_id: Number(need.readiness_state_id),
          tags: l.tags,
          is_supply: false,
          type: "physical",
          ...(partner ? { production_partner_ids: [Number(partner)] } : {}),
        },
      });
      for (const [i, url] of opts.imageUrls.slice(0, 10).entries()) {
        const img = await fetch(url, { signal: AbortSignal.timeout(30_000) });
        if (!img.ok) continue;
        const fd = new FormData();
        fd.append("image", new Blob([await img.arrayBuffer()], { type: "image/png" }), `image-${i + 1}.png`);
        fd.append("rank", String(i + 1));
        await etsyApi(`/shops/${sid}/listings/${listing.listing_id}/images`, { method: "POST", form: fd });
      }
    }
    let note = "Created as an Etsy draft. Add Size/Color variations in the Etsy listing editor (or let the Tapstitch Etsy integration sync them).";
    if (opts.activate) {
      listing = await etsyApi<EtsyListing>(`/shops/${sid}/listings/${listing.listing_id}`, { method: "PATCH", body: { state: "active" } });
      note = "Activated (Etsy charges a listing fee).";
    }
    const live = listing.state === "active";
    return { externalId: String(listing.listing_id), liveUrl: live ? listing.url : undefined, adminUrl: `https://www.etsy.com/your/shops/me/listing-editor/edit/${listing.listing_id}`, state: live ? "live" : "channel_draft", note };
  },
  async pause(externalId) {
    await etsyApi(`/shops/${await shopId()}/listings/${externalId}`, { method: "PATCH", body: { state: "inactive" } });
  },
  async fetchOrders(since) {
    type R = { receipt_id: number; created_timestamp: number; status: string; is_shipped: boolean; city?: string; state?: string; grandtotal: M; subtotal: M; total_shipping_cost: M; transactions: { sku: string; title: string; quantity: number; price: M; variations: { formatted_name: string; formatted_value: string }[] }[]; shipments: { carrier_name: string; tracking_code: string }[] };
    type M = { amount: number; divisor: number; currency_code: string };
    const r = await etsyApi<{ results: R[] }>(`/shops/${await shopId()}/receipts?min_created=${Math.floor(since.getTime() / 1000)}&limit=100&was_paid=true`);
    return r.results.map((o): NormalizedOrder => ({
      externalId: String(o.receipt_id),
      number: `#${o.receipt_id}`,
      createdAt: new Date(o.created_timestamp * 1000).toISOString(),
      customerLabel: [o.city, o.state].filter(Boolean).join(", ") || "Customer",
      items: o.transactions.map((t) => ({ sku: t.sku, title: t.title, quantity: t.quantity, unitPrice: money(t.price), size: t.variations.find((v) => /size/i.test(v.formatted_name))?.formatted_value, color: t.variations.find((v) => /colou?r/i.test(v.formatted_name))?.formatted_value })),
      subtotal: money(o.subtotal),
      shipping: money(o.total_shipping_cost),
      total: money(o.grandtotal),
      currency: o.grandtotal.currency_code,
      status: /canceled|cancelled/i.test(o.status) ? "cancelled" : /refund/i.test(o.status) ? "refunded" : o.is_shipped ? "shipped" : "paid",
      tracking: o.shipments.map((s) => ({ carrier: s.carrier_name, number: s.tracking_code })),
    }));
  },
};
