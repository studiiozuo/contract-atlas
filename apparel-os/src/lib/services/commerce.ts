import "server-only";
import { z } from "zod";
import { db, newId, now } from "../db";
import type { Channel, ChannelListing, Design, DesignVersion, FulfillmentEvent, Order, OrderItem, Product, SalesMetric, StoreConnection, SupplierMapping } from "../types";
import { enqueue, PermanentError, registerHandler } from "../agents/queue";
import { emit, notify, audit } from "./events";
import { getSettings, saveSettings } from "./settings";
import { getGarment, areaFor } from "./catalog";
import { setStatus } from "./designs";
import { buildListing, validateListing } from "../engine/listing";
import { contribution } from "../engine/finance";
import { ADAPTERS, CHANNELS } from "../channels";
import { ChannelError } from "../channels/http";
import { signedAssetPath } from "../storage";
import { aiConfigured, structured, GUARDRAILS } from "../ai/claude";
import { canSpendAi, recordExpense } from "./budget";
import { links } from "../links";
import { dayKey } from "../format";

export async function appOrigin() {
  return process.env.APP_URL?.replace(/\/$/, "") ?? (await getSettings()).appOrigin ?? "http://localhost:3100";
}
export async function rememberOrigin(origin: string) {
  if (process.env.APP_URL) return;
  const s = await getSettings();
  if (s.appOrigin !== origin) await saveSettings({ appOrigin: origin });
}

// ───────────────────────────────────────────────────────────── merchandising (agent 07)
const CopySchema = z.object({ description: z.string().describe("2 short paragraphs, factual about the garment, no invented claims"), keywords: z.array(z.string()).describe("10-13 buyer search phrases, lowercase, max 20 chars each") });

registerHandler("product.prepare", async (input, ctx) => {
  const { designId, versionId } = input as { designId: string; versionId: string };
  const d = await db.get<Design>("designs", designId);
  const v = await db.get<DesignVersion>("design_versions", versionId);
  if (!d || !v) throw new PermanentError("Design/version not found");
  if (!v.locked || d.approvedVersionId !== v.id) throw new PermanentError("Version is not the approved, locked version");
  const g = await getGarment(d.garmentId);
  const settings = await getSettings();
  await ctx.progress(1, 4, "Pricing & variants");
  const code = d.id.slice(-6).toUpperCase();
  const sku = `GT-${code}-${g.garmentType === "oversized_tee" ? "OV" : g.garmentType === "heavyweight_tee" ? "HW" : "ST"}`;
  const retail = d.economics.retailPrice || settings.finance.retailPrice;
  const variants = g.colors.flatMap((c) => g.sizes.map((s) => ({ sku: `${sku}-${c.name.replace(/[^A-Za-z]/g, "").slice(0, 3).toUpperCase()}-${s}`, size: s, color: c.name, colorHex: c.hex, price: ["2XL", "3XL"].includes(s) ? +(retail + 3).toFixed(2) : retail })));
  let description = `${v.concept.headline}${v.concept.subline ? ` — ${v.concept.subline}` : ""}. An original ${v.concept.style.replace(/_/g, " ")} graphic printed on the ${g.name.replace(/ \(template\)/, "")}.\n\nPrinted to order with a ${areaFor(g, v.concept.placement).widthIn}" × ${areaFor(g, v.concept.placement).heightIn}" ${v.concept.placement} print.`;
  let keywords = [...new Set([v.concept.headline.toLowerCase(), ...d.tags.filter((t) => !t.startsWith("variation-of")).map((t) => t.toLowerCase()), "graphic tee", "streetwear shirt"])].slice(0, 13);
  if (aiConfigured() && (await canSpendAi("merchandising")).ok) {
    await ctx.progress(2, 4, "Writing copy (Claude)");
    try {
      const { data, usage } = await structured({ system: `You write e-commerce copy for an original graphic tee brand. ${GUARDRAILS}`, prompt: `Product: ${v.concept.headline} / ${v.concept.subline ?? ""}. Style: ${v.concept.style}. Garment: ${g.name}. Category: ${d.tags[0]}. Do not claim fabric weight, materials or fit details beyond: "${g.name}".`, schema: CopySchema, effort: "low", maxTokens: 3000 });
      ctx.cost(usage.costUsd);
      await recordExpense({ category: "ai", amountUsd: usage.costUsd, agentId: "merchandising", jobId: ctx.task.id, note: `Copy for ${d.id}` });
      description = data.description;
      keywords = [...new Set(data.keywords.map((k) => k.toLowerCase().slice(0, 20)))].slice(0, 13);
    } catch {
      /* template copy stays */
    }
  }
  const images = [v.mockups.flat, v.mockups.front ?? v.mockups.back, v.mockups.closeup, ...Object.values(v.mockups.colors ?? {}), ...(v.mockups.lifestyle ?? [])].filter((x): x is string => !!x);
  const existing = d.productId ? await db.get<Product>("products", d.productId) : null;
  const product: Product = {
    id: existing?.id ?? newId("prd_"),
    designId: d.id,
    versionId: v.id,
    garmentId: g.id,
    collectionId: d.collectionId,
    name: d.name,
    sku,
    status: "supplier_mapping",
    sizes: g.sizes,
    colors: g.colors,
    printLocations: [v.concept.placement],
    productionCost: g.baseCost,
    shippingCost: g.shippingCost,
    retailPrice: retail,
    feesPct: settings.finance.feesPct,
    contribution: contribution(retail, g.baseCost, g.shippingCost, settings.finance.feesPct),
    costVerified: g.verified,
    description,
    seoKeywords: keywords,
    sizeChart: g.sizeChart,
    imageAssetIds: images,
    variants,
    createdAt: existing?.createdAt ?? now(),
    updatedAt: now(),
  };
  await db.upsert("products", product);
  await setStatus(d.id, "supplier_mapping", { productId: product.id });
  await ctx.progress(3, 4, "Supplier mapping queue");
  await createMapping(product, v);
  await ctx.progress(4, 4, "Listing drafts");
  for (const ch of CHANNELS) await upsertDraftListing(product, ch);
  await emit({ agentId: "merchandising", taskId: ctx.task.id, type: "product.created", level: "success", message: `Product record created: ${product.name} (${product.sku}, ${variants.length} variants)`, entity: { kind: "product", id: product.id }, href: links.product(product.id) });
  return { productId: product.id };
});

