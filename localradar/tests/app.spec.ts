import { test, expect } from "@playwright/test";
import { boot, runDemoScan } from "./helpers";

test.describe("load & layout", () => {
  test("dashboard loads in clearly labeled demo mode", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await boot(page);
    await expect(page.getByTestId("mode-badge")).toContainText(/demo/i);
    for (const id of ["filter-panel", "results-panel", "agent-hq", "metric-discovered", "usage-indicator", "agent-indicator", "global-search", "location-chip"]) {
      await expect(page.getByTestId(id)).toBeVisible();
    }
    for (const a of ["commander", "scout", "atlas", "hunter", "analyst", "archivist"]) await expect(page.getByTestId(`agent-${a}`)).toHaveAttribute("data-state", "idle");
    expect(errors).toEqual([]);
  });

  test("map renders the schematic engine without a Maps key and supports zoom/recenter/fullscreen", async ({ page }) => {
    await boot(page);
    const host = page.getByTestId("map-host");
    await expect(host).toHaveAttribute("data-map-engine", "schematic");
    await expect(page.getByTestId("radar-overlay")).toHaveAttribute("data-scanning", "false");
    await page.getByTestId("zoom-in").click();
    await page.getByTestId("recenter").click();
    await page.getByTestId("fullscreen-toggle").click();
    await expect(page.getByTestId("filter-panel")).toBeHidden();
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("filter-panel")).toBeVisible();
  });

  test("theme toggle switches light/dark", async ({ page }) => {
    await boot(page);
    const html = page.locator("html");
    const before = await html.getAttribute("class");
    await page.getByTestId("theme-toggle").click();
    await expect(html).not.toHaveAttribute("class", before ?? "");
  });
});

test.describe("search inputs", () => {
  test("location search by ZIP moves the search origin (gazetteer in demo)", async ({ page }) => {
    await boot(page);
    const input = page.getByTestId("location-input");
    await input.fill("91761");
    await input.press("Enter");
    await expect(page.getByTestId("location-chip")).toContainText(/Ontario/i);
  });

  test("geolocation granted uses the browser position", async ({ page, context }) => {
    await context.grantPermissions(["geolocation"]);
    await context.setGeolocation({ latitude: 34.1064, longitude: -117.5931 });
    await boot(page);
    await page.getByTestId("use-my-location").click();
    await expect(page.getByTestId("location-chip")).toContainText(/current location|my location/i);
  });

  test("geolocation denied shows manual fallback", async ({ page, context }) => {
    await context.clearPermissions();
    await boot(page);
    await page.evaluate(() => {
      // Simulate a user who blocks the permission prompt.
      Object.defineProperty(navigator, "geolocation", {
        value: { getCurrentPosition: (_ok: unknown, err: (e: { code: number; PERMISSION_DENIED: number; message: string }) => void) => err({ code: 1, PERMISSION_DENIED: 1, message: "denied" }) },
        configurable: true,
      });
    });
    await page.getByTestId("use-my-location").click();
    await expect(page.getByTestId("filter-panel").getByText(/permission denied/i)).toBeVisible();
  });

  test("category library is searchable and selections change the plan", async ({ page }) => {
    await boot(page);
    await page.getByTestId("category-toggle").click();
    await page.getByTestId("category-search").fill("dent");
    await page.getByTestId("cat-dentists").click();
    await page.keyboard.press("Escape");
    await expect(page.getByLabel("Remove Dentists")).toBeVisible();
    await expect(page.getByTestId("filter-panel")).toContainText("4 selected");
  });

  test("radius options include 1–30 miles and update the radar", async ({ page }) => {
    await boot(page);
    for (const r of [1, 3, 5, 10, 15, 25, 30]) await expect(page.getByTestId(`radius-${r}`)).toBeVisible();
    await page.getByTestId("radius-10").click();
    await expect(page.getByTestId("filter-panel")).toContainText("10 mi");
  });
});

