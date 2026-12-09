import { expect, type Page } from "@playwright/test";

/** Pretend the server has a Google key so the app can run in live mode with mocked routes. */
export async function mockLiveStatus(page: Page, extra: Record<string, unknown> = {}) {
  const day = new Date().toISOString().slice(0, 10);
  await page.route("**/api/status", (route) =>
    route.fulfill({
      json: {
        places: true, mapsBrowserKey: false, mapId: false, anthropic: false, anthropicModel: null, supabase: false, supabaseAdmin: false,
        usage: { today: { requests: 0, cost: 0 }, month: { requests: 0, cost: 0 }, bySku: {}, daily: [{ date: day, cost: 0, requests: 0 }], limits: { dailyBudget: 5, monthlyBudget: 25, maxRequestsPerScan: 6, throttleMs: 250 }, store: "memory" },
        ...extra,
      },
    }),
  );
}

/** Start the app in a given persisted mode (store key localradar-v1). */
export async function boot(page: Page, opts: { mode?: "demo" | "live"; categoryIds?: string[] } = {}) {
  await page.addInitScript((o) => {
    if (sessionStorage.getItem("lr-booted")) return;
    sessionStorage.setItem("lr-booted", "1");
    const state: Record<string, unknown> = { mode: o.mode ?? "demo" };
    if (o.categoryIds)
      state.params = { locationLabel: "Chino, CA", center: { lat: 34.0122, lng: -117.6889 }, radiusMiles: 3, categoryIds: o.categoryIds, customKeywords: [] };
    localStorage.setItem("localradar-v1", JSON.stringify({ state, version: 1 }));
  }, opts);
  await page.goto("/");
  await expect(page.getByTestId("map-host")).toBeVisible();
}

export async function runDemoScan(page: Page) {
  await page.getByTestId("start-scan").click();
  await expect(page.getByTestId("scan-summary")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId("business-card").first()).toBeVisible();
}

export const place = (id: string, name: string, lat: number, lng: number, extra: Record<string, unknown> = {}) => ({
  id,
  source: "google",
  name,
  location: { lat, lng },
  types: ["plumber"],
  primaryType: "plumber",
  primaryTypeLabel: "Plumber",
  websiteState: "not_listed",
  phoneState: "listed",
  phone: "(909) 000-0000",
  status: "OPERATIONAL",
  retrievedAt: new Date().toISOString(),
  method: "nearby",
  scanId: "x",
  ...extra,
});
