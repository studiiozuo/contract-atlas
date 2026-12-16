import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { ENVIRONMENTS } from './helpers';

/**
 * Automated WCAG 2.2 A/AA checks (axe-core). Automated tools catch roughly a third of issues;
 * keyboard, screen-reader and zoom checks are listed in docs/SECURITY.md#accessibility-review.
 */
const PAGES = ['/', ...ENVIRONMENTS.map(([, p]) => p), '/ventures/contract-atlas/'];

for (const path of PAGES) {
  test(`axe WCAG 2.2 AA: ${path}`, async ({ page }) => {
    await page.goto(`${path}${path.includes('?') ? '&' : '?'}nointro`);
    await page.waitForTimeout(1200); // let islands hydrate
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .exclude('canvas') // WebGL pixels are decorative; each scene has a text equivalent
      .analyze();
    const serious = results.violations
      .filter((v) => v.impact === 'serious' || v.impact === 'critical')
      .map((v) => `${v.id} (${v.impact}): ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`);
    expect(serious, serious.join('\n')).toEqual([]);
  });
}
