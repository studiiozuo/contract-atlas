#!/usr/bin/env node
/**
 * ROH Heritage theme — screenshots + accessibility smoke test.
 *
 * Usage:
 *   node tests/e2e/screenshots.mjs [baseUrl]
 *
 * Env:
 *   ROH_BASE_URL       default http://localhost:8080
 *   ROH_AXE_PATH       optional path to axe-core's axe.min.js (otherwise resolved from node_modules)
 *   ROH_WP_DEBUG_LOG   optional path to wp-content/debug.log; theme-originating lines are reported
 *   ROH_EXPEDITION     expedition slug for the single page (default clay-and-fire)
 *
 * Writes PNGs to docs/screenshots/ (1440px desktop + 390px mobile, deviceScaleFactor 1)
 * and docs/screenshots/a11y-report.json. Exits non-zero on console errors, page errors,
 * failed same-origin requests, serious/critical axe violations or a missing/duplicate h1.
 */
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const outDir = path.join(root, 'docs/screenshots');
fs.mkdirSync(outDir, { recursive: true });

const BASE = (process.argv[2] || process.env.ROH_BASE_URL || 'http://localhost:8080').replace(/\/$/, '');
const EXP = process.env.ROH_EXPEDITION || 'clay-and-fire';
const PAGES = [
	{ name: 'home', path: '/' },
	{ name: 'expeditions', path: '/expeditions/' },
	{ name: 'expedition-single', path: `/expeditions/${EXP}/` },
	{ name: 'map', path: '/expedition-map/', map: true },
	{ name: 'mission', path: '/mission/' },
];
const VIEWPORTS = [
	{ name: 'desktop', width: 1440, height: 900 },
	{ name: 'mobile', width: 390, height: 844 },
];

/* ---------- axe-core loading (optional) ---------- */
function findAxe() {
	const candidates = [];
	if (process.env.ROH_AXE_PATH) candidates.push(process.env.ROH_AXE_PATH);
	try { candidates.push(require.resolve('axe-core/axe.min.js')); } catch { /* not installed */ }
	for (const c of candidates) {
		if (c && fs.existsSync(c)) return fs.readFileSync(c, 'utf8');
	}
	return null;
}
const axeSource = findAxe();

/* ---------- token contrast (WCAG 2.x relative luminance) ---------- */
const lum = (hex) => {
	const n = hex.replace('#', '');
	const [r, g, b] = [0, 2, 4].map((i) => parseInt(n.slice(i, i + 2), 16) / 255)
		.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const TOKENS = { obsidian: '#121210', charcoal: '#242421', parchment: '#E5D2B1', cream: '#F0E6D2', oxide: '#B73C2B', bronze: '#8D7653', porcelain: '#294A70', stone: '#77716A' };
// Text/background pairs the stylesheet actually uses for body-size text.
const PAIRS = [
	['cream', 'obsidian'], ['parchment', 'obsidian'], ['cream', 'charcoal'], ['parchment', 'charcoal'],
	['cream', 'oxide'], ['cream', 'porcelain'], ['obsidian', 'parchment'], ['obsidian', 'cream'],
];
const contrast = PAIRS.map(([fg, bg]) => {
	const r = ratio(TOKENS[fg], TOKENS[bg]);
	return { fg, bg, ratio: Math.round(r * 100) / 100, aa: r >= 4.5 };
});

/* ---------- in-page basic checks ---------- */
const basicChecks = () => {
	const name = (el) => (el.getAttribute('aria-label') || el.getAttribute('aria-labelledby') && (document.getElementById(el.getAttribute('aria-labelledby'))?.textContent || '') || el.textContent || el.getAttribute('title') || el.getAttribute('value') || '').trim();
	const visible = (el) => !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length);
	return {
		lang: document.documentElement.getAttribute('lang') || '',
		title: document.title,
		h1: document.querySelectorAll('h1').length,
		imgNoAlt: [...document.querySelectorAll('img')].filter((i) => !i.hasAttribute('alt')).length,
		buttonsNoName: [...document.querySelectorAll('button')].filter((b) => visible(b) && !name(b)).map((b) => b.outerHTML.slice(0, 120)),
		linksNoName: [...document.querySelectorAll('a[href]')].filter((a) => visible(a) && !name(a)).map((a) => a.outerHTML.slice(0, 120)),
		skipLink: !!document.querySelector('a.roh-skip-link[href="#roh-main"]') && !!document.getElementById('roh-main'),
		demoLabels: [...document.querySelectorAll('.roh-label--demo')].length,
		duplicateIds: (() => { const seen = {}; document.querySelectorAll('[id]').forEach((e) => { seen[e.id] = (seen[e.id] || 0) + 1; }); return Object.keys(seen).filter((k) => seen[k] > 1); })(),
	};
};

const results = [];
let failures = 0;
const browser = await chromium.launch();

