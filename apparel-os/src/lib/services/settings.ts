import "server-only";
import { db, now } from "../db";
import type { AppSettings } from "../types";
import { DEFAULT_FINANCE } from "../engine/finance";

export const DEFAULT_SETTINGS: AppSettings = {
  id: "app",
  brandName: "Graphic Tee AI",
  dailyOrderTarget: 100,
  budgets: { aiDailyUsd: 10, aiMonthlyUsd: 150, designsPerDay: 100, listingFeesMonthlyUsd: 0, adsMonthlyUsd: 0, fulfillmentReserveUsd: 500 },
  permissions: { autoPublishApproved: false, allowListingFees: false, allowPaidAds: false, allowAiGeneration: true },
  finance: DEFAULT_FINANCE,
  mobile: { autoAdvance: true, swipeGestures: true },
  approvalTokenHours: 72,
  disclosures: {
    ai: "Design created by our studio with the help of AI design tools and reviewed by a person before release.",
    production: "Made to order: printed and shipped by our production partner, Tapstitch.",
  },
  updatedAt: new Date(0).toISOString(),
};

export async function getSettings(): Promise<AppSettings> {
  const s = await db.get<AppSettings>("settings", "app");
  if (!s) return DEFAULT_SETTINGS;
  return { ...DEFAULT_SETTINGS, ...s, budgets: { ...DEFAULT_SETTINGS.budgets, ...s.budgets }, permissions: { ...DEFAULT_SETTINGS.permissions, ...s.permissions }, finance: { ...DEFAULT_SETTINGS.finance, ...s.finance }, mobile: { ...DEFAULT_SETTINGS.mobile, ...s.mobile }, disclosures: { ...DEFAULT_SETTINGS.disclosures, ...s.disclosures } };
}
export async function saveSettings(patch: Partial<AppSettings>): Promise<AppSettings> {
  const cur = await getSettings();
  const next: AppSettings = {
    ...cur,
    ...patch,
    budgets: { ...cur.budgets, ...patch.budgets },
    permissions: { ...cur.permissions, ...patch.permissions },
    finance: { ...cur.finance, ...patch.finance },
    mobile: { ...cur.mobile, ...patch.mobile },
    disclosures: { ...cur.disclosures, ...patch.disclosures },
    id: "app",
    updatedAt: now(),
  };
  // hard rule: ad spend stays 0 unless paid ads are explicitly allowed
  if (!next.permissions.allowPaidAds) next.budgets.adsMonthlyUsd = 0;
  if (!next.permissions.allowListingFees) next.budgets.listingFeesMonthlyUsd = 0;
  await db.upsert("settings", next);
  return next;
}