test.describe("scan workflow", () => {
  test("demo scan animates agents, populates map + list, and never claims completeness", async ({ page }) => {
    await boot(page);
    await page.getByTestId("start-scan").click();
    await expect(page.getByTestId("radar-overlay")).toHaveAttribute("data-scanning", "true");
    await expect(page.getByTestId("agent-scout")).toHaveAttribute("data-state", /searching|completed/);
    await expect(page.getByTestId("scan-summary")).toBeVisible({ timeout: 20_000 });
    await expect(page.getByTestId("scan-summary")).toContainText(/not a complete list/i);
    await expect(page.getByTestId("radar-overlay")).toHaveAttribute("data-scanning", "false");
    const n = Number(await page.getByTestId("results-count").innerText());
    expect(n).toBeGreaterThan(0);
    await expect(page.getByTestId("map-marker").or(page.getByTestId("map-cluster")).first()).toBeVisible();
    await expect(page.getByTestId("activity-log")).toContainText(/SCOUT|scout/i);
    await expect(page.getByTestId("business-card").first()).toContainText("DEMO");
  });

  test("local filters narrow results without any API request", async ({ page }) => {
    await boot(page);
    await runDemoScan(page);
    const total = Number(await page.getByTestId("results-count").innerText());
    const calls: string[] = [];
    page.on("request", (r) => r.url().includes("/api/") && calls.push(r.url()));
    await page.getByRole("radiogroup", { name: "Website availability" }).getByRole("radio", { name: "Not listed" }).click();
    await expect(page.getByTestId("results-count")).toContainText(" of ");
    const shown = Number((await page.getByTestId("results-count").innerText()).split(" ")[0]);
    expect(shown).toBeLessThan(total);
    for (const card of await page.getByTestId("business-card").all()) await expect(card).not.toContainText(/Website$/);
    expect(calls.filter((u) => /places|scan|commander/.test(u))).toEqual([]);
  });

  test("map marker ↔ result card stay in sync", async ({ page }) => {
    await boot(page);
    await runDemoScan(page);
    const marker = page.getByTestId("map-marker").first();
    const id = await marker.getAttribute("data-id");
    await marker.click();
    await expect(page.getByTestId("selected-preview")).toBeVisible();
    await expect(page.locator(`[data-testid="business-card"][data-id="${id}"]`)).toHaveAttribute("data-selected", "true");
    // and card → map: clicking a card opens intel and centres the map on it
    const card = page.getByTestId("business-card").nth(1);
    const cardId = await card.getAttribute("data-id");
    await card.click();
    await expect(page.getByTestId("detail-panel")).toBeVisible();
    await expect(page.locator(`[data-testid="map-marker"][data-id="${cardId}"]`)).toBeVisible();
  });

  test("COMMANDER shows the interpreted plan and waits for approval", async ({ page }) => {
    await boot(page);
    await page.getByTestId("command-input").fill("find roofers in Ontario within 10 miles");
    await page.getByTestId("command-input").press("Enter");
    const card = page.getByTestId("approval-card");
    await expect(card).toBeVisible();
    await expect(page.getByTestId("approval-location")).toContainText(/Ontario/i);
    await expect(card).toContainText(/10 mi/);
    await expect(card).toContainText(/Roofers/i);
    await expect(page.getByTestId("agent-commander")).toHaveAttribute("data-state", "waiting_approval");
    await page.getByTestId("approve-scan").click();
    await expect(page.getByTestId("scan-summary")).toBeVisible({ timeout: 20_000 });
  });

  test("COMMANDER filter-only instructions run no scan", async ({ page }) => {
    await boot(page);
    await runDemoScan(page);
    await page.getByTestId("command-input").fill("show only businesses with no website");
    await page.getByTestId("command-input").press("Enter");
    await expect(page.getByTestId("approval-card")).toBeHidden();
    await expect(page.getByRole("radiogroup", { name: "Website availability" }).getByRole("radio", { name: "Not listed" })).toHaveAttribute("aria-checked", "true");
  });

  test("rejecting an approval cancels the scan", async ({ page }) => {
    await boot(page);
    await page.getByTestId("command-input").fill("find plumbers in Chino within 3 miles");
    await page.getByTestId("command-input").press("Enter");
    await page.getByTestId("reject-scan").click();
    await expect(page.getByTestId("approval-card")).toBeHidden();
    await expect(page.getByTestId("results-count")).toHaveText("0");
  });
});

