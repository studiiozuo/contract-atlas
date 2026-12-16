// Lab performance + accessibility measurement with Lighthouse (mobile + desktop presets).
// Usage: node tools/serve.mjs 4173 & node tests/lighthouse.mjs [baseUrl]
// Results: docs/test-results/lighthouse-<preset>-<route>.json (scores + key metrics only).
// NOTE: lab numbers from a headless sandbox (software GL, simulated throttling). They are not
// field Core Web Vitals; re-measure on the staging host and in Search Console / CrUX after launch.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
const base = process.argv[2] || 'http://localhost:4173/';
const wp = !base.includes(':4173');
const routes = wp
  ? { home: '', home3d: '?3d=low', collection: 'collections/v2-sweatsuits', product: 'products/per7ection-v2-hoodie-black' }
  : { home: '', home3d: '?3d=low#/', collection: '#/collections/v2-sweatsuits', product: '#/products/per7ection-v2-hoodie-black' };
const tag = wp ? 'wp' : 'static';
const out = new URL('../docs/test-results/', import.meta.url).pathname; mkdirSync(out, { recursive: true });
const bin = new URL('../node_modules/.bin/lighthouse', import.meta.url).pathname;
for (const preset of ['mobile', 'desktop']) {
  for (const [name, hash] of Object.entries(routes)) {
    const tmp = `/tmp/lh-${preset}-${name}.json`;
    const args = [base + hash, '--quiet', '--output=json', `--output-path=${tmp}`, '--only-categories=performance,accessibility,best-practices,seo',
      '--chrome-flags=--headless=new --no-sandbox --enable-unsafe-swiftshader --use-angle=swiftshader'];
    if (preset === 'desktop') args.push('--preset=desktop');
    try { execFileSync(bin, args, { env: { ...process.env, CHROME_PATH: '/opt/pw-browsers/chromium' }, stdio: 'inherit', timeout: 240000 }); }
    catch (e) { console.log(`lighthouse ${preset}/${name} failed: ${e.message.split('\n')[0]}`); continue; }
    const r = JSON.parse(readFileSync(tmp, 'utf8')); rmSync(tmp);
    const a = r.audits;
    const summary = {
      url: r.finalDisplayedUrl, preset, fetched: r.fetchTime,
      scores: Object.fromEntries(Object.entries(r.categories).map(([k, v]) => [k, Math.round(v.score * 100)])),
      metrics: { LCP_ms: a['largest-contentful-paint']?.numericValue, CLS: a['cumulative-layout-shift']?.numericValue, TBT_ms: a['total-blocking-time']?.numericValue, FCP_ms: a['first-contentful-paint']?.numericValue, SI_ms: a['speed-index']?.numericValue },
      lcp_element: a['largest-contentful-paint-element']?.details?.items?.[0]?.items?.[0]?.node?.snippet,
      a11y_failures: Object.values(a).filter((x) => x.score === 0 && r.categories.accessibility.auditRefs.some((ref) => ref.id === x.id)).map((x) => x.id),
      note: (name === 'home3d' ? 'Forces the WebGL storefront on; in this sandbox WebGL is CPU-emulated (SwiftShader), so TBT here is a worst case, not a GPU device. ' : '') + 'Lab data (Lighthouse simulated throttling) - INP is a field metric; TBT is its lab proxy.',
    };
    writeFileSync(`${out}lighthouse-${tag}-${preset}-${name}.json`, JSON.stringify(summary, null, 1));
    console.log(tag, preset, name, JSON.stringify(summary.scores), 'LCP', Math.round(summary.metrics.LCP_ms), 'CLS', summary.metrics.CLS?.toFixed(3), 'TBT', Math.round(summary.metrics.TBT_ms));
  }
}
