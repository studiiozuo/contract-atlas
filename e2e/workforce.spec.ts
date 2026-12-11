import { expect, test, type Page } from "@playwright/test";

async function api(page: Page, action: string, input: Record<string, unknown> = {}) {
  const r = await page.request.post("/api/workforce/actions", { data: { action, input } });
  const j = await r.json();
  expect(r.ok(), JSON.stringify(j)).toBeTruthy();
  return j.result;
}

/** Dismiss the promotion / HQ-upgrade celebration if it is showing (tap anywhere, as a user would). */
async function dismissCelebration(page: Page) {
  const overlay = page.getByText("Tap anywhere to continue");
  const shown = await overlay.waitFor({ state: "visible", timeout: 6000 }).then(() => true, () => false);
  if (shown) {
    await overlay.click();
    await expect(overlay).toBeHidden();
  }
}

test.describe.configure({ mode: "serial" });

test("demo environment loads through the real engine", async ({ page }) => {
  await page.goto("/workforce");
  await expect(page.getByText("Demonstration environment", { exact: false }).first()).toBeVisible();
  await api(page, "seed_demo");
  await page.goto("/workforce");
  await expect(page.getByText("Today collected")).toBeVisible();
  await expect(page.getByText("SIMULATED").first()).toBeVisible();
});

test("all 16 sections render", async ({ page }) => {
  const paths = ["", "/radar", "/hq", "/agents", "/fiverr", "/upwork", "/direct", "/projects", "/production", "/quality", "/approvals", "/revenue", "/training", "/achievements", "/integrations", "/settings"];
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  for (const p of paths) {
    const res = await page.goto(`/workforce${p}`);
    expect(res?.status(), p).toBe(200);
    await expect(page.locator("h1").first()).toBeVisible();
  }
  expect(errors).toEqual([]);
});

test("approval workflow: approving in the Approval Center decides the request", async ({ page }) => {
  const before = (await (await page.request.get("/api/workforce/stream?once=1")).json()).pendingApprovals as number;
  expect(before).toBeGreaterThan(0);
  await page.goto("/workforce/approvals");
  await expect(page.getByText(/final delivery/i).first()).toBeVisible();
  await dismissCelebration(page);
  await page.getByRole("button", { name: "Approve", exact: true }).first().click();
  await expect.poll(async () => (await (await page.request.get("/api/workforce/stream?once=1")).json()).pendingApprovals as number, { timeout: 20_000 }).toBeLessThan(before);
  await page.reload();
  await expect(page.getByText(/Decision history/i)).toBeVisible();
});

test("compliance gate: blocked listing cannot be cleared or drafted", async ({ page }) => {
  await page.goto("/workforce/radar");
  await expect(page.getByText(/blocked/i).first()).toBeVisible();
  const r = await page.request.post("/api/workforce/actions", { data: { action: "import_opportunity", input: { marketplace: "upwork", title: "Buy fake reviews for my shop", category: "copywriting", budgetUsd: 100, estHours: 2, description: "need fake reviews posted", clientRequirements: ["post reviews"], listingUrl: "https://www.upwork.com/jobs/~x" } } });
  const j = await r.json();
  expect(j.result.opportunity.complianceStatus).toBe("blocked");
  const d = await page.request.post("/api/workforce/actions", { data: { action: "draft_proposal", input: { id: j.result.opportunity.id } } });
  expect(d.status()).toBe(422);
  expect((await d.json()).error).toMatch(/Compliance status is blocked/);
  const o = await page.request.post("/api/workforce/actions", { data: { action: "compliance_override", input: { id: j.result.opportunity.id, status: "cleared", note: "trying to clear" } } });
  expect((await o.json()).error).toMatch(/cannot be cleared/);
});

test("emergency stop pauses and resumes the workforce", async ({ page }) => {
  await api(page, "global_pause", { paused: true });
  const run = await api(page, "run_queue", { max: 2 });
  expect(run.paused).toBe(true);
  await api(page, "global_pause", { paused: false });
});

test("live workforce cannot be enabled without verification", async ({ page }) => {
  const r = await page.request.post("/api/workforce/actions", { data: { action: "enable_live" } });
  expect(r.ok()).toBeFalsy();
  expect((await r.json()).error).toMatch(/cannot be enabled/);
  const s = await page.request.post("/api/workforce/actions", { data: { action: "switch_env", input: { env: "live" } } });
  expect((await s.json()).error).toMatch(/not enabled/);
});

test("storefront quote request reaches the customer portal", async ({ page }) => {
  await page.goto("/store");
  await expect(page.getByText(/DIGITAL LABOR\. REAL RESULTS\./i).first()).toBeVisible();
  const r = await page.request.post("/api/store/order", { data: { serviceTemplateId: "seo-75", customerName: "E2E Customer", customerEmail: "e2e@example.com", requirements: "Please audit my bakery website for technical SEO issues and local keywords.", aiAssistanceConsent: true } });
  const j = await r.json();
  expect(r.ok(), JSON.stringify(j)).toBeTruthy();
  expect(j.checkoutUrl).toBeNull(); // Stripe not configured → quote, never a fake payment
  await page.goto(j.portal);
  await expect(page.getByText(/quote/i).first()).toBeVisible();
  const bad = await page.request.post("/api/store/order", { data: { serviceTemplateId: "seo-75", customerName: "X", customerEmail: "x@example.com", requirements: "short", aiAssistanceConsent: false } });
  expect(bad.status()).toBe(400);
});
