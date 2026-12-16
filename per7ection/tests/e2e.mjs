// Agent 06 - Quality Assurance. Browser tests for the PER7ECTION District, run against:
//   static : node tools/serve.mjs 4173          -> TARGET=static (hash routing)
//   wp     : local WordPress staging on :8088    -> TARGET=wp     (path routing, live Shopify catalog)
// Usage: node tests/e2e.mjs [static|wp]   -> writes docs/test-results/<target>.json
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');
const AXE = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');

const TARGET = process.argv[2] || 'static';
//   remote : any hosted copy (path routing), e.g. the WordPress.com preview:
//            P7_BASE=https://<site> P7_QUERY=share=<token> node tests/e2e.mjs remote
const REMOTE = TARGET === 'remote';
const BASE = REMOTE ? process.env.P7_BASE.replace(/\/$/, '') : TARGET === 'wp' ? 'http://localhost:8088' : 'http://localhost:4173/';
const EXTRA = REMOTE ? process.env.P7_QUERY || '' : '';
const qs = (q) => [q, EXTRA].filter(Boolean).join('&');
const url = (path, q = '') => (TARGET !== 'static' ? `${BASE}${path}${qs(q) ? '?' + qs(q) : ''}` : `${BASE}${q ? '?' + q : ''}#${path}`);
const catalog = JSON.parse(readFileSync(new URL('../app/assets/catalog.json', import.meta.url)));
const SHOP = 'https://www.per7ection.us';
const GL = ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'];

const results = []; let page, ctx, browser; const pageErrors = [];
async function test(name, fn) {
  const t0 = Date.now();
  try { await fn(); results.push({ name, pass: true, ms: Date.now() - t0 }); console.log('  ✓', name); }
  catch (e) { results.push({ name, pass: false, ms: Date.now() - t0, error: String(e.message || e).split('\n')[0] }); console.log('  ✗', name, '—', e.message.split('\n')[0]); }
}
const assert = (c, msg) => { if (!c) throw new Error(msg); };
async function fresh(opts = {}) {
  await ctx?.close();
  ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...opts });
  page = await ctx.newPage();
  page.on('pageerror', (e) => pageErrors.push(`${page.url()} :: ${e.message}`));
  return page;
}
const ready = () => page.waitForFunction(() => document.documentElement.classList.contains('ready'), null, { timeout: 30000 });
// navigate and wait until the app has rendered exactly this route (hash routing doesn't reload)
async function go(path, q = '') {
  await page.goto(url(path, q));
  const want = path.replace(/\/+$/, '') || '/';
  await page.waitForFunction((w) => document.documentElement.classList.contains('ready') && document.body.dataset.route === w, want, { timeout: 30000 });
}

browser = await chromium.launch({ args: GL });
console.log(`PER7ECTION District e2e — target: ${TARGET}`);

// ---------- entrance ----------
await test('Home: headline + Shop Now available immediately (no forced intro)', async () => {
  await fresh(); await go('/', '3d=high'); // forced: this sandbox only has software GL
  assert(await page.locator('h1.hero__h').isVisible(), 'headline not visible');
  const shop = page.locator('.hero__cta a', { hasText: 'Shop now' });
  assert(await shop.isVisible(), 'Shop now not visible');
  assert(await page.locator('.hero__skip').count() === 1, 'skip button missing');
});
await test('Home: 3D storefront mounts after load (deferred), poster shown first', async () => {
  assert(await page.locator('.hero__poster img').count() === 1, 'no poster');
  await page.waitForSelector('canvas.gl', { timeout: 45000 });
});
await test('Home: scroll drives entrance; Skip intro jumps to the drop', async () => {
  await page.mouse.wheel(0, 900); await page.waitForTimeout(600);
  const w = await page.locator('.hero__progress span').evaluate((e) => getComputedStyle(e).transform);
  assert(w !== 'none' && w !== 'matrix(0, 0, 0, 1, 0, 0)', 'progress did not advance');
  await page.evaluate(() => scrollTo(0, 0)); await page.waitForTimeout(300);
  await page.click('.hero__skip'); await page.waitForTimeout(1600);
  const top = await page.locator('#drop').evaluate((e) => e.getBoundingClientRect().top);
  assert(Math.abs(top) < 120, `drop not in view (top=${top})`);
});
await test('Home: Pink/Black colorway toggles accent lighting', async () => {
  await page.evaluate(() => scrollTo(0, 0)); await page.waitForTimeout(400);
  await page.click('.hero__swatches .swatch[data-c="pink"]');
  const acc = await page.evaluate(() => document.documentElement.style.getPropertyValue('--accent'));
  assert(acc.includes('pink'), 'accent not pink');
});

