import { test, expect } from "@playwright/test";
import { boot } from "./helpers";

test("small screens: tabs switch panels and the map keeps a scan button", async ({ page }) => {
  await boot(page);
  await expect(page.getByTestId("mobile-scan")).toBeVisible();
  await page.getByTestId("mobile-scan").click();
  await expect(page.getByTestId("scan-summary")).toBeVisible({ timeout: 20_000 });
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
