import { expect, test } from '@playwright/test';
import { watchErrors } from './helpers';

/*
 * Each quality tier renders every kind of scene without errors, and downloads only the
 * rendering code it uses: low has no post-processing, medium has bloom and grading but
 * not the ambient-occlusion chunk, high has both.
 */
const PAGES = ['/', '/ip-gallery/', '/capability-matrix/', '/venture-district/', '/engineering-lab/'];
const EXPECT = {
  low: { fx: false, ao: false },
  medium: { fx: true, ao: false },
  high: { fx: true, ao: true },
} as const;

for (const tier of ['low', 'medium', 'high'] as const) {
  test(`quality tier "${tier}" renders cleanly and loads only its own effects`, async ({ page }) => {
    await page.addInitScript((t) => {
      localStorage.setItem('zuo:prefs', JSON.stringify({ muted: true, motion: 'auto', quality: t }));
      sessionStorage.setItem('zuo:intro-seen', '1');
    }, tier);
    const errors = watchErrors(page);
    const chunks = new Set<string>();
    page.on('request', (r) => {
      const m = /\/assets\/(fx-ao|fx)-[\w-]+\.js$/.exec(r.url());
      if (m) chunks.add(m[1]);
    });
    for (const path of PAGES) {
      await page.goto(path);
      await expect(page.locator('canvas').first()).toBeVisible();
      await page.waitForTimeout(2500); // let lazy chunks load and a few frames render
    }
    expect(errors, `errors at tier ${tier}`).toEqual([]);
    expect(chunks.has('fx'), 'post-processing chunk').toBe(EXPECT[tier].fx);
    expect(chunks.has('fx-ao'), 'ambient-occlusion chunk').toBe(EXPECT[tier].ao);
  });
}