export async function upsertDraftListing(product: Product, channel: Channel) {
  const s = await getSettings();
  const g = await getGarment(product.garmentId);
  const existing = (await db.list<ChannelListing>("channel_listings")).find((l) => l.productId === product.id && l.channel === channel);
  if (existing && ["live", "publishing", "channel_draft"].includes(existing.status)) return existing;
  const payload = buildListing(channel, product, { brand: s.brandName, disclosures: s.disclosures, garmentName: g.name.replace(/ \(template\)/, "") });
  const l: ChannelListing = { id: existing?.id ?? newId("lst_"), productId: product.id, channel, status: "draft", idempotencyKey: existing?.idempotencyKey ?? `${product.id}:${channel}`, payload: existing?.payload ?? payload, validation: [], attempts: existing?.attempts ?? 0, createdAt: existing?.createdAt ?? now(), updatedAt: now(), externalId: existing?.externalId };
  await db.upsert("channel_listings", l);
  return l;
}

// ───────────────────────────────────────────────────────────── supplier mapping (agent 09, assisted)
async function createMapping(product: Product, v: DesignVersion) {
  const g = await getGarment(product.garmentId);
  const area = areaFor(g, v.concept.placement);
  const existing = (await db.list<SupplierMapping>("supplier_mappings")).find((m) => m.productId === product.id && m.versionId === v.id);
  if (existing) return existing;
  const m: SupplierMapping = {
    id: newId("map_"),
    designId: product.designId,
    versionId: v.id,
    productId: product.id,
    garmentId: g.id,
    supplier: "tapstitch",
    status: "assisted_setup",
    channelsLinked: [],
    placement: v.concept.placement,
    printFileAssetId: v.artworkAssetId,
    instructions: [
      `Open Tapstitch → Product Catalog and select "${g.name.replace(/ \(template\)/, "")}"${g.supplierProductId ? ` (Tapstitch ID ${g.supplierProductId})` : ""}.`,
      `Upload the print file (transparent PNG, ${v.qc?.width}×${v.qc?.height}px @ ${v.qc?.dpi ?? 300} DPI) to the ${area.placement} print area (${area.widthIn}" × ${area.heightIn}").`,
      area.placement === "chest" ? "Align to the wearer's left chest, about 3\" below the collar seam." : "Center horizontally; top of artwork ~3\" below the collar seam. Do not scale above 100%.",
      `Enable colours: ${product.colors.map((c) => c.name).join(", ")}. Enable sizes: ${product.sizes.join(", ")}.`,
      `Set SKU prefix ${product.sku} so storefront orders map back to this product.`,
      "Push/sync the product to your connected stores from Tapstitch (Etsy / Shopify / WooCommerce) OR link it to the listing this app publishes.",
      "Copy the Tapstitch product reference here and confirm each checklist item.",
    ],
    checks: [
      { label: "Garment matches the verified catalog item", passed: false },
      { label: "Print file uploaded at 100% scale in the correct placement", passed: false },
      { label: "Colours and sizes enabled as listed", passed: false },
      { label: "Store fulfillment connection active in Tapstitch", passed: false },
      { label: "Cost in Tapstitch matches the product record", passed: false },
    ],
    createdAt: now(),
  };
  await db.upsert("supplier_mappings", m);
  await notify({ kind: "ready_to_publish", title: `Supplier setup needed: ${product.name}`, body: "Download the print file and set the product up in Tapstitch, then verify the mapping.", links: [{ label: "Fulfillment queue", href: `/fulfillment?mapping=${m.id}` }, { label: "Product", href: links.product(product.id) }] });
  return m;
}

