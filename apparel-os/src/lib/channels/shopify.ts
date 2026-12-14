import "server-only";
// Shopify Admin GraphQL API. Auth: X-Shopify-Access-Token (custom app, Admin API access token).
// Scopes needed: write_products, read_products, read_orders, write_publications (to publish to Online Store).
import { getSecret } from "../secrets";
import { http, ChannelError } from "./http";
import type { ChannelAdapter, NormalizedOrder, PublishResult } from "./types";

const VERSION = () => process.env.SHOPIFY_API_VERSION ?? "2025-10";
async function cfg() {
  const domain = (await getSecret("SHOPIFY_STORE_DOMAIN"))?.replace(/^https?:\/\//, "").replace(/\/$/, "");
  const token = await getSecret("SHOPIFY_ADMIN_TOKEN");
  return domain && token ? { domain, token } : null;
}
async function gql<T>(query: string, variables: Record<string, unknown> = {}): Promise<T> {
  const c = await cfg();
  if (!c) throw new ChannelError("Shopify is not configured", undefined, true);
  const res = await http<{ data?: T; errors?: { message: string }[] }>(`https://${c.domain}/admin/api/${VERSION()}/graphql.json`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Shopify-Access-Token": c.token },
    body: JSON.stringify({ query, variables }),
    perMinute: 40,
  });
  if (res.errors?.length) throw new ChannelError(`Shopify: ${res.errors.map((e) => e.message).join("; ")}`);
  return res.data as T;
}
const adminUrl = async (gid: string) => {
  const c = await cfg();
  return c ? `https://${c.domain}/admin/products/${gid.split("/").pop()}` : undefined;
};

