import { expect, test } from '@playwright/test';
import { ENVIRONMENTS, watchErrors } from './helpers';

test('mobile: menu drawer, no horizontal overflow, readable hero', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/?nointro');
  await expect(page.locator('.zuo-nav__desktop')).toBeHidden();
  const drawer = page.locator('details.zuo-nav__drawer');
  await drawer.locator('summary').click();
  await expect(drawer.getByRole('link', { name: /lab/i }).first()).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(1);
  await expect(page.locator('h1')).toBeInViewport();
  expect(errors).toEqual([]);
});


test('mobile: every page keeps the device width (nothing widens the layout viewport)', async ({ page }) => {
  const device = page.viewportSize()!.width;
  for (const path of ['/', ...ENVIRONMENTS.map(([, p]) => p), '/ventures/contract-atlas/']) {
    await page.goto(`${path}?nointro`);
    await page.waitForTimeout(400);
    // Mobile browsers zoom out to fit over-wide content, so innerWidth grows instead of scrollWidth.
    const { inner, scroll } = await page.evaluate(() => ({ inner: window.innerWidth, scroll: document.documentElement.scrollWidth }));
    expect(inner, path).toBe(device);
    expect(scroll - inner, path).toBeLessThanOrEqual(1);
  }
});