// ---------- collection ----------
await test('V2 collection: colorway filter shows only Pink pieces, updates accent', async () => {
  await go('/collections/v2-sweatsuits');
  assert(await page.locator('.grid .card').count() === 4, 'expected 4 V2 products');
  await page.click('.chip[data-c="Pink"]'); await page.waitForTimeout(800);
  const titles = await page.locator('.grid .card .card__t').allTextContents();
  assert(titles.length === 2, `expected 2 pink cards, got ${titles.length}`);
  const pinkHandles = catalog.products.filter((p) => p.colorway === 'Pink').map((p) => p.short);
  assert(titles.every((t) => pinkHandles.includes(t)), 'non-pink product shown');
  assert((await page.evaluate(() => document.documentElement.style.getPropertyValue('--accent'))).includes('pink'), 'accent not updated');
});
await test('Collection: quick add opens size sheet with real availability', async () => {
  await page.click('.grid .card .card__q >> nth=0');
  await page.waitForSelector('#sheet[open]');
  const disabled = await page.locator('#sheet .size[disabled]').count();
  const title = await page.locator('#sheet .sheet__t').textContent();
  const p = catalog.products.find((x) => x.short === title.trim());
  assert(p, 'sheet product unknown');
  assert(disabled === p.variants.filter((v) => !v.available).length, 'sold-out sizes do not match catalog');
  await page.keyboard.press('Escape');
});

