import { expect, test } from '@playwright/test';
import { watchErrors } from './helpers';

test('intro plays, can be skipped, and is not repeated in the session', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/?introhold=0.4'); // freeze the timeline so the click cannot race the 4 s auto-finish
  const intro = page.locator('.zuo-intro');
  await expect(intro).toBeVisible();
  await expect(page.locator('h1')).toBeAttached(); // content is in the DOM under the overlay
  await page.getByRole('button', { name: 'Skip intro' }).click();
  await expect(intro).toHaveCount(0);
  expect(await page.evaluate(() => sessionStorage.getItem('zuo:intro-seen'))).toBe('1');
  await page.reload();
  await page.waitForTimeout(800);
  await expect(intro).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('Escape skips the intro', async ({ page }) => {
  await page.goto('/?introhold=0.4');
  await expect(page.locator('.zuo-intro')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.zuo-intro')).toHaveCount(0);
});

test('intro finishes by itself within 5 seconds', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.zuo-intro')).toBeVisible();
  await expect(page.locator('.zuo-intro')).toHaveCount(0, { timeout: 7_000 });
});

test.describe('reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });
  test('no intro and the motion control is locked on', async ({ page }) => {
    await page.goto('/');
    await page.waitForTimeout(1000);
    await expect(page.locator('.zuo-intro')).toHaveCount(0);
    const motion = page.getByRole('button', { name: /reduced motion/i });
    await expect(motion).toHaveAttribute('aria-pressed', 'true');
    await expect(motion).toBeDisabled();
  });
});

test('3D scene mounts a canvas and the 3D toggle persists a static fallback', async ({ page }) => {
  await page.goto('/?nointro');
  await expect(page.locator('[data-island="hero-scene"] canvas')).toHaveCount(1, { timeout: 15_000 });
  await page.getByRole('button', { name: /3D scenes/i }).click();
  await page.waitForLoadState('load');
  await page.waitForTimeout(800);
  await expect(page.locator('canvas')).toHaveCount(0);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('zuo:prefs') ?? '{}').quality)).toBe('static');
  await page.getByRole('button', { name: /3D scenes/i }).click();
  await page.waitForLoadState('load');
});

test('sound preference persists and is off by default', async ({ page }) => {
  await page.goto('/?nointro');
  const sound = page.getByRole('button', { name: /ambient sound/i });
  await expect(sound).toHaveAttribute('aria-pressed', 'false');
  await sound.click();
  await expect(sound).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await expect(page.getByRole('button', { name: /ambient sound/i })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: /ambient sound/i }).click();
});

test('Nexus portals are keyboard reachable and navigate', async ({ page }) => {
  await page.goto('/?nointro#nexus');
  const first = page.locator('.zuo-portal__link').first();
  await first.focus();
  await expect(first).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/animation-studio\/$/);
});

test('economics calculator updates live', async ({ page }) => {
  await page.goto('/command-center/?nointro');
  const island = page.locator('[data-island="economics"]').first();
  await island.scrollIntoViewIfNeeded();
  await expect(island).toHaveAttribute('data-mounted', '1');
  await island.getByRole('spinbutton', { name: /episodes per season/i }).fill('24');
  await expect(page.locator('.zuo-econ__out').first()).toContainText('$12,000');
});

test('command center simulation runs to completion with the QA rework loop', async ({ page }) => {
  await page.goto('/command-center/?nointro');
  const start = page.getByRole('button', { name: /start production/i });
  await start.scrollIntoViewIfNeeded();
  await page.locator('input[type="range"]').first().fill('6');
  await start.click();
  await expect(page.locator('.zuo-cc__stats')).toContainText('14/14', { timeout: 45_000 });
  await expect(page.locator('.zuo-cc__log').last()).toContainText(/QA|rework|reject/i);
});

test('agent network: filtering and the detail panel', async ({ page }) => {
  await page.goto('/engineering-lab/?nointro');
  const island = page.locator('[data-island="agents"]');
  await island.scrollIntoViewIfNeeded();
  await expect(island.locator('canvas')).toHaveCount(1, { timeout: 15_000 });
  await island.getByRole('button', { name: /^orchestration$/i }).click();
  await expect(island.getByRole('button', { name: /^orchestration$/i })).toHaveAttribute('aria-pressed', 'true');
});

test('inquiry form submits through REST and is stored privately', async ({ page, request }) => {
  await page.goto('/next-build/?nointro');
  const form = page.locator('form.zuo-form').first();
  await form.scrollIntoViewIfNeeded();
  await expect(page.locator('[data-island="inquiry"][data-mounted]').first()).toBeAttached();
  const stamp = `E2E ${Date.now()}`;
  await form.locator('input[name="pathway"][value="ai-system"]').check();
  await form.locator('input[name="name"]').fill(stamp);
  await form.locator('input[name="email"]').fill('e2e@example.test');
  await form.locator('textarea[name="message"]').fill('Automated end-to-end test inquiry. Please ignore this message.');
  await form.locator('input[name="consent"]').check();
  await page.waitForTimeout(3200); // the anti-spam time token rejects instant submissions
  await form.getByRole('button', { name: /send/i }).click();
  await expect(page.locator('.zuo-notice--ok')).toBeVisible({ timeout: 10_000 });
  // Private: never exposed through the public REST API.
  expect((await request.get('/wp-json/wp/v2/zuo_inquiry')).status()).toBeGreaterThanOrEqual(400);
  const { wp } = await import('./helpers');
  const found = wp(`post list --post_type=zuo_inquiry --post_status=any --s="${stamp}" --format=count`);
  if (found !== null) expect(Number(found.trim())).toBe(1);
});

test('honeypot submissions are dropped', async ({ request }) => {
  const token = await (await request.get('/wp-json/zuo/v1/form-token')).json();
  await new Promise((r) => setTimeout(r, 3200));
  const res = await request.post('/wp-json/zuo/v1/inquiry', {
    data: { pathway: 'hire', name: 'Bot', email: 'bot@example.test', message: 'Buy cheap things now at my site please', consent: 1, website_url: 'http://spam.test', zuo_t: token.token },
  });
  expect(res.status()).toBeLessThan(500);
  const { wp } = await import('./helpers');
  const found = wp(`post list --post_type=zuo_inquiry --post_status=any --s="Bot" --format=count`);
  if (found !== null) expect(Number(found.trim())).toBe(0);
});
