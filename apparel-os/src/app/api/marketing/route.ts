import { route, body, actorOf } from "@/lib/api";
import { HttpError, requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import type { MarketingAsset, Product } from "@/lib/types";
import { enqueue } from "@/lib/agents/queue";
import { audit } from "@/lib/services/events";
import { getSettings } from "@/lib/services/settings";
import { signedAssetPath } from "@/lib/storage";

export const GET = route(async () => {
  await requireRole("viewer");
  const assets = (await db.list<MarketingAsset>("marketing_assets")).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const products = await db.list<Product>("products");
  const s = await getSettings();
  return {
    paidAdsAllowed: s.permissions.allowPaidAds,
    adsBudget: s.budgets.adsMonthlyUsd,
    products: products.map((p) => ({ id: p.id, name: p.name, status: p.status })),
    assets: await Promise.all(assets.map(async (a) => ({ ...a, productName: products.find((p) => p.id === a.productId)?.name, mediaUrls: await Promise.all(a.mediaAssetIds.map((m) => signedAssetPath(m))) }))),
  };
});
export const POST = route(async (req) => {
  const u = await requireRole("editor");
  const b = await body<{ action: "generate" | "approve" | "reject" | "posted" | "update"; id?: string; productId?: string; title?: string; body?: string }>(req);
  if (b.action === "generate") {
    if (!b.productId) throw new HttpError(400, "Choose a product");
    return { task: await enqueue("marketing.generate", { productId: b.productId }, { entity: { kind: "product", id: b.productId }, label: "Generate marketing content" }) };
  }
  const a = b.id ? await db.get<MarketingAsset>("marketing_assets", b.id) : null;
  if (!a) throw new HttpError(404, "Asset not found");
  const status = b.action === "approve" ? "approved" : b.action === "reject" ? "rejected" : b.action === "posted" ? "published" : a.status;
  await db.upsert("marketing_assets", { ...a, status, title: b.title ?? a.title, body: b.body ?? a.body });
  await audit(actorOf(u), `marketing.${b.action}`, { kind: "campaign", id: a.id });
  return { ok: true };
});