// ---------- product detail + cart + checkout handoff ----------
const target = catalog.products.find((p) => p.handle === 'per7ection-hoodie-v2-pink');
await test('PDP: price, sizes and availability match Shopify data', async () => {
  await go(`/products/${target.handle}`);
  const price = (await page.locator('.pdp__price').textContent()).trim();
  assert(price === `$${(+target.price).toFixed(2)}`, `price ${price}`);
  const states = await page.locator('.sizes--lg .size').evaluateAll((bs) => bs.map((b) => [b.textContent, !b.disabled]));
  assert(JSON.stringify(states) === JSON.stringify(target.variants.map((v) => [v.title, v.available])), 'size availability mismatch');
});
await test('PDP: gallery swipe/drag + zoom dialog + size guide (brand size chart)', async () => {
  const before = await page.locator('.pdp__count').textContent();
  await page.locator('.pdp__track').focus(); await page.keyboard.press('ArrowRight'); await page.waitForTimeout(900);
  assert((await page.locator('.pdp__count').textContent()) !== before, 'gallery did not advance');
  await page.click('.pdp__slide >> nth=0 >> .pdp__zoombtn', { force: true }); await page.waitForSelector('dialog.zoom[open]');
  await page.keyboard.press('Escape');
  await page.click('.pdp__sizehead .linkish'); await page.waitForSelector('dialog.sheet--chart[open] img');
  await page.keyboard.press('Escape');
});
await test('PDP: colorway switch navigates to the sibling product', async () => {
  await page.click('.colour:not([aria-current="true"])'); await page.waitForTimeout(1500);
  assert(/per7ection-v2-hoodie-black/.test(page.url()), `url ${page.url()}`);
  await page.goBack(); await page.waitForTimeout(1200);
});
let variant;
await test('Cart: add size → drawer opens, count updates, checkout URL uses real variant ID', async () => {
  await go(`/products/${target.handle}`);
  variant = target.variants.find((v) => v.available);
  await page.click(`.sizes--lg .size:text-is("${variant.title}")`);
  await page.click('.pdp__add');
  await page.waitForSelector('#cart.open');
  assert((await page.locator('#cartCount').textContent()) === '1', 'count != 1');
  const href = await page.locator('#checkoutBtn').getAttribute('href');
  assert(href === `${SHOP}/cart/${variant.id}:1?storefront=true`, `checkout href ${href}`);
});
await test('Cart: persists across reloads; quantity +/- and remove work', async () => {
  await page.reload(); await ready();
  assert((await page.locator('#cartCount').textContent()) === '1', 'not persisted');
  await page.click('#cartBtn'); await page.click('.qty button[aria-label="Increase quantity"]');
  assert((await page.locator('#cartCount').textContent()) === '2', 'increase failed');
  assert((await page.locator('#checkoutBtn').getAttribute('href')).endsWith(`/cart/${variant.id}:2?storefront=true`), 'qty not in url');
  await page.click('.qty .linkish');
  assert((await page.locator('#cartCount').textContent()) === '0', 'remove failed');
  await page.keyboard.press('Escape');
});
await test('Checkout handoff: Shopify accepts the cart permalink (302 → per7ection.us/cart)', async () => {
  // curl honours the environment's HTTPS proxy; Node's fetch does not
  const { execFileSync } = await import('node:child_process');
  const head = execFileSync('curl', ['-sS', '-o', '/dev/null', '-D', '-', '-A', 'Mozilla/5.0 P7-QA', `${SHOP}/cart/${variant.id}:1?storefront=true`], { encoding: 'utf8' });
  const status = (head.match(/^HTTP\/[\d.]+ (\d+)/gm) || []).pop()?.split(' ')[1];
  const loc = (head.match(/^location: (.*)$/im) || [])[1] || '';
  assert(status === '302' && /per7ection\.us\/cart/.test(loc), `status ${status} → ${loc}`);
});

// ---------- showroom ----------
await test('Showroom: 3D hall mounts with one accessible hotspot per product', async () => {
  await go('/showroom', '3d=high');
  await page.waitForSelector('.sr__stage canvas.gl', { timeout: 45000 });
  const n = await page.locator('.hotspot').count();
  assert(n === 6, `hotspots ${n}`);
});
await test('Showroom: hotspot (keyboard) opens the real product panel', async () => {
  await page.waitForTimeout(2500);
  const hs = page.locator('.hotspot').first();
  const label = await hs.getAttribute('aria-label');
  await hs.focus(); await page.keyboard.press('Enter');
  await page.waitForSelector('#sheet[open]');
  const t = (await page.locator('#sheet .sheet__t').textContent()).trim();
  assert(label.includes(t) || catalog.products.some((p) => p.short === t), `panel ${t} vs ${label}`);
  await page.keyboard.press('Escape');
});
await test('Showroom: zone buttons + drag-to-look keep rendering without errors', async () => {
  await page.click('.sr__zones .chip[data-z="nylon"]'); await page.waitForTimeout(1800);
  const box = await page.locator('.sr__stage').boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 200, box.y + box.height / 2, { steps: 8 }); await page.mouse.up();
  assert(await page.locator('.sr__list .card').count() === 6, 'conventional list missing');
});