export async function verifyMapping(opts: { mappingId: string; tapstitchRef: string; checks: boolean[]; channels: Channel[]; actor: string; notes?: string }) {
  const m = await db.get<SupplierMapping>("supplier_mappings", opts.mappingId);
  if (!m) throw new PermanentError("Mapping not found");
  const g = await getGarment(m.garmentId);
  if (!g.verified) throw new PermanentError(`Garment "${g.name}" is not verified. Verify it against the Tapstitch catalog first (Fulfillment → Garment catalog).`);
  if (!opts.tapstitchRef.trim()) throw new PermanentError("Enter the Tapstitch product reference");
  if (opts.checks.length !== m.checks.length || opts.checks.some((c) => !c)) throw new PermanentError("Every checklist item must be confirmed");
  const p = await db.get<Product>("products", m.productId);
  const d = await db.get<Design>("designs", m.designId);
  if (!p || !d) throw new PermanentError("Product or design missing");
  if (d.approvedVersionId !== m.versionId) throw new PermanentError("Design was revised after this mapping was created — the new version needs approval and a new mapping");
  const next: SupplierMapping = { ...m, status: "verified", tapstitchProductRef: opts.tapstitchRef.trim(), checks: m.checks.map((c) => ({ ...c, passed: true })), channelsLinked: opts.channels, verifiedAt: now(), verifiedBy: opts.actor, notes: opts.notes };
  await db.upsert("supplier_mappings", next);
  await db.upsert("products", { ...p, status: "ready_to_publish", productionCost: g.baseCost, shippingCost: g.shippingCost, costVerified: true, contribution: contribution(p.retailPrice, g.baseCost, g.shippingCost, p.feesPct), updatedAt: now() });
  await setStatus(d.id, "ready_to_publish");
  await audit(opts.actor, "mapping.verified", { kind: "product", id: p.id }, `Tapstitch ref ${next.tapstitchProductRef}`);
  await emit({ agentId: "fulfillment", type: "mapping.verified", level: "success", message: `Supplier mapping verified: ${p.name} → Tapstitch ${next.tapstitchProductRef}`, entity: { kind: "product", id: p.id }, href: links.product(p.id) });
  await notify({ kind: "ready_to_publish", title: `Ready to publish: ${p.name}`, body: "Supplier mapping verified. Review the channel listings and publish.", links: [{ label: "Publisher", href: `/publisher?product=${p.id}` }] });
  const s = await getSettings();
  if (s.permissions.autoPublishApproved) for (const l of (await db.list<ChannelListing>("channel_listings")).filter((x) => x.productId === p.id)) await requestPublish(l.id, "auto-publish", false);
  return next;
}

