import { test, expect } from "@playwright/test";
import { boot } from "./helpers";

test("small screens: tabs switch panels and the map keeps a scan button", async ({ page }) => {
  await boot(page);
  await expect(page.getByTestId("mobile-scan")).toBeVisible();
  await page.getByTestId("mobile-scan").click();
  // label and state flip together while the scan runs
  await expect(page.getByTestId("mobile-scan")).toHaveAttribute("data-running", "true");
  await expect(page.getByTestId("mobile-scan")).toContainText("Stop");
  await expect(page.getByTestId("scan-summary")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId("mobile-scan")).toContainText("Scan this radius");
  await page.getByRole("button", { name: /^Results/ }).last().click();
  await expect(page.getByTestId("business-card").first()).toBeVisible();
  await page.getByTestId("business-card").first().click();
  await expect(page.getByTestId("detail-panel")).toBeVisible();
  await page.getByRole("button", { name: /^Agents/ }).last().click();
  await expect(page.getByTestId("agent-scout")).toBeVisible();
  await page.getByRole("button", { name: /^Filters/ }).last().click();
  await expect(page.getByTestId("radius-10")).toBeVisible();
  // nothing overflows the viewport horizontally
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});

test("header stays usable on small screens", async ({ page }) => {
  await boot(page);
  await expect(page.getByTestId("mode-badge")).toBeVisible();
  const box = await page.getByTestId("global-search").boundingBox();
  expect(box!.width).toBeGreaterThanOrEqual(140);
  const vw = page.viewportSize()!.width;
  if (vw < 640) {
    // pipeline + theme are reachable from the profile menu on phones
    await page.getByTestId("profile-menu").click();
    await page.getByTestId("menu-theme").click();
    await expect(page.locator("html")).not.toHaveClass(/dark/);
    await page.getByTestId("profile-menu").click();
    await page.getByTestId("menu-pipeline").click();
    await expect(page.getByTestId("pipeline-dialog")).toBeVisible();
  }
});
