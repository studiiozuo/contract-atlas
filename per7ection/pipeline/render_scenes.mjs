// Agent 03/04: renders original environment stills from the procedural Three.js scene.
// These are the $0, CC0 "flagship storefront" + "mobile composition" images used as the
// static fallback poster (no-WebGL / save-data / reduced motion) and for social sharing.
// Usage: node tools/serve.mjs 4173 & node pipeline/render_scenes.mjs
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const OUT = new URL('../backup/renders-raw/', import.meta.url).pathname; mkdirSync(OUT, { recursive: true });
const shots = [
  { name: 'storefront', w: 1600, h: 900, p: 0.0, accent: 'black' },
  { name: 'storefront-approach', w: 1600, h: 900, p: 0.38, accent: 'black' },
  { name: 'storefront-pink', w: 1600, h: 900, p: 0.2, accent: 'pink' },
  { name: 'storefront-doors', w: 1600, h: 900, p: 0.62, accent: 'pink' },
  { name: 'interior', w: 1600, h: 900, p: 1.0, accent: 'black' },
  { name: 'mobile-storefront', w: 720, h: 1280, p: 0.1, accent: 'black' },
  { name: 'mobile-pink', w: 720, h: 1280, p: 0.45, accent: 'pink' },
  { name: 'mobile-interior', w: 720, h: 1280, p: 0.95, accent: 'pink' },
];
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });
for (const s of shots) {
  const page = await browser.newPage({ viewport: { width: s.w, height: s.h }, deviceScaleFactor: 1 });
  await page.goto('http://localhost:4173/?render=1&3d=high#/');
  await page.waitForFunction(() => window.__p7, null, { timeout: 60000 });
  await page.addStyleTag({ content: '.hero__ui,.hero__skip,.hero__progress,.hdr,.ticker,.tabbar,.hero__stage::after{display:none!important}.hero__stage::after{content:none!important}' });
  await page.evaluate(({ p, accent }) => { window.__p7.setAccent(accent); window.__p7.setProgress(p); }, s);
  await page.waitForTimeout(5000);
  await page.locator('.hero__stage').screenshot({ path: `${OUT}${s.name}.png` });
  console.log('rendered', s.name);
  await page.close();
}
await browser.close();
writeFileSync(`${OUT}README.txt`, 'Raw renders of the procedural PER7ECTION District scene (pipeline/render_scenes.mjs). CC0, $0.\n');