// ───────────────────────────────────────────────────────────── publishing (agent 08)
export async function validateForPublish(l: ChannelListing, activate: boolean) {
  const s = await getSettings();
  const p = await db.get<Product>("products", l.productId);
  const d = p ? await db.get<Design>("designs", p.designId) : null;
  const v = p ? await db.get<DesignVersion>("design_versions", p.versionId) : null;
  const mapping = p ? (await db.list<SupplierMapping>("supplier_mappings")).find((m) => m.productId === p.id && m.versionId === p.versionId) : undefined;
  const adapter = ADAPTERS[l.channel];
  const conn = await db.get<StoreConnection>("store_connections", l.channel);
  const checks = [
    { label: "Human design approval", passed: !!d?.approvedVersionId, detail: d?.approvedVersionId ? "Approved" : "Not approved" },
    { label: "Approved artwork version (locked)", passed: !!v?.locked && d?.approvedVersionId === p?.versionId, detail: v ? `v${v.number}${v.locked ? " locked" : ""}` : "missing" },
    { label: "Print-file specifications (QC)", passed: !!v?.qc?.passed || (!!v?.qc && v.qc.checks.every((c) => !c.mandatory || c.passed || c.id === "ip")), detail: v?.qc ? `QC ${v.qc.score}/100` : "No QC" },
    { label: "Supplier mapping verified", passed: mapping?.status === "verified", detail: mapping ? mapping.status : "No mapping" },
    { label: "Store connection", passed: await adapter.configured(), detail: conn?.status === "verified" ? `Verified ${conn.account ?? ""}` : (await adapter.configured()) ? "Configured (not yet tested)" : "Not configured — Integrations" },
    ...validateListing(l.channel, l.payload),
    ...(l.channel === "etsy" && activate ? [{ label: "Listing fee authorised", passed: s.permissions.allowListingFees, detail: s.permissions.allowListingFees ? "Allowed in Settings" : "Etsy activation costs a fee — allow it in Settings, or publish as draft" }] : []),
  ];
  return checks;
}

export async function requestPublish(listingId: string, actor: string, activate = true) {
  const l = await db.get<ChannelListing>("channel_listings", listingId);
  if (!l) throw new PermanentError("Listing not found");
  const checks = await validateForPublish(l, activate);
  await db.upsert("channel_listings", { ...l, validation: checks, updatedAt: now() });
  const failed = checks.filter((c) => !c.passed);
  if (failed.length) return { ok: false as const, failed };
  await db.upsert("channel_listings", { ...l, validation: checks, status: "validating", error: undefined, updatedAt: now() });
  const t = await enqueue("listing.publish", { listingId, activate }, { entity: { kind: "listing", id: listingId }, label: `Publish to ${ADAPTERS[l.channel].label}`, idempotencyKey: `pub:${l.idempotencyKey}:${l.attempts}` });
  await audit(actor, "listing.publish_requested", { kind: "listing", id: listingId }, `${l.channel}${activate ? " (live)" : " (draft)"}`);
  return { ok: true as const, taskId: t.id };
}

