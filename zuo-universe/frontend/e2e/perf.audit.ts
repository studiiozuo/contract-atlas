import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { test } from '@playwright/test';

const PAGES = ['/', '/animation-studio/', '/engineering-lab/', '/ip-gallery/', '/venture-district/', '/command-center/'];
const OUT = fileURLToPath(new URL('../../tests/results/perf.json', import.meta.url));

test('measure Web Vitals and 3D frame rate', async ({ page, browser }, info) => {
  const rows: Record<string, unknown>[] = [];
  for (const path of PAGES) {
    await page.addInitScript(() => {
      const w = window as unknown as Record<string, number>;
      w.__lcp = 0; w.__cls = 0; w.__long = 0;
      new PerformanceObserver((l) => { for (const e of l.getEntries()) w.__lcp = e.startTime; }).observe({ type: 'largest-contentful-paint', buffered: true });
      new PerformanceObserver((l) => { for (const e of l.getEntries() as unknown as { value: number; hadRecentInput: boolean }[]) if (!e.hadRecentInput) w.__cls += e.value; }).observe({ type: 'layout-shift', buffered: true });
      new PerformanceObserver((l) => { w.__long += l.getEntries().length; }).observe({ type: 'longtask', buffered: true });
    });
    await page.goto(`${path}?nointro`, { waitUntil: 'load' });
    await page.waitForTimeout(2500); // let lazy islands and the scene settle
    const m = await page.evaluate(async () => {
      const w = window as unknown as Record<string, number>;
      // Median FPS over 3 s of rAF while the visible scene renders.
      const times: number[] = [];
      await new Promise<void>((done) => {
        const start = performance.now();
        const loop = (t: number) => { times.push(t); if (t - start < 3000) requestAnimationFrame(loop); else done(); };
        requestAnimationFrame(loop);
      });
      const deltas = times.slice(1).map((t, i) => t - times[i]).sort((a, b) => a - b);
      const median = deltas[Math.floor(deltas.length / 2)] || 16.7;
      const res = performance.getEntriesByType('resource') as PerformanceResourceTiming[];
      const fcp = performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? null;
      const gl = document.createElement('canvas').getContext('webgl2');
      const dbg = gl?.getExtension('WEBGL_debug_renderer_info');
      return {
        fcp, lcp: w.__lcp, cls: w.__cls, longTasks: w.__long, fps: Math.round(1000 / median),
        canvases: document.querySelectorAll('canvas').length,
        jsBytes: res.filter((r) => r.initiatorType === 'script' || r.name.endsWith('.js')).reduce((a, r) => a + (r.encodedBodySize || 0), 0),
        transferBytes: res.reduce((a, r) => a + (r.transferSize || r.encodedBodySize || 0), 0),
        renderer: dbg && gl ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)).replace(/\(.*?\)/g, '').slice(0, 40) : 'none',
      };
    });
    rows.push({ page: path, device: info.project.name, ...m, lcp: Math.round(m.lcp), fcp: m.fcp && Math.round(m.fcp) });
  }
  mkdirSync(fileURLToPath(new URL('../../tests/results/', import.meta.url)), { recursive: true });
  const prev = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : { results: [] };
  const results = [...prev.results.filter((r: { device: string }) => r.device !== info.project.name), ...rows];
  writeFileSync(OUT, JSON.stringify({
    meta: { measured: new Date().toISOString(), browser: `Chromium ${browser.version()}`, server: 'PHP built-in server + SQLite (local, uncached)', gpu: 'SwiftShader software WebGL (no GPU in CI) - real devices render faster' },
    results,
  }, null, 2));
});
