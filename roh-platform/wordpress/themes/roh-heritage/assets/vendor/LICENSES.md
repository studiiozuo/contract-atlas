# Third-party assets bundled with ROH Heritage

| Asset | Version | Files | License | Source |
|---|---|---|---|---|
| MapLibre GL JS | 4.7.1 | `vendor/maplibre/maplibre-gl.js`, `maplibre-gl.css` | BSD-3-Clause (see `vendor/maplibre/LICENSE.txt`) | npm `maplibre-gl` |
| Natural Earth land (1:50m) and country boundaries (1:110m) | via `world-atlas` 2.0.2 | `assets/data/land-50m.geojson`, `assets/data/borders-110m.geojson` | Natural Earth data: **public domain**. `world-atlas` packaging: ISC, © Mike Bostock | npm `world-atlas`, converted with `topojson-client` (ISC), coordinates rounded to 3 decimals |
| three.js | r170 (0.170.0) | `vendor/three/three.module.min.js` | MIT (`vendor/three/LICENSE`) | npm `three` |
| Lenis | 1.1.18 | `vendor/lenis/lenis.min.js`, `lenis.css` | MIT (`vendor/lenis/LICENSE`) | npm `lenis` |
| Fraunces | @fontsource 5.3.1 | `assets/fonts/fraunces-*.woff2` | SIL Open Font License 1.1 (`assets/fonts/OFL-Fraunces.txt`) | npm `@fontsource/fraunces` |
| Oswald | @fontsource 5.3.1 | `assets/fonts/oswald-*.woff2` | SIL OFL 1.1 (`assets/fonts/OFL-Oswald.txt`) | npm `@fontsource/oswald` |
| Inter | @fontsource 5.3.1 | `assets/fonts/inter-*.woff2` | SIL OFL 1.1 (`assets/fonts/OFL-Inter.txt`) | npm `@fontsource/inter` |
| Caveat | @fontsource 5.3.1 | `assets/fonts/caveat-*.woff2` | SIL OFL 1.1 (`assets/fonts/OFL-Caveat.txt`) | npm `@fontsource/caveat` |

Attribution shown on the site: "Natural Earth (public domain)" in the map attribution control
and below the map, plus a fonts/map credit line in the footer.

No external tiles, glyphs, sprites or CDNs are used: the map renders entirely from the
files above, so it works offline and sends no visitor data to third parties.

Regenerating the GeoJSON (from a scratch directory with `world-atlas` and `topojson-client` installed):

```js
import fs from 'fs';
import * as topo from 'topojson-client';
const land = JSON.parse(fs.readFileSync('node_modules/world-atlas/land-50m.json'));
const countries = JSON.parse(fs.readFileSync('node_modules/world-atlas/countries-110m.json'));
const round = (g) => JSON.parse(JSON.stringify(g, (k, v) => typeof v === 'number' ? Math.round(v * 1000) / 1000 : v));
fs.writeFileSync('land-50m.geojson', JSON.stringify(round(topo.feature(land, land.objects.land))));
fs.writeFileSync('borders-110m.geojson', JSON.stringify({ type: 'Feature', properties: {}, geometry: round(topo.mesh(countries, countries.objects.countries, (a, b) => a !== b)) }));
```
