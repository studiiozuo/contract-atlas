import { expect, test } from "@playwright/test";

test("workforce console is usable on a phone", async ({ page }) => {
  for (const p of ["/workforce", "/workforce/hq", "/workforce/approvals", "/store"]) {
    await page.goto(p);
    await expect(page.locator("h1").first()).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, `${p} horizontal overflow`).toBeLessThanOrEqual(2);
  }
});

test("phone: floating bottom bar and More sheet reach every section", async ({ page, isMobile }) => {
  test.skip(!isMobile, "phone layout only");
  await page.goto("/workforce/approvals");
  const bar = page.getByRole("navigation", { name: "Primary" });
  await expect(bar).toBeVisible();
  await expect(bar.getByRole("link", { name: /Approvals/ })).toHaveAttribute("aria-current", "page");
  await bar.getByRole("button", { name: "More" }).click();
  const sheet = page.getByRole("dialog", { name: "All sections" });
  await expect(sheet).toBeVisible();
  await expect(sheet.getByRole("link")).toHaveCount(18); // 16 sections + storefront + Contract Atlas
  await sheet.getByRole("link", { name: "Quality Control" }).click();
  await expect(page).toHaveURL(/\/workforce\/quality$/);
  await expect(sheet).toBeHidden();
  // Touch targets in the bar are at least 44 px tall.
  const h = await bar.getByRole("link").first().evaluate((e) => e.getBoundingClientRect().height);
  expect(h).toBeGreaterThanOrEqual(44);
});
