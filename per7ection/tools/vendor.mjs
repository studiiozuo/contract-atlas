// Copies open-source runtime deps into app/ so the site self-hosts everything (no CDN, local fonts).
import { cpSync, mkdirSync } from 'node:fs';
const nm = new URL('../node_modules/', import.meta.url), app = new URL('../app/', import.meta.url);
const copy = (from, to) => { mkdirSync(new URL('.', new URL(to, app)), { recursive: true }); cpSync(new URL(from, nm), new URL(to, app)); };
copy('three/build/three.module.min.js', 'vendor/three.module.min.js');
copy('three/build/three.core.min.js', 'vendor/three.core.min.js');
copy('three/examples/jsm/environments/RoomEnvironment.js', 'vendor/RoomEnvironment.js');
copy('gsap/dist/gsap.min.js', 'vendor/gsap.min.js');
copy('gsap/dist/ScrollTrigger.min.js', 'vendor/ScrollTrigger.min.js');
copy('@fontsource/archivo-black/files/archivo-black-latin-400-normal.woff2', 'fonts/archivo-black.woff2');
copy('@fontsource/barlow-condensed/files/barlow-condensed-latin-600-normal.woff2', 'fonts/barlow-condensed-600.woff2');
copy('@fontsource/barlow-condensed/files/barlow-condensed-latin-700-normal.woff2', 'fonts/barlow-condensed-700.woff2');
copy('@fontsource-variable/space-grotesk/files/space-grotesk-latin-wght-normal.woff2', 'fonts/space-grotesk.woff2');
copy('@fontsource-variable/inter-tight/files/inter-tight-latin-wght-normal.woff2', 'fonts/inter-tight.woff2');
console.log('vendored three, gsap, fonts');
