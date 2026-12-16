// Packages the WordPress deliverables:
//   dist/per7ection-district.zip  (theme = PHP shell + the full static app under /app)
//   dist/p7-shopify-bridge.zip    (plugin)
import { cpSync, rmSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
const root = new URL('../', import.meta.url).pathname;
const themeApp = `${root}wp/per7ection-district/app`;
rmSync(themeApp, { recursive: true, force: true });
// --no-avif: WebP-only theme for hosts with an upload cap (WordPress.com: ~20 MB per ZIP).
// The theme detects the missing AVIF files and stops emitting AVIF <source>s.
const noAvif = process.argv.includes('--no-avif');
cpSync(`${root}app`, themeApp, { recursive: true, filter: (src) => !src.endsWith('/app/index.html') && !(noAvif && src.endsWith('.avif')) });
mkdirSync(`${root}dist`, { recursive: true });
for (const name of ['per7ection-district', 'p7-shopify-bridge']) {
  rmSync(`${root}dist/${name}.zip`, { force: true });
  execFileSync('zip', ['-qr', `${root}dist/${name}.zip`, name, '-x', '*.DS_Store'], { cwd: `${root}wp` });
  console.log(`dist/${name}.zip`);
}
