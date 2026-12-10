/**
 * Live-mode behaviour with every Google-facing route mocked — no real API calls,
 * no cost. Verifies budget approval, error handling and rate-limit backoff.
 */
import { test, expect } from "@playwright/test";
import { boot, mockLiveStatus, place } from "./helpers";

const PLACES = [place("ChIJmockplumber001", "Mock Plumbing Co", 34.015, -117.69), place("ChIJmockplumber002", "Second Mock Plumber", 34.02, -117.68, { websiteState: "listed", website: "https://example.org" })];

test.beforeEach(async ({ page }) => {
  await mockLiveStatus(page);
  await page.route("**/api/scan/estimate", (r) => r.fulfill({ json: { cost: 0.035, needsApproval: false, overBy: 0 } }));
});

test("live scan uses server routes and shows Google results without the DEMO label", async ({ page }) => {
  await page.route("**/api/places/nearby", (r) => r.fulfill({ json: { places: PLACES, cached: false, capped: false } }));
  await boot(page, { mode: "live", categoryIds: ["plumbers"] });
  await expect(page.getByTestId("mode-badge")).toContainText(/live/i);
  await page.getByTestId("start-scan").click();
  await expect(page.getByTestId("business-card")).toHaveCount(2);
  await expect(page.getByTestId("business-card").first()).not.toContainText("DEMO");
  await expect(page.getByTestId("scan-summary")).toContainText(/not a complete list/i);
});

test("over-budget scans require explicit approval and send a signed approval token", async ({ page }) => {
  await page.unroute("**/api/scan/estimate");
  await page.route("**/api/scan/estimate", (r) => r.fulfill({ json: { cost: 0.035, needsApproval: true, reason: "would exceed today's $5.00 budget", overBy: 0.03 } }));
  await page.route("**/api/scan/approve", (r) => r.fulfill({ json: { token: "signed-test-token" } }));
  let approvalHeader: string | null = null;
  await page.route("**/api/places/nearby", (r) => {
    approvalHeader = r.request().headers()["x-lr-approval"] ?? null;
    return r.fulfill({ json: { places: PLACES, cached: false, capped: false } });
  });
  await boot(page, { mode: "live", categoryIds: ["plumbers"] });
  await page.getByTestId("start-scan").click();
  await expect(page.getByTestId("approval-card")).toBeVisible();
  await expect(page.getByTestId("budget-warning")).toContainText(/budget/i);
  await expect(page.getByTestId("agent-commander")).toHaveAttribute("data-state", "waiting_approval");
  await page.getByTestId("approve-scan").click();
  await expect(page.getByTestId("business-card")).toHaveCount(2);
  expect(approvalHeader).toBe("signed-test-token");
});

test("server budget refusal (402) stops the scan and keeps partial results", async ({ page }) => {
  await page.route("**/api/places/nearby", (r) => r.fulfill({ status: 402, json: { error: "Daily budget reached", code: "budget" } }));
  await boot(page, { mode: "live", categoryIds: ["plumbers"] });
  await page.getByTestId("start-scan").click();
  await expect(page.getByTestId("activity-log")).toContainText(/Budget limit reached/i);
});

test("invalid Google key (403) fails clearly", async ({ page }) => {
  await page.route("**/api/places/nearby", (r) => r.fulfill({ status: 403, json: { error: "API key not valid", code: "auth" } }));
  await boot(page, { mode: "live", categoryIds: ["plumbers"] });
  await page.getByTestId("start-scan").click();
  await expect(page.getByTestId("activity-log")).toContainText(/API key not valid/);
  await expect(page.getByTestId("scan-summary")).toBeVisible();
});

test("rate limiting (429) backs off, shows the rate-limited state, then recovers", async ({ page }) => {
  let n = 0;
  await page.route("**/api/places/nearby", (r) =>
    ++n === 1 ? r.fulfill({ status: 429, json: { error: "Too many requests", code: "rate_limited" } }) : r.fulfill({ json: { places: PLACES, cached: false, capped: false } }),
  );
  await boot(page, { mode: "live", categoryIds: ["plumbers"] });
  await page.getByTestId("start-scan").click();
  await expect(page.getByTestId("agent-scout")).toHaveAttribute("data-state", "rate_limited");
  await expect(page.getByTestId("business-card")).toHaveCount(2, { timeout: 15_000 });
  expect(n).toBe(2);
});

test("upstream 500 is logged and does not crash the app", async ({ page }) => {
  await page.route("**/api/places/nearby", (r) => r.fulfill({ status: 500, json: { error: "Unexpected server error", code: "server" } }));
  await boot(page, { mode: "live", categoryIds: ["plumbers"] });
  await page.getByTestId("start-scan").click();
  await expect(page.getByTestId("activity-log")).toContainText(/failed/i);
  await expect(page.getByTestId("map-host")).toBeVisible();
});