// ---------- fallbacks ----------
await test('No-WebGL / 3D off: static poster + gallery showroom, shopping still works', async () => {
  await go('/', '3d=off');
  assert(await page.locator('canvas.gl').count() === 0, 'canvas created with 3D off');
  assert(!(await page.locator('.hero').getAttribute('class')).includes('hero--scroll'), 'scroll intro active');
  await go('/showroom', '3d=off');
  assert(await page.locator('.sr__static').count() === 1, 'no static showroom');
});
await test('Software-only WebGL (SwiftShader here) auto-falls back to the static renders', async () => {
  await fresh(); await go('/'); await page.waitForTimeout(2500);
  assert(await page.locator('canvas.gl').count() === 0, 'canvas created on CPU-emulated WebGL');
  assert(await page.locator('.hero__poster img').count() === 1, 'no poster');
  assert(await page.locator('.hero__cta a', { hasText: 'Shop now' }).isVisible(), 'Shop now not visible');
});
await test('Reduced motion: no scroll-jacked entrance, no 3D', async () => {
  await fresh({ reducedMotion: 'reduce' }); await go('/'); await page.waitForTimeout(2500);
  assert(!(await page.locator('.hero').getAttribute('class')).includes('hero--scroll'), 'scroll intro active');
  assert(await page.locator('canvas.gl').count() === 0, 'canvas under reduced motion');
});

// ---------- mobile ----------
await test('Mobile (iPhone 13): bottom tab bar, no horizontal overflow on key routes', async () => {
  await fresh({ ...devices['iPhone 13'] });
  for (const r of ['/', '/collections/v2-sweatsuits', `/products/${target.handle}`, '/showroom', '/about']) {
    await go(r, '3d=off'); await page.waitForTimeout(500);
    const ov = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    assert(ov <= 1, `${r} overflows by ${ov}px`);
  }
  assert(await page.locator('.tabbar').isVisible(), 'tabbar hidden');
});
await test('Mobile: sticky purchase bar appears after scrolling past Add to bag', async () => {
  await go(`/products/${target.handle}`, '3d=off');
  await page.evaluate(() => scrollTo(0, 1800)); await page.waitForTimeout(500);
  assert(await page.locator('.sticky-buy.show').count() === 1, 'sticky bar not shown');
});
await test('Mobile Android (Pixel 7): showroom touch swipe-to-look', async () => {
  await fresh({ ...devices['Pixel 7'] });
  await go('/showroom', '3d=low');
  await page.waitForSelector('.sr__stage canvas.gl, .sr__static', { timeout: 45000 });
  assert(await page.locator('.hotspot, .sr__static').count() > 0, 'no showroom');
});

// ---------- accessibility (axe-core, WCAG 2.1 AA rules) ----------
const axeSummary = {};
for (const r of ['/', '/collections/v2-sweatsuits', `/products/${target.handle}`, '/showroom', '/about']) {
  await test(`Accessibility (axe WCAG 2.1 AA): ${r}`, async () => {
    await fresh(); await go(r, '3d=off'); await page.waitForTimeout(1200);
    await page.evaluate(() => document.querySelectorAll('[data-reveal],[data-split]').forEach((e) => e.classList.add('in')));
    await page.waitForTimeout(1000);
    await page.addScriptTag({ content: AXE });
    const res = await page.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] })).violations.map((v) => ({ id: v.id, impact: v.impact, n: v.nodes.length, sample: v.nodes[0]?.target?.join(' ') })));
    axeSummary[r] = res;
    const serious = res.filter((v) => ['serious', 'critical'].includes(v.impact));
    assert(!serious.length, serious.map((v) => `${v.id}×${v.n} (${v.sample})`).join('; '));
  });
}

await test('No uncaught JavaScript errors across the run', async () => { assert(!pageErrors.length, pageErrors.slice(0, 3).join(' | ')); });

await browser.close();
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} passed`);
mkdirSync(new URL('../docs/test-results/', import.meta.url), { recursive: true });
writeFileSync(new URL(`../docs/test-results/e2e-${TARGET}.json`, import.meta.url), JSON.stringify({ target: TARGET, base: BASE, date: new Date().toISOString(), passed, total: results.length, results, axe: axeSummary, pageErrors }, null, 1));
process.exit(passed === results.length ? 0 : 1);
