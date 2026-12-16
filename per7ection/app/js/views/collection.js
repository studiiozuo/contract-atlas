import { h, picture, cursorLight, prefersReducedMotion } from '../ui.js';
import { getCatalog, product, imagesOf, money, heroImage, asset } from '../store.js';
import { card } from './components.js';

const COPY = {
  'v2-sweatsuits': { kicker: 'Exhibition 01 — V2', title: 'OUR PER7ECT LIFESTYLE SETS “V2”', lede: 'This drop brings back the very first sweatsuits PER7ECTION ever released — the original idea, made better with a cleaner design, improved fit and an updated look.' },
  'signature-nylon-pieces': { kicker: 'Exhibition 02 — Nylon', title: 'SIGNATURE NYLON PIECES', lede: null },
  all: { kicker: 'The District', title: 'SHOP EVERYTHING', lede: 'Every PER7ECTION piece currently available. Premade, on hand and ready to ship.' },
};

export default async function collection(main, { handle, href, openProduct }) {
  const cat = getCatalog();
  const col = handle === 'all' ? { handle: 'all', title: 'Everything', products: cat.products.map((p) => p.handle) } : cat.collections.find((c) => c.handle === handle);
  if (!col) { main.append(h('section.wrap.notfound', h('h1.display', 'Collection not found'), h('a.btn', { href: href('/collections/all'), 'data-link': true }, 'Shop everything'))); return {}; }
  const items = col.products.map(product).filter(Boolean);
  const copy = COPY[handle] || { kicker: 'Collection', title: col.title.toUpperCase(), lede: col.description };
  const colourways = [...new Set(items.map((p) => p.colorway).filter(Boolean))];
  let colour = new URLSearchParams(location.hash.split('?')[1] || location.search).get('color') || 'All';

  const heroImgFor = (c) => {
    const pool = items.filter((p) => c === 'All' || p.colorway === c).flatMap((p) => imagesOf(p, 'lifestyle'));
    return pool[0] || heroImage(items[0]);
  };
  const heroMedia = h('div.col-hero__media');
  const setHeroImg = (c) => heroMedia.replaceChildren(picture(heroImgFor(c), { sizes: '(min-width: 900px) 50vw, 100vw', eager: true, alt: '' }));
  setHeroImg(colour);

  const chips = colourways.length > 1 ? h('div.chips', { role: 'group', 'aria-label': 'Colorway' },
    ['All', ...colourways].map((c) => h('button.chip', { type: 'button', 'data-c': c, 'aria-pressed': String(c === colour), onclick: () => choose(c) }, c === 'All' ? 'All colorways' : c))) : null;

  const grid = h('div.grid', { 'aria-live': 'polite' });
  const outfits = h('div.outfits');
  const fillGrid = () => grid.replaceChildren(...items.filter((p) => colour === 'All' || p.colorway === colour).map((p) => card(p, { href, openProduct })));
  const fillOutfits = () => {
    const groups = (colour === 'All' ? (colourways.length ? colourways : [null]) : [colour]).map((c) => items.filter((p) => p.colorway === c));
    outfits.replaceChildren(...groups.filter((g) => g.length > 1).map((g) => h('div.outfit', { 'data-reveal': true },
      h('div.outfit__pieces', g.map((p) => h('a', { href: href(`/products/${p.handle}`), 'data-link': true, 'aria-label': p.short }, picture(heroImage(p), { sizes: '(min-width: 900px) 22vw, 45vw', alt: p.title })))),
      h('div.outfit__info', h('p.eyebrow', g[0].colorway ? `Full look — ${g[0].colorway}` : 'Full look'),
        h('p.outfit__t', g.map((p) => p.short).join(' + ')),
        h('p.outfit__p', money(g.reduce((s, p) => s + p.price, 0)), h('small', ' for both pieces; any set offer is applied at checkout')),
        h('div.outfit__btns', g.map((p) => h('button.btn.btn--ghost', { type: 'button', onclick: () => openProduct(p) }, `Add ${p.short.replace(/\s*(Pink|Black)$/, '')}`)))))));
  };

  // Fabric close-ups: high-resolution crops of the brand's own photos (zoom, not invention)
  const detailSrc = items.flatMap((p) => imagesOf(p, 'packshot').slice(0, 1).map((img) => ({ img, p })));
  const details = h('div.details', detailSrc.slice(0, 4).map(({ img, p }, i) => h('figure.detail', { 'data-reveal': true },
    h('div.detail__zoom', { role: 'img', 'aria-label': `Close-up of the ${p.short} print and fabric`, style: { backgroundImage: `url(${asset(img.webp[1600] || img.webp[960])})`, backgroundPosition: ['50% 42%', '50% 55%', '46% 40%', '54% 60%'][i] } }),
    h('figcaption', `${p.short} — close-up`))));

  const hero = h(`section.col-hero.col-hero--${handle}`, { 'aria-labelledby': 'colH' },
    h('div.col-hero__text',
      h('p.eyebrow', copy.kicker),
      h('h1#colH.display', { 'data-split': true }, copy.title),
      copy.lede ? h('p.lede', copy.lede) : null,
      chips,
      h('p.fine', `${items.length} piece${items.length === 1 ? '' : 's'} · ${items.filter((p) => p.variants.some((v) => v.available)).length} in stock`)),
    heroMedia);

  main.append(hero,
    h('section.wrap', { 'aria-label': 'Products' }, grid),
    handle !== 'all' ? h('section.wrap.looks', { 'aria-labelledby': 'lookH' }, h('h2#lookH.display.sm', 'THE FULL LOOK'), outfits) : null,
    handle !== 'all' && detailSrc.length ? h('section.wrap', { 'aria-labelledby': 'detH' }, h('h2#detH.display.sm', 'UP CLOSE'), details) : null,
    h('section.wrap.cta-band', h('p.display.sm', 'Walk the collection in 3D'), h('a.btn', { href: href('/showroom'), 'data-link': true, 'data-magnetic': true }, 'Enter the showroom')));

  fillGrid(); fillOutfits(); applyAccent(colour);
  const unlight = cursorLight(hero);

  function applyAccent(c) {
    document.documentElement.style.setProperty('--accent', c === 'Pink' ? 'var(--pink)' : 'var(--bone)');
    hero.dataset.colour = c;
  }
  function choose(c) {
    if (c === colour) return;
    colour = c;
    chips?.querySelectorAll('.chip').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.c === c)));
    const swap = () => { fillGrid(); fillOutfits(); setHeroImg(c); applyAccent(c); grid.querySelectorAll('[data-reveal]').forEach((e) => e.classList.add('in')); outfits.querySelectorAll('[data-reveal]').forEach((e) => e.classList.add('in')); };
    if (document.startViewTransition && !prefersReducedMotion()) document.startViewTransition(swap); else swap();
  }
  document.title = `${col.title} — PER7ECTION`;
  return { dispose() { unlight(); document.documentElement.style.removeProperty('--accent'); } };
}
