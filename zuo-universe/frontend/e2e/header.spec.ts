import { expect, test } from '@playwright/test';

/*
 * Every header link and control must sit inside the viewport at desktop widths,
 * after the controls island has hydrated (its labels change with the motion preference).
 * Widths sit on both sides of each header breakpoint in main.css.
 */
const WIDTHS = [1061, 1200, 1201, 1281, 1366, 1400, 1401, 1440, 1520, 1521, 1680, 1920, 1921, 2200];

for (const reducedMotion of ['reduce', 'no-preference'] as const) {
  test(`header fits at every desktop width (motion: ${reducedMotion})`, async ({ browser }) => {
    const ctx = await browser.newContext({ reducedMotion });
    const page = await ctx.newPage();
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto('/engineering-lab/?introhold=1');
      await page.locator('.zuo-iconbtn').first().waitFor();
      const right = await page.evaluate(() =>
        Math.max(
          ...[...document.querySelectorAll<HTMLElement>('.zuo-header a, .zuo-header button, .zuo-header summary')]
            .filter((e) => e.offsetParent !== null)
            .map((e) => e.getBoundingClientRect().right),
        ),
      );
      expect(right, `rightmost header control at ${width}px`).toBeLessThanOrEqual(width);
    }
    await ctx.close();
  });
}