registerHandler("listing.publish", async (input, ctx) => {
  const { listingId, activate } = input as { listingId: string; activate: boolean };
  const l = await db.get<ChannelListing>("channel_listings", listingId);
  if (!l) throw new PermanentError("Listing not found");
  const checks = await validateForPublish(l, activate);
  if (checks.some((c) => !c.passed)) {
    await db.upsert("channel_listings", { ...l, status: "failed", validation: checks, error: "Validation failed", updatedAt: now() });
    throw new PermanentError(`Validation failed: ${checks.filter((c) => !c.passed).map((c) => c.label).join(", ")}`);
  }
  const p = (await db.get<Product>("products", l.productId))!;
  await db.upsert("channel_listings", { ...l, status: "publishing", attempts: l.attempts + 1, updatedAt: now() });
  await setStatus(p.designId, "publishing");
  await ctx.progress(1, 3, "Preparing images");
  const origin = await appOrigin();
  const imageUrls = await Promise.all(l.payload.imageAssetIds.slice(0, 10).map(async (id) => origin + (await signedAssetPath(id, { ttlSec: 7 * 86400 }))));
  const adapter = ADAPTERS[l.channel];
  try {
    await ctx.progress(2, 3, `Calling ${adapter.label}`);
    // Idempotency: reuse the stored external ID, or find an existing product by SKU before creating.
    const existing = l.externalId ? { externalId: l.externalId } : await adapter.findBySku(p.sku);
    const res = await adapter.publish(p, l.payload, { imageUrls, activate, existingId: existing?.externalId });
    const live = res.state === "live";
    await db.upsert("channel_listings", { ...l, status: live ? "live" : "channel_draft", externalId: res.externalId, liveUrl: res.liveUrl, adminUrl: res.adminUrl, error: res.note, publishedAt: live ? now() : l.publishedAt, attempts: l.attempts + 1, validation: checks, updatedAt: now() });
    const all = (await db.list<ChannelListing>("channel_listings")).filter((x) => x.productId === p.id);
    const anyLive = all.some((x) => x.id === l.id ? live : x.status === "live");
    await db.upsert("products", { ...p, status: anyLive ? "published" : "ready_to_publish", updatedAt: now() });
    await setStatus(p.designId, anyLive ? "published" : "ready_to_publish");
    await emit({ agentId: "publishing", taskId: ctx.task.id, type: live ? "product.published" : "listing.drafted", level: live ? "success" : "info", message: live ? `Product published on ${adapter.label}: ${p.name}` : `Draft created on ${adapter.label}: ${p.name}${res.note ? ` — ${res.note}` : ""}`, entity: { kind: "product", id: p.id }, href: res.liveUrl ?? links.product(p.id) });
    if (live) await notify({ kind: "published", title: `Live on ${adapter.label}: ${p.name}`, body: res.note ?? "Listing is live.", links: [{ label: "View live product", href: res.liveUrl! }, { label: "Product", href: links.product(p.id) }] });
    await ctx.progress(3, 3, live ? "Live" : "Draft on channel");
    return { externalId: res.externalId, liveUrl: res.liveUrl };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    await db.upsert("channel_listings", { ...l, status: "failed", error: msg, attempts: l.attempts + 1, updatedAt: now() });
    await setStatus(p.designId, "ready_to_publish");
    if (e instanceof ChannelError && e.permanent) throw new PermanentError(msg);
    throw e;
  }
});

export async function pauseListing(listingId: string, actor: string) {
  const l = await db.get<ChannelListing>("channel_listings", listingId);
  if (!l?.externalId) throw new PermanentError("Listing is not on the channel");
  await ADAPTERS[l.channel].pause(l.externalId);
  await db.upsert("channel_listings", { ...l, status: "paused", updatedAt: now() });
  await audit(actor, "listing.paused", { kind: "listing", id: l.id }, l.channel);
}
registerHandler("listing.pause", async (input) => {
  await pauseListing((input as { listingId: string }).listingId, "agent");
});

