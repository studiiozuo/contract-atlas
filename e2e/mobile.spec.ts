import { expect, test } from "@playwright/test";

test("workforce console is usable on a phone", async ({ page }) => {
  for (const p of ["/workforce", "/workforce/hq", "/workforce/approvals", "/store"]) {
    await page.goto(p);
    await expect(page.locator("h1").first()).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, `${p} horizontal overflow`).toBeLessThanOrEqual(2);
  }
});
