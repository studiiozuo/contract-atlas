// Static staging preview (hash routing) for hosts that can't serve AVIF: copies app/ -> dist/preview
// without .avif files and turns AVIF <source>s off. Used for the private claude.ai staging artifact.
import { cpSync, rmSync, readFileSync, writeFileSync } from 'node:fs';
const root = new URL('../', import.meta.url).pathname, out = `${root}dist/preview`;
rmSync(out, { recursive: true, force: true });
cpSync(`${root}app`, out, { recursive: true, filter: (s) => !s.endsWith('.avif') });
let html = readFileSync(`${out}/index.html`, 'utf8');
html = html.replace("routing: 'hash', assetBase: ''", "routing: 'hash', assetBase: '', avif: false")
  .replace('</title>', '</title>\n<meta name="claude:search" content="Staging preview of the PER7ECTION District, an immersive 3D streetwear flagship store. Visitors scroll through a night-time concrete storefront, explore a Three.js showroom of the V2 sweatsuit sets and nylon pieces, browse editorial collection and product pages, and check out on the brand\'s Shopify store. Dark brutalist look with oversized type and brand pink accents.">');
writeFileSync(`${out}/index.html`, html);
console.log('dist/preview ready');