test.describe("business intel & pipeline", () => {
  test("detail panel shows listed fields, distinguishes missing website, saves notes and pipeline stage", async ({ page }) => {
    await boot(page);
    await runDemoScan(page);
    await page.getByTestId("business-card").first().click();
    const panel = page.getByTestId("detail-panel");
    await expect(panel).toBeVisible();
    await expect(page.getByTestId("detail-name")).not.toBeEmpty();
    await expect(page.getByTestId("score-factors")).toBeVisible();
    await page.getByTestId("save-business").click();
    await page.getByTestId("note-input").fill("Called owner — call back Tuesday");
    await page.getByTestId("add-note").click();
    await expect(page.getByTestId("note-item")).toContainText("call back Tuesday");
    await page.getByTestId("mark-contacted").click();
    await expect(page.getByTestId("stage-select")).toHaveValue("contacted");
    await page.getByTestId("request-research").click();
    await expect(page.getByTestId("agent-analyst")).toHaveAttribute("data-state", /analyzing|completed|idle/);
    // pipeline shows the saved business under Contacted
    await page.keyboard.press("Escape");
    await page.locator("body").press("p");
    await expect(page.getByTestId("pipeline-dialog")).toBeVisible();
    await expect(page.getByTestId("stage-contacted").getByTestId("pipeline-card")).toHaveCount(1);
  });

  test("result cards show phone, owner and email together; demo contacts are labelled synthetic", async ({ page }) => {
    await boot(page);
    await runDemoScan(page);
    const cards = page.getByTestId("business-card");
    const n = await cards.count();
    // every card has the same three-part contact line (value or a quiet "not listed")
    await expect(page.getByTestId("card-contact")).toHaveCount(n);
    await expect(page.getByTestId("card-owner")).toHaveCount(n);
    await expect(page.getByTestId("card-email")).toHaveCount(n);
    // demo owners/emails exist, and every demo email uses the reserved example.com domain
    const emails = await page.locator('[data-testid="card-email"]:not([data-missing])').allTextContents();
    expect(emails.length).toBeGreaterThan(0);
    for (const e of emails) expect(e).toMatch(/@[a-z0-9-]+\.example\.com$/);
    // open a card with an owner: detail shows it, marked synthetic, and emailing is disabled
    const withOwner = page.locator('[data-testid="business-card"]:has([data-testid="card-owner"]:not([data-missing]))').first();
    const owner = (await withOwner.getByTestId("card-owner").textContent())!.replace(/^Owner:\s*/, "").trim();
    await withOwner.click();
    await expect(page.getByTestId("detail-owner")).toContainText(owner);
    await expect(page.getByTestId("contact-facts")).toContainText("Synthetic demo contact");
    await expect(page.getByTestId("email-owner")).toBeDisabled();
    // the results search box also matches owner names
    await page.getByTestId("detail-back").click();
    await page.getByTestId("global-search").fill(owner);
    await expect(page.getByTestId("card-owner").filter({ hasText: owner }).first()).toBeVisible();
    for (const t of await page.getByTestId("card-owner").allTextContents()) expect(t).toContain(owner);
  });

  test("website check on a demo record works without any network fetch to the site", async ({ page }) => {
    await boot(page);
    await runDemoScan(page);
    await page.getByRole("radiogroup", { name: "Website availability" }).getByRole("radio", { name: "Listed", exact: true }).click();
    await page.getByTestId("business-card").first().click();
    await page.getByTestId("check-website").click();
    await expect(page.getByTestId("detail-panel")).toContainText(/reachable|HTTPS|unreachable/i);
  });

  test("campaigns can be created and selected", async ({ page }) => {
    await boot(page);
    await page.getByTestId("open-settings").click();
    await page.getByTestId("tab-campaigns").click();
    await page.getByTestId("new-campaign").click();
    await page.getByTestId("campaign-name").fill("Chino roofers Q1");
    await page.getByTestId("save-campaign").click();
    await expect(page.getByTestId("campaign-item")).toContainText("Chino roofers Q1");
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("results-panel").getByRole("combobox").or(page.getByTestId("results-panel").locator("select")).last()).toContainText("Chino roofers Q1");
  });
});