// ───────────────────────────────────────────────────────────── orders (agent 09)
export async function syncOrders(opts: { days?: number } = {}) {
  const since = new Date(Date.now() - (opts.days ?? 14) * 86400_000);
  const products = await db.list<Product>("products");
  const mappings = (await db.list<SupplierMapping>("supplier_mappings")).filter((m) => m.status === "verified");
  const existing = await db.list<Order>("orders");
  const results: Record<string, string> = {};
  let created = 0;
  for (const ch of CHANNELS) {
    const ad = ADAPTERS[ch];
    if (!(await ad.configured())) {
      results[ch] = "not configured";
      continue;
    }
    try {
      const orders = await ad.fetchOrders(since);
      for (const o of orders) {
        // Duplicate prevention: one record per (channel, external id), deterministic primary key.
        const id = `ord_${ch}_${o.externalId.replace(/[^A-Za-z0-9]/g, "").slice(-24)}`;
        const prev = existing.find((x) => x.id === id);
        const items: OrderItem[] = o.items.map((it) => {
          const prod = products.find((p) => p.variants.some((v) => v.sku === it.sku) || (it.sku && it.sku.startsWith(p.sku)));
          return { ...it, productId: prod?.id, designId: prod?.designId, mapped: !!prod && mappings.some((m) => m.productId === prod.id) };
        });
        const exceptions = items.filter((i) => !i.mapped).map((i) => `No verified Tapstitch mapping for SKU "${i.sku || "(none)"}" (${i.title})`);
        const status = exceptions.length && o.status === "paid" ? "exception" : o.status;
        const order: Order = { id, channel: ch, externalId: o.externalId, number: o.number, createdAt: o.createdAt, customerLabel: o.customerLabel, items, subtotal: o.subtotal, shipping: o.shipping, total: o.total, currency: o.currency, status, tracking: o.tracking, exceptions, syncedAt: now() };
        await db.upsert("orders", order);
        if (!prev) {
          created++;
          await fEvent(id, "received", `Order ${o.number} received on ${ad.label} (${items.reduce((a, i) => a + i.quantity, 0)} item(s))`, ch);
          await emit({ agentId: "fulfillment", type: "order.received", level: "success", message: `Customer order received: ${o.number} on ${ad.label} — $${o.total.toFixed(2)}`, entity: { kind: "order", id }, href: links.order(id) });
          await notify({ kind: "order", title: `New order ${o.number}`, body: `$${o.total.toFixed(2)} on ${ad.label}`, links: [{ label: "Open order", href: links.order(id) }] });
          if (exceptions.length) await notify({ kind: "fulfillment_error", title: `Fulfillment exception ${o.number}`, body: exceptions.join("; "), links: [{ label: "Open order", href: links.order(id) }] });
        } else if (prev.status !== order.status) {
          await fEvent(id, order.status === "shipped" ? "shipped" : order.status === "in_production" ? "in_production" : order.status === "exception" ? "exception" : "note", `Status ${prev.status} → ${order.status}${order.tracking[0]?.number ? ` · tracking ${order.tracking[0].number}` : ""}`, ch);
          if (order.status === "shipped") await emit({ agentId: "fulfillment", type: "order.shipped", level: "success", message: `Product shipped: ${o.number}${order.tracking[0]?.number ? ` (${order.tracking[0].carrier ?? ""} ${order.tracking[0].number})` : ""}`, entity: { kind: "order", id }, href: links.order(id) });
        }
      }
      results[ch] = `${orders.length} order(s) since ${dayKey(since)}`;
      await db.upsert("store_connections", { ...((await db.get<StoreConnection>("store_connections", ch)) ?? { id: ch, status: "configured" }), lastTestedAt: now() } as StoreConnection);
    } catch (e) {
      results[ch] = `error: ${e instanceof Error ? e.message : e}`;
      await emit({ agentId: "fulfillment", type: "orders.sync_error", level: "error", message: `Order sync failed for ${ad.label}: ${results[ch]}`, href: "/integrations" });
    }
  }
  await computeMetrics();
  return { created, results };
}
async function fEvent(orderId: string, type: FulfillmentEvent["type"], detail: string, source: string) {
  await db.upsert("fulfillment_events", { id: newId("fev_"), orderId, at: now(), type, detail, source } satisfies FulfillmentEvent);
}
registerHandler("orders.sync", async (_input, ctx) => {
  await ctx.progress(0, 1, "Polling storefronts");
  return syncOrders();
});

/** Daily sales metrics from real orders only (demo orders excluded). */
export async function computeMetrics() {
  const orders = (await db.list<Order>("orders")).filter((o) => !o.demo && o.status !== "cancelled");
  const byDay = new Map<string, SalesMetric>();
  for (const o of orders) {
    const k = dayKey(o.createdAt);
    const m = byDay.get(k) ?? { id: k, date: k, orders: 0, revenue: 0, units: 0, refunds: 0, byChannel: {}, computedAt: now() };
    m.orders += 1;
    m.revenue += o.status === "refunded" ? 0 : o.total;
    m.units += o.items.reduce((a, i) => a + i.quantity, 0);
    if (o.status === "refunded") m.refunds += 1;
    const c = (m.byChannel[o.channel] ??= { orders: 0, revenue: 0 });
    c.orders += 1;
    c.revenue += o.status === "refunded" ? 0 : o.total;
    byDay.set(k, m);
  }
  await db.upsertMany("sales_metrics", [...byDay.values()]);
  return [...byDay.values()];
}