export const shopify: ChannelAdapter = {
  channel: "shopify",
  label: "Shopify",
  secrets: [
    { key: "SHOPIFY_STORE_DOMAIN", label: "Store domain", help: "your-store.myshopify.com", secret: false },
    { key: "SHOPIFY_ADMIN_TOKEN", label: "Admin API access token", help: "Settings → Apps → Develop apps → your app → API credentials (shpat_…)", secret: true },
  ],
  async configured() {
    return Boolean(await cfg());
  },
  async test() {
    const d = await gql<{ shop: { name: string; myshopifyDomain: string; primaryDomain: { url: string } } }>(`{ shop { name myshopifyDomain primaryDomain { url } } }`);
    return { ok: true, account: d.shop.name, detail: `Connected to ${d.shop.myshopifyDomain} (${d.shop.primaryDomain.url})` };
  },
  async findBySku(sku) {
    const d = await gql<{ productVariants: { nodes: { product: { id: string; onlineStoreUrl: string | null; status: string } }[] } }>(`query($q:String!){ productVariants(first:1, query:$q){ nodes { product { id onlineStoreUrl status } } } }`, { q: `sku:${sku}` });
    const p = d.productVariants.nodes[0]?.product;
    return p ? { externalId: p.id, liveUrl: p.onlineStoreUrl ?? undefined, adminUrl: await adminUrl(p.id), state: p.onlineStoreUrl ? "live" : "channel_draft" } : null;
  },
  async publish(p, l, opts): Promise<PublishResult> {
    const input = {
      ...(opts.existingId ? { id: opts.existingId } : {}),
      title: l.title,
      descriptionHtml: l.description.split("\n\n").map((para) => `<p>${para.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/\n/g, "<br/>")}</p>`).join(""),
      productType: "T-Shirt",
      vendor: process.env.BRAND_NAME ?? "Graphic Tee AI",
      tags: l.tags,
      status: opts.activate ? "ACTIVE" : "DRAFT",
      seo: { title: l.seoTitle, description: l.seoDescription },
      productOptions: [
        { name: "Size", values: p.sizes.map((name) => ({ name })) },
        { name: "Color", values: p.colors.map((c) => ({ name: c.name })) },
      ],
      variants: p.variants.map((v) => ({ sku: v.sku, price: v.price.toFixed(2), optionValues: [{ optionName: "Size", name: v.size }, { optionName: "Color", name: v.color }] })),
      files: opts.imageUrls.map((u) => ({ originalSource: u, contentType: "IMAGE" })),
    };
    const d = await gql<{ productSet: { product: { id: string; handle: string } | null; userErrors: { field: string[]; message: string }[] } }>(
      `mutation($input: ProductSetInput!){ productSet(input:$input, synchronous:true){ product { id handle } userErrors { field message } } }`,
      { input },
    );
    if (d.productSet.userErrors.length || !d.productSet.product) throw new ChannelError(`Shopify productSet: ${d.productSet.userErrors.map((e) => `${e.field?.join(".")}: ${e.message}`).join("; ")}`, 422, true);
    const id = d.productSet.product.id;
    let note: string | undefined;
    if (opts.activate) {
      const pubs = await gql<{ publications: { nodes: { id: string; name: string }[] } }>(`{ publications(first:20){ nodes { id name } } }`);
      const online = pubs.publications.nodes.find((n) => /online store/i.test(n.name));
      if (online) {
        const r = await gql<{ publishablePublish: { userErrors: { message: string }[] } }>(`mutation($id:ID!,$pub:ID!){ publishablePublish(id:$id, input:[{publicationId:$pub}]){ userErrors { message } } }`, { id, pub: online.id });
        if (r.publishablePublish.userErrors.length) note = `Online Store publish: ${r.publishablePublish.userErrors.map((e) => e.message).join("; ")}`;
      } else note = "No Online Store sales channel found — product is active but not on the storefront";
    }
    const after = await gql<{ product: { onlineStoreUrl: string | null } }>(`query($id:ID!){ product(id:$id){ onlineStoreUrl } }`, { id });
    const liveUrl = after.product.onlineStoreUrl ?? undefined;
    return { externalId: id, liveUrl, adminUrl: await adminUrl(id), state: liveUrl ? "live" : "channel_draft", note };
  },
  async pause(externalId) {
    const d = await gql<{ productUpdate: { userErrors: { message: string }[] } }>(`mutation($p: ProductUpdateInput!){ productUpdate(product:$p){ userErrors { message } } }`, { p: { id: externalId, status: "DRAFT" } });
    if (d.productUpdate.userErrors.length) throw new ChannelError(d.productUpdate.userErrors.map((e) => e.message).join("; "));
  },
  async fetchOrders(since) {
    type O = { id: string; name: string; createdAt: string; displayFinancialStatus: string; displayFulfillmentStatus: string; cancelledAt: string | null; totalPriceSet: M; subtotalPriceSet: M; totalShippingPriceSet: M; shippingAddress: { city: string | null; provinceCode: string | null } | null; lineItems: { nodes: { sku: string | null; title: string; quantity: number; variantTitle: string | null; originalUnitPriceSet: M }[] }; fulfillments: { status: string; trackingInfo: { company: string | null; number: string | null; url: string | null }[] }[] };
    type M = { shopMoney: { amount: string; currencyCode: string } };
    const d = await gql<{ orders: { nodes: O[] } }>(
      `query($q:String!){ orders(first:100, query:$q, sortKey:CREATED_AT, reverse:true){ nodes { id name createdAt displayFinancialStatus displayFulfillmentStatus cancelledAt totalPriceSet{shopMoney{amount currencyCode}} subtotalPriceSet{shopMoney{amount currencyCode}} totalShippingPriceSet{shopMoney{amount currencyCode}} shippingAddress{ city provinceCode } lineItems(first:50){ nodes { sku title quantity variantTitle originalUnitPriceSet{shopMoney{amount currencyCode}} } } fulfillments { status trackingInfo { company number url } } } } }`,
      { q: `created_at:>=${since.toISOString()}` },
    );
    return d.orders.nodes.map((o): NormalizedOrder => {
      const tracking = o.fulfillments.flatMap((f) => f.trackingInfo.map((t) => ({ carrier: t.company ?? undefined, number: t.number ?? undefined, url: t.url ?? undefined })));
      const status: NormalizedOrder["status"] = o.cancelledAt ? "cancelled" : /REFUNDED/.test(o.displayFinancialStatus) ? "refunded" : o.displayFulfillmentStatus === "FULFILLED" ? "shipped" : /PAID|PARTIALLY/.test(o.displayFinancialStatus) ? (o.displayFulfillmentStatus === "IN_PROGRESS" ? "in_production" : "paid") : "paid";
      return {
        externalId: o.id,
        number: o.name,
        createdAt: o.createdAt,
        customerLabel: [o.shippingAddress?.city, o.shippingAddress?.provinceCode].filter(Boolean).join(", ") || "Customer",
        items: o.lineItems.nodes.map((li) => {
          const [size, color] = (li.variantTitle ?? "").split(" / ");
          return { sku: li.sku ?? "", title: li.title, quantity: li.quantity, unitPrice: Number(li.originalUnitPriceSet.shopMoney.amount), size, color };
        }),
        subtotal: Number(o.subtotalPriceSet.shopMoney.amount),
        shipping: Number(o.totalShippingPriceSet.shopMoney.amount),
        total: Number(o.totalPriceSet.shopMoney.amount),
        currency: o.totalPriceSet.shopMoney.currencyCode,
        status,
        tracking,
      };
    });
  },
};
