import { expect, test, type Page } from "@playwright/test";

// PixelSpun OS interaction tests: command palette, notification center, Bento grid (reorder, resize, persistence,
// expand, reset), sidebar collapse, timeline range toggle.
test.describe.configure({ mode: "serial" });

const order = (page: Page) => page.locator(".os-bento > article[data-widget]").evaluateAll((els) => els.map((e) => e.getAttribute("data-widget")));

async function ready(page: Page) {
  await page.goto("/workforce");
  await expect(page.locator(".os-bento > article[data-widget]").first()).toBeVisible();
  const overlay = page.getByText("Tap anywhere to continue");
  if (await overlay.isVisible().catch(() => false)) await overlay.click();
}

test.beforeAll(async ({ request }) => {
  const r = await request.post("/api/workforce/actions", { data: { action: "seed_demo", input: {} } });
  expect(r.ok()).toBeTruthy();
  await request.post("/api/workforce/actions", { data: { action: "ack_celebrations", input: {} } });
});

test("command palette: Ctrl+K opens, filters, and navigates", async ({ page }) => {
  await ready(page);
  await page.keyboard.press("Control+k");
  const dialog = page.getByRole("dialog", { name: "Command palette" });
  await expect(dialog).toBeVisible();
  await page.keyboard.type("approval center");
  await expect(dialog.getByRole("option").first()).toContainText("Approval Center");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/workforce\/approvals$/);
  await expect(dialog).toBeHidden();
  // The command bar button opens it too; Escape closes it.
  await page.getByRole("button", { name: "Open command palette" }).click();
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
});

test("command palette runs a real action (mark notifications read)", async ({ page }) => {
  await ready(page);
  await page.keyboard.press("Control+k");
  await page.keyboard.type("mark all notifications");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("status").filter({ hasText: "Notifications marked read" })).toBeVisible();
  await expect.poll(async () => (await (await page.request.get("/api/workforce/stream?once=1")).json()).unread as number).toBe(0);
});

test("notification center opens as a dialog and closes on Escape", async ({ page }) => {
  await ready(page);
  await page.getByRole("button", { name: /^Notifications/ }).click();
  const d = page.getByRole("dialog", { name: "Notifications" });
  await expect(d).toBeVisible();
  await expect(d.getByRole("button", { name: "Mark all read" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(d).toBeHidden();
});

test("bento: keyboard reorder persists across reload, reset restores", async ({ page }) => {
  await ready(page);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  const before = await order(page);
  const second = before[1]!;
  await page.getByRole("button", { name: /^Reorder / }).first().focus();
  await page.keyboard.press("ArrowRight");
  await expect.poll(() => order(page)).toEqual([second, before[0], ...before.slice(2)]);
  await page.reload();
  await expect.poll(() => order(page)).toEqual([second, before[0], ...before.slice(2)]);
  await page.getByRole("button", { name: "Reset layout" }).click();
  await expect.poll(() => order(page)).toEqual(before);
});

test("bento: mouse drag and drop moves a card", async ({ page }) => {
  // Keep source and target inside the viewport: dragging near an edge auto-scrolls the page (intended behaviour).
  await page.setViewportSize({ width: 1440, height: 1100 });
  await ready(page);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.getByRole("button", { name: "Customize" }).click();
  const before = await order(page);
  const grip = page.getByRole("button", { name: /^Reorder This week/ });
  const target = page.locator('[data-widget="m-net"]');
  await target.scrollIntoViewIfNeeded();
  const g = (await grip.boundingBox())!;
  const t = (await target.boundingBox())!;
  await page.mouse.move(g.x + g.width / 2, g.y + g.height / 2);
  await page.mouse.down();
  await page.mouse.move(g.x + 20, g.y + 5, { steps: 4 });
  await page.mouse.move(t.x + t.width / 2, t.y + t.height / 2, { steps: 12 });
  await page.mouse.up();
  await expect.poll(async () => (await order(page)).indexOf("m-week")).toBe(before.indexOf("m-net"));
  await page.getByRole("button", { name: "Done" }).click();
});

test("bento: context menu resizes a card and the size persists", async ({ page }) => {
  await ready(page);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  const card = page.locator('[data-widget="timeline"]');
  await expect(card).toHaveCSS("grid-column-end", "span 6");
  await page.getByRole("button", { name: "Operational timeline options" }).click();
  const menu = page.getByRole("menu", { name: "Operational timeline options" });
  await menu.getByRole("menuitemradio", { name: "Full width" }).click();
  await expect(card).toHaveCSS("grid-column-end", "span 12");
  await page.reload();
  await expect(page.locator('[data-widget="timeline"]')).toHaveCSS("grid-column-end", "span 12");
  // Keyboard resize on the corner handle
  await page.getByRole("button", { name: /^Resize Operational timeline/ }).focus();
  await page.keyboard.press("ArrowLeft");
  await expect(page.locator('[data-widget="timeline"]')).toHaveCSS("grid-column-end", "span 11");
  await page.getByRole("button", { name: "Reset layout" }).click();
});

test("bento: expand opens the detail panel; Escape closes it", async ({ page }) => {
  await ready(page);
  await page.getByRole("button", { name: "Expand Live activity" }).click();
  const d = page.getByRole("dialog", { name: "Live activity" });
  await expect(d).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(d).toBeHidden();
});

test("timeline range toggle and chart interaction", async ({ page }) => {
  await ready(page);
  const group = page.getByRole("radiogroup", { name: "Timeline range" });
  await group.getByRole("radio", { name: "7d" }).click();
  await expect(group.getByRole("radio", { name: "7d" })).toHaveAttribute("aria-checked", "true");
  const chart = page.locator('[data-widget="revenue"] .recharts-surface').first();
  await chart.scrollIntoViewIfNeeded();
  await expect(chart).toBeVisible();
  const b = (await chart.boundingBox())!;
  await page.mouse.move(b.x + b.width * 0.6, b.y + b.height / 2);
  await expect(page.locator('[data-widget="revenue"] .recharts-tooltip-wrapper')).toBeVisible();
});

test("sidebar collapses with ⌘B and the preference persists", async ({ page }) => {
  await ready(page);
  await page.getByRole("button", { name: "Collapse sidebar" }).click();
  await expect(page.getByRole("button", { name: "Expand sidebar" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: "Expand sidebar" })).toBeVisible();
  await page.keyboard.press("Control+b");
  await expect(page.getByRole("button", { name: "Collapse sidebar" })).toBeVisible();
});

test("every sidebar link navigates to a page with a heading", async ({ page }) => {
  await ready(page);
  const nav = page.getByRole("complementary", { name: "Primary" });
  const hrefs = await nav.locator("nav a[href^='/workforce']").evaluateAll((a) => a.map((x) => x.getAttribute("href")!));
  expect(hrefs.length).toBe(16);
  for (const h of hrefs) {
    await nav.locator(`nav a[href='${h}']`).click();
    await expect(page).toHaveURL(new RegExp(`${h}$`));
    await expect(page.locator("h1").first()).toBeVisible();
    await expect(nav.locator(`nav a[href='${h}']`)).toHaveAttribute("aria-current", "page");
  }
});