for (const vp of VIEWPORTS) {
	const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1 });
	for (const pg of PAGES) {
		const page = await context.newPage();
		const consoleErrors = [];
		const failedRequests = [];
		page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
		page.on('pageerror', (e) => consoleErrors.push(`pageerror: ${e.message}`));
		page.on('response', (r) => { if (r.url().startsWith(BASE) && r.status() >= 400) failedRequests.push(`${r.status()} ${r.url()}`); });
		page.on('requestfailed', (r) => { if (r.url().startsWith(BASE)) failedRequests.push(`failed ${r.url()} ${r.failure()?.errorText}`); });

		const url = BASE + pg.path;
		const resp = await page.goto(url, { waitUntil: 'networkidle', timeout: 60000 });
		if (pg.map) {
			await page.waitForSelector('.roh-map.map-ready, .roh-map.no-map', { timeout: 20000 }).catch(() => consoleErrors.push('map did not become ready within 20s'));
			await page.waitForTimeout(800);
		}
		await page.waitForTimeout(2200); // let the title sequence settle
		const file = path.join(outDir, `${pg.name}-${vp.name}.png`);
		await page.screenshot({ path: file, fullPage: true });

		const basic = await page.evaluate(basicChecks);
		let axe = null;
		if (axeSource) {
			await page.addScriptTag({ content: axeSource });
			axe = await page.evaluate(async () => {
				// eslint-disable-next-line no-undef
				const r = await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } });
				return r.violations.map((v) => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.length, sample: v.nodes.slice(0, 2).map((n) => n.target.join(' ')) }));
			});
		}

		/* Interaction checks */
		const interactions = {};
		if (pg.name === 'home' && vp.name === 'mobile') {
			const toggle = page.locator('.roh-nav-toggle');
			await toggle.click();
			interactions.mobileMenuOpens = await page.locator('#roh-primary-nav').isVisible();
			await page.keyboard.press('Escape');
			interactions.mobileMenuClosesOnEscape = !(await page.locator('#roh-primary-nav').isVisible());
		}
		if (pg.name === 'home' && vp.name === 'desktop') {
			const shop = page.locator('#roh-primary-nav button[aria-controls="roh-sub-shop"]');
			await shop.focus();
			await page.keyboard.press('Enter');
			interactions.submenuOpensWithKeyboard = await page.locator('#roh-sub-shop').isVisible();
			await page.keyboard.press('Escape');
			interactions.submenuClosesOnEscape = !(await page.locator('#roh-sub-shop').isVisible());
		}
		if (pg.map) {
			const pin = page.locator('.roh-pin').first();
			if (await pin.count()) {
				await pin.click();
				interactions.pinOpensPanel = await page.locator('[data-roh-map-panel]').isVisible();
				await page.screenshot({ path: path.join(outDir, `map-panel-${vp.name}.png`), fullPage: false });
				await page.keyboard.press('Escape');
			} else {
				interactions.pinOpensPanel = 'no pins (map fallback list shown)';
			}
			await page.selectOption('[data-roh-map-filters] select[name="status"]', 'upcoming').catch(() => {});
			interactions.filterCount = await page.locator('[data-roh-map-count]').textContent();
		}

		const seriousAxe = (axe || []).filter((v) => v.impact === 'serious' || v.impact === 'critical');
		const ok = resp && resp.status() < 400 && consoleErrors.length === 0 && failedRequests.length === 0 && basic.h1 === 1 && seriousAxe.length === 0
			&& basic.buttonsNoName.length === 0 && basic.linksNoName.length === 0 && basic.imgNoAlt === 0 && basic.duplicateIds.length === 0;
		if (!ok) failures++;
		results.push({ page: pg.name, viewport: vp.name, url, status: resp?.status(), screenshot: path.relative(root, file), ok, consoleErrors, failedRequests, basic, axe, interactions });

		console.log(`${ok ? 'PASS' : 'FAIL'}  ${vp.name.padEnd(7)} ${pg.name.padEnd(18)} HTTP ${resp?.status()}  h1=${basic.h1}  demoLabels=${basic.demoLabels}  console=${consoleErrors.length}  req4xx=${failedRequests.length}  axe=${axe ? axe.length + ' (' + seriousAxe.length + ' serious/critical)' : 'n/a'}`);
		consoleErrors.forEach((e) => console.log('      console:', e));
		failedRequests.forEach((e) => console.log('      request:', e));
		(axe || []).forEach((v) => console.log(`      axe ${v.impact}: ${v.id} — ${v.help} (${v.nodes}) ${v.sample.join(' | ')}`));
		['buttonsNoName', 'linksNoName', 'duplicateIds'].forEach((k) => basic[k].length && console.log(`      ${k}:`, basic[k]));
		if (Object.keys(interactions).length) console.log('      interactions:', JSON.stringify(interactions));
		await page.close();
	}
	await context.close();
}
await browser.close();

console.log('\nToken contrast (WCAG AA 4.5:1 for body text):');
contrast.forEach((c) => console.log(`  ${c.aa ? 'AA ' : 'LOW'} ${c.fg} on ${c.bg}: ${c.ratio}:1`));
if (!axeSource) console.log('\naxe-core not found — only basic checks ran. Install axe-core or set ROH_AXE_PATH.');

let themeLogLines = [];
if (process.env.ROH_WP_DEBUG_LOG && fs.existsSync(process.env.ROH_WP_DEBUG_LOG)) {
	themeLogLines = fs.readFileSync(process.env.ROH_WP_DEBUG_LOG, 'utf8').split('\n').filter((l) => /themes\/roh-heritage/.test(l));
	console.log(`\ndebug.log lines from the theme: ${themeLogLines.length}`);
	themeLogLines.slice(0, 20).forEach((l) => console.log('  ' + l));
	if (themeLogLines.length) failures++;
}

fs.writeFileSync(path.join(outDir, 'a11y-report.json'), JSON.stringify({ base: BASE, generated: new Date().toISOString(), axe: !!axeSource, contrast, results, themeLogLines }, null, 2));
console.log(`\n${failures ? failures + ' check(s) failed' : 'All checks passed'} — screenshots in ${path.relative(process.cwd(), outDir) || outDir}`);
process.exit(failures ? 1 : 0);