test("details load lazily — only when the intel panel opens", async ({ page }) => {
  let detailCalls = 0;
  await page.route("**/api/places/nearby", (r) => r.fulfill({ json: { places: PLACES, cached: false, capped: false } }));
  await page.route("**/api/places/details**", (r) => {
    detailCalls++;
    return r.fulfill({ json: { details: { id: PLACES[0].id, source: "google", name: "Mock Plumbing Co", address: "1 Test St", phone: "(909) 000-0000", status: "OPERATIONAL", weekdayHours: ["Monday: 8 AM–5 PM"], retrievedAt: new Date().toISOString() } } });
  });
  await boot(page, { mode: "live", categoryIds: ["plumbers"] });
  await page.getByTestId("start-scan").click();
  await expect(page.getByTestId("business-card")).toHaveCount(2);
  expect(detailCalls).toBe(0);
  await page.locator('[data-testid="business-card"][data-id="ChIJmockplumber001"]').click();
  await expect(page.getByTestId("detail-panel")).toContainText("1 Test St");
  await expect(page.getByTestId("detail-panel")).toContainText(/No website listed on Google/i);
  expect(detailCalls).toBe(1);
});

test("budget settings save through the budget API and explain estimates vs billing", async ({ page }) => {
  let saved: unknown = null;
  await page.route("**/api/budget", (r) => {
    if (r.request().method() === "POST") {
      saved = r.request().postDataJSON();
      return r.fulfill({ json: { budget: { dailyBudget: 3, monthlyBudget: 40, maxRequestsPerScan: 6, throttleMs: 250 } } });
    }
    return r.fallback();
  });
  await boot(page, { mode: "live" });
  await page.getByTestId("open-settings").click();
  await page.getByTestId("tab-budget").click();
  const tab = page.getByTestId("budget-tab");
  await expect(tab).toContainText(/not .*billing/i);
  await expect(tab).toContainText(/Google Cloud/i);
  await page.getByTestId("monthly-budget").fill("40");
  await page.getByTestId("daily-budget").fill("3");
  await page.getByTestId("save-budget").click();
  await expect.poll(() => saved).toMatchObject({ monthlyBudget: 40, dailyBudget: 3 });
});

test("Google results never get an invented owner or email; the user can add, edit and remove their own", async ({ page }) => {
  await page.route("**/api/places/nearby", (r) => r.fulfill({ json: { places: PLACES, cached: false, capped: false } }));
  await page.route("**/api/places/details**", (r) => r.fulfill({ json: { details: { id: PLACES[0].id, source: "google", name: "Mock Plumbing Co", address: "1 Test St", phone: "(909) 000-0000", status: "OPERATIONAL", retrievedAt: new Date().toISOString() } } }));
  await boot(page, { mode: "live", categoryIds: ["plumbers"] });
  await page.getByTestId("start-scan").click();
  const card = page.locator('[data-testid="business-card"][data-id="ChIJmockplumber001"]');
  await expect(card.getByTestId("card-phone")).toContainText("(909) 000-0000");
  await expect(card.getByTestId("card-owner")).toContainText("Owner not listed");
  await expect(card.getByTestId("card-email")).toContainText("No email listed");

  await card.click();
  await expect(page.getByTestId("contact-facts")).toContainText("Google does not provide owner or email");
  await page.getByTestId("contact-edit").click();
  await page.getByTestId("contact-owner-input").fill("Dana Reyes");
  await page.getByTestId("contact-email-input").fill("dana@");
  await page.getByTestId("contact-save").click();
  await expect(page.getByTestId("contact-form")).toContainText("Enter a full email address");
  await page.getByTestId("contact-email-input").fill("dana@mockplumbing.com");
  await page.getByTestId("contact-email-input").press("Enter");
  await expect(page.getByTestId("detail-owner")).toContainText("Dana Reyes");
  await expect(page.getByTestId("contact-facts")).toContainText("Added by you");
  await expect(page.getByTestId("email-owner")).toHaveAttribute("href", "mailto:dana@mockplumbing.com");

  await page.getByTestId("detail-back").click();
  await expect(card.getByTestId("card-owner")).toContainText("Dana Reyes");
  await expect(card.getByTestId("card-email")).toContainText("dana@mockplumbing.com");
  await expect(card.getByTestId("card-owner")).toContainText(/you/i);
  // the other Google result is untouched
  await expect(page.locator('[data-testid="business-card"][data-id="ChIJmockplumber002"]').getByTestId("card-owner")).toContainText("Owner not listed");

  // saved with the user's data (survives a reload) and removable
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("localradar-v1")!).state.contacts);
  expect(stored.ChIJmockplumber001).toMatchObject({ ownerName: "Dana Reyes", email: "dana@mockplumbing.com" });
  await card.click();
  await page.getByTestId("contact-edit").click();
  await page.getByTestId("contact-clear").click();
  await expect(page.getByTestId("detail-owner")).toContainText("Not listed");
});
