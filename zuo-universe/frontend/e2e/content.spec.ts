import { expect, test } from '@playwright/test';
import { ENVIRONMENTS, watchErrors } from './helpers';

test.describe('server-rendered content (JavaScript disabled)', () => {
  test.use({ javaScriptEnabled: false });

  test('home has identity, nexus portals and no JS dependency', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('h1')).toContainText('Yang Zuo', { ignoreCase: true });
    await expect(page.getByText('One Mind. Infinite Creation.', { exact: false }).first()).toBeVisible();
    await expect(page.locator('.zuo-portal__link')).toHaveCount(6);
    await expect(page.locator('html')).toHaveClass(/no-js/);
    await expect(page.locator('canvas')).toHaveCount(0);
  });

  for (const [key, path] of ENVIRONMENTS) {
    test(`environment ${key} renders at ${path}`, async ({ page }) => {
      const res = await page.goto(path);
      expect(res?.status()).toBe(200);
      await expect(page.locator('h1')).toHaveCount(1);
      await expect(page.locator('main')).not.toBeEmpty();
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', new RegExp(`${path}$`));
    });
  }

  test('economics calculator works without JavaScript', async ({ page }) => {
    await page.goto('/command-center/?econ_episodes=24');
    await expect(page.locator('.zuo-econ__out').first()).toContainText('$12,000');
  });

  test('unknown URL is a 404', async ({ page }) => {
    const res = await page.goto('/definitely-not-a-page/');
    expect(res?.status()).toBe(404);
  });
});

test('JSON-LD describes the person and ventures', async ({ request }) => {
  const html = await (await request.get('/')).text();
  const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
  const graph = blocks.flatMap((b) => b['@graph'] ?? [b]);
  const person = graph.find((n) => n['@type'] === 'Person');
  expect(person?.name).toBe('Yang Zuo');
  expect(JSON.stringify(person)).toContain('San Diego');
  expect(graph.filter((n) => n['@type'] === 'Organization').length).toBeGreaterThanOrEqual(3);
});

test('sitemap lists environments and excludes private types', async ({ request }) => {
  const index = await (await request.get('/wp-sitemap.xml')).text();
  expect(index).toContain('wp-sitemap-zuo-');
  expect(index).not.toContain('zuo_inquiry');
  expect(index).not.toContain('sitemap-users');
  const env = index.match(/<loc>([^<]*wp-sitemap-zuo-[^<]*)<\/loc>/)?.[1];
  expect(env).toBeTruthy();
  const body = await (await request.get(env!)).text();
  expect(body).toContain('/engineering-lab/');
});

test('REST: public routes work, users endpoint hidden, inquiry route validates', async ({ request }) => {
  const econ = await (await request.get('/wp-json/zuo/v1/economics?episodes=12')).json();
  expect(econ.revenue).toBe(6000);
  expect((await request.get('/wp-json/wp/v2/users')).status()).toBe(404);
  const bad = await request.post('/wp-json/zuo/v1/inquiry', { data: { name: 'x' } });
  expect([400, 403, 422]).toContain(bad.status());
});

test('security headers are sent', async ({ request }) => {
  const res = await request.get('/');
  expect(res.headers()['x-content-type-options']).toBe('nosniff');
  expect(res.headers()['x-frame-options']).toBe('SAMEORIGIN');
});

test('no console errors across environments (JS on)', async ({ page }) => {
  const errors = watchErrors(page);
  for (const [, path] of ENVIRONMENTS) {
    await page.goto(`${path}?nointro`);
    await page.waitForTimeout(600);
  }
  expect(errors).toEqual([]);
});
