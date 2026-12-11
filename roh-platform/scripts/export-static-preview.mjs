// Export rendered staging pages (http://localhost:8080) into preview-artifact/ as a static multi-page preview.
// Usage: node scripts/export-static-preview.mjs   (staging server must be running)
import fs from 'node:fs'; import path from 'node:path';
const OUT = '/home/user/contract-atlas/roh-platform/preview-artifact';
const THEME = '/home/user/contract-atlas/roh-platform/wordpress/themes/roh-heritage';
fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
const pages = {
  '/': 'index.html', '/expeditions/': 'expeditions.html',
  '/expeditions/clay-and-fire/': 'expedition-001.html', '/expeditions/mended-history/': 'expedition-002.html',
  '/expeditions/hand-pulled-heritage/': 'expedition-003.html', '/expeditions/woven-memory/': 'expedition-004.html',
  '/expedition-map/': 'map.html', '/mission/': 'mission.html', '/films/': 'films.html',
  '/relic-archive/': 'relics.html', '/passport/': 'passport.html', '/shop/': 'shop.html',
};
// copy theme assets (css, js, fonts, data, vendor)
fs.cpSync(path.join(THEME, 'assets'), path.join(OUT, 'theme/assets'), { recursive: true });
const banner = `<div style="position:relative;z-index:9999;background:#B73C2B;color:#F0E6D2;font:600 13px/1.4 Inter,system-ui,sans-serif;padding:8px 16px;text-align:center">Static preview of the ROH staging site · figures are DEMO DATA, not real transactions · checkout and sign-up forms are disabled here</div>`;
// Stops at '&' too, so URLs inside HTML-escaped JSON attributes (&quot;…&quot;) are rewritten one by one.
const urlRe = /(?:https?:)?(?:\\\/|\/){2}localhost:8080((?:\\\/|\/)[^"'\s)<>&]*)?/g;
for (const [route, file] of Object.entries(pages)) {
  let html = await (await fetch('http://localhost:8080' + route)).text();
  // strip WordPress head noise that can't work in a static preview
  html = html.replace(/<link[^>]+rel=["'](?:https:\/\/api\.w\.org\/|alternate|EditURI|pingback|shortlink|wlwmanifest)["'][^>]*>\s*/g, '')
             .replace(/<script[^>]*wp-emoji[\s\S]*?<\/script>\s*/g, '')
             .replace(/<script[^>]*>\s*window\._wpemojiSettings[\s\S]*?<\/script>\s*/g, '')
             .replace(/<link[^>]+wp-includes[^>]*>\s*/g, '');
  html = html.replace(/<link rel='dns-prefetch' href='\/\/localhost' \/>\n?/g, '');
  html = html.replace(urlRe, (m, p = '/') => {
    const esc = m.includes('\\/'); let u = p.replace(/\\\//g, '/');
    const [pathPart, hash = ''] = u.split('#'); const clean = pathPart.split('?')[0];
    let out;
    if (clean.startsWith('/wp-content/themes/roh-heritage/')) out = 'theme/' + clean.slice('/wp-content/themes/roh-heritage/'.length);
    else if (pages[clean]) out = pages[clean] + (hash ? '#' + hash : '');
    else if (clean.startsWith('/wp-json/')) out = '#';
    else out = '#';
    return esc ? out.replace(/\//g, '\\/') : out;
  });
  if (file === 'index.html') html = html.replace(/<\/title>/, '</title>\n<meta name="claude:search" content="Static preview of the ROH — Relics of Humanity website: a dark, museum-like heritage streetwear store whose sales fund documentary expeditions. Browse the funding tracker, four expedition collections, an interactive world map, films and the relic archive. Figures are labelled demo data.">');
  html = html.replace(/<body([^>]*)>/, `<body$1>${banner}`);
  fs.writeFileSync(path.join(OUT, file), html);
  console.log(file, html.length, (html.match(/localhost/g) || []).length, 'leftover localhost refs');
}
// keep only assets referenced
const refs = new Set();
for (const f of Object.values(pages)) for (const m of fs.readFileSync(path.join(OUT, f), 'utf8').matchAll(/theme(?:\\\/|\/)assets(?:\\\/|\/)[^"'\s)<>?]+/g)) refs.add(m[0].replace(/\\\//g, '/'));
console.log('referenced assets', refs.size);
