import { h, picture, toast } from '../ui.js';
import { getCatalog, product, imagesOf, money, heroImage } from '../store.js';
import { card, gsapReady } from './components.js';

export default async function showroom(main, { href, openProduct, tier3d }) {
  const cat = getCatalog();
  const v2 = (cat.collections.find((c) => c.handle === 'v2-sweatsuits')?.products || []).map(product).filter(Boolean);
  const nylon = (cat.collections.find((c) => c.handle === 'signature-nylon-pieces')?.products || []).map(product).filter(Boolean);
  const all = [...v2, ...nylon];
  const toItem = (p) => ({ ...p, img: imagesOf(p, 'packshot')[0] || heroImage(p) });
  // campaign wall: one distinct on-location photo per product, never duplicates
  const seen = new Set(); const posters = [];
  for (const p of all) for (const img of imagesOf(p, 'lifestyle')) if (!seen.has(img.key) && posters.length < 5 && !posters.some((q) => q._p === p.handle)) { seen.add(img.key); posters.push({ ...img, _p: p.handle }); }

  const stage = h('div.sr__stage', { role: 'application', 'aria-label': '3D showroom. Drag or swipe to look around, scroll or pinch to move, arrow keys when focused. Product buttons open details.' });
  const zones = h('div.sr__zones', { role: 'group', 'aria-label': 'Go to zone' },
    [['entrance', 'Entrance'], ['v2', 'V2 Exhibition'], ['nylon', 'Nylon Rack'], ['campaign', 'Campaign Wall']].map(([k, l]) => h('button.chip', { type: 'button', 'data-z': k, onclick: () => goto(k) }, l)));
  const light = h('div.sr__light', { role: 'group', 'aria-label': 'V2 lighting' }, h('span.label', 'V2 light'),
    ['black', 'pink'].map((c) => h('button.swatch', { type: 'button', 'data-c': c, 'aria-pressed': String(c === 'black'), onclick: (e) => { scene?.setAccent(c); light.querySelectorAll('.swatch').forEach((b) => b.setAttribute('aria-pressed', String(b === e.currentTarget))); } }, h('i'), c === 'black' ? 'Black' : 'Pink')));
  const help = h('p.sr__help', 'Drag to look · scroll / pinch to walk · tap a garment');

  const list = h('section.wrap.sr__list', { 'aria-labelledby': 'srListH' },
    h('h2#srListH.display.sm', 'ON THE FLOOR'), h('p.fine', 'Everything in the showroom, in a regular list.'),
    h('div.grid', all.map((p) => card(p, { href, openProduct }))));

  main.append(h('section.sr', { 'aria-labelledby': 'srH' },
    h('header.sr__head', h('p.eyebrow', 'The PER7ECTION District'), h('h1#srH.display', 'THE SHOWROOM'), zones, light),
    stage, help), list);

  let scene = null, alive = true;
  const fallback = () => {
    stage.classList.add('static');
    stage.replaceChildren(h('div.sr__static',
      h('p.fine', '3D is off on this device — here is the floor as a gallery.'),
      h('div.sr__wall', posters.slice(0, 3).map((img) => picture(img, { sizes: '33vw', alt: 'PER7ECTION campaign photograph' })))));
    zones.hidden = true; light.hidden = true; help.hidden = true;
  };
  function goto(z) { scene?.goto(z); zones.querySelectorAll('.chip').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.z === z))); }

  if (tier3d === 'off') fallback();
  else {
    stage.append(h('div.sr__loading', { role: 'status' }, 'Opening the showroom…'));
    const [{ mountShowroom }, gsap] = await Promise.all([import('../three/showroom.js'), gsapReady()]);
    if (alive) {
      scene = await mountShowroom(stage, {
        tier: tier3d, gsap, v2: v2.map(toItem), nylon: nylon.map(toItem), posters,
        onSelect: (p) => openProduct(product(p.handle), { from: 'showroom' }),
        onGiveUp: () => { scene?.dispose(); scene = null; fallback(); toast('Switched to the lightweight showroom for smoother browsing'); },
      });
      stage.querySelector('.sr__loading')?.remove();
      if (!alive) scene.dispose(); else setTimeout(() => goto('v2'), 400);
    }
  }
  document.title = 'Showroom — PER7ECTION';
  return { dispose() { alive = false; scene?.dispose(); } };
}
