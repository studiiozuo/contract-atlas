import { h, picture, toast, swipeTrack, isTouch, prefersReducedMotion } from '../ui.js';
import { getCatalog, product, money, siblings, setPartner, addToCart, sizeChart, asset, shopUrl } from '../store.js';
import { card } from './components.js';
import { openCart, sizeGuide, navigate } from '../main.js';

let pagesCache = null;
const pages = async () => (pagesCache ||= await (await fetch(asset('assets/pages.json'))).json());

export default async function productView(main, { handle, href, openProduct }) {
  const p = product(handle);
  if (!p) { main.append(h('section.wrap.notfound', h('h1.display', 'Product not found'), h('a.btn', { href: href('/collections/all'), 'data-link': true }, 'Shop everything'))); return {}; }
  const info = await pages();
  const gallery = p.images.filter((i) => !i.duplicate_of && i.kind !== 'sizechart');
  let idx = 0, chosen = null;

  // ---------- gallery: swipe/drag track + depth tilt + zoom ----------
  const slides = gallery.map((img, i) => h('figure.pdp__slide', { 'data-i': i },
    h('button.pdp__zoombtn', { type: 'button', 'aria-label': `Zoom image ${i + 1} of ${gallery.length}`, onclick: () => zoom(i) },
      picture(img, { sizes: '(min-width: 1000px) 55vw, 100vw', eager: i === 0, alt: `${p.title} — ${img.kind === 'packshot' ? 'product photo' : 'worn on location'} ${i + 1}` }))));
  const track = h('div.pdp__track', { 'aria-label': `${p.short} photos — swipe, drag or use arrow keys` }, slides);
  const counter = h('span.pdp__count', `1 / ${gallery.length}`);
  const thumbs = h('div.pdp__thumbs', { role: 'tablist', 'aria-label': 'Choose photo' }, gallery.map((img, i) => h('button.thumb', {
    type: 'button', role: 'tab', 'aria-selected': String(i === 0), 'aria-label': `Photo ${i + 1}`,
    onclick: () => go(i),
  }, picture(img, { sizes: '72px', alt: '' }))));
  const go = (i) => { track.scrollTo({ left: slides[i].offsetLeft, behavior: prefersReducedMotion() ? 'auto' : 'smooth' }); };
  track.addEventListener('scroll', () => {
    const i = Math.round(track.scrollLeft / track.clientWidth);
    if (i !== idx) { idx = i; counter.textContent = `${i + 1} / ${gallery.length}`; thumbs.querySelectorAll('.thumb').forEach((t, j) => t.setAttribute('aria-selected', String(j === i))); }
  }, { passive: true });
  swipeTrack(track);
  if (!isTouch() && !prefersReducedMotion()) {
    track.addEventListener('pointermove', (e) => {
      const r = track.getBoundingClientRect(); const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
      track.style.setProperty('--rx', `${(-y * 5).toFixed(2)}deg`); track.style.setProperty('--ry', `${(x * 7).toFixed(2)}deg`);
    });
    track.addEventListener('pointerleave', () => { track.style.setProperty('--rx', '0deg'); track.style.setProperty('--ry', '0deg'); });
  }

  function zoom(i) {
    const img = gallery[i];
    const big = h('img', { src: asset(img.webp[1600] || img.webp[960]), alt: `${p.title} — enlarged photo ${i + 1}`, draggable: 'false' });
    let s = 1, tx = 0, ty = 0, start = null; const pts = new Map(); let pinch0 = 0, s0 = 1;
    const apply = () => { big.style.transform = `translate(${tx}px, ${ty}px) scale(${s})`; };
    const stage = h('div.zoom__stage', big);
    stage.addEventListener('dblclick', () => { s = s > 1 ? 1 : 2.5; tx = ty = 0; apply(); });
    stage.addEventListener('wheel', (e) => { e.preventDefault(); s = Math.min(5, Math.max(1, s - e.deltaY * 0.002)); if (s === 1) tx = ty = 0; apply(); }, { passive: false });
    stage.addEventListener('pointerdown', (e) => { stage.setPointerCapture(e.pointerId); pts.set(e.pointerId, e); start = { x: e.clientX - tx, y: e.clientY - ty }; if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch0 = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); s0 = s; } });
    stage.addEventListener('pointermove', (e) => {
      if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, e);
      if (pts.size === 2) { const [a, b] = [...pts.values()]; s = Math.min(5, Math.max(1, s0 * Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) / pinch0)); }
      else if (s > 1) { tx = e.clientX - start.x; ty = e.clientY - start.y; }
      apply();
    });
    const end = (e) => pts.delete(e.pointerId);
    stage.addEventListener('pointerup', end); stage.addEventListener('pointercancel', end);
    const d = h('dialog.zoom', { 'aria-label': 'Zoomed product photo' }, stage,
      h('div.zoom__bar', h('button.btn.btn--ghost', { type: 'button', onclick: () => { s = Math.min(5, s + 0.75); apply(); }, 'aria-label': 'Zoom in' }, '+'),
        h('button.btn.btn--ghost', { type: 'button', onclick: () => { s = Math.max(1, s - 0.75); if (s === 1) tx = ty = 0; apply(); }, 'aria-label': 'Zoom out' }, '−'),
        h('button.btn', { type: 'button', onclick: () => d.close() }, 'Close')),
      h('p.zoom__hint', isTouch() ? 'Pinch to zoom · drag to pan' : 'Scroll or double-click to zoom · drag to pan'));
    d.addEventListener('close', () => d.remove());
    document.body.append(d); d.showModal();
  }

  // ---------- purchase panel ----------
  const sib = siblings(p);
  const colours = sib.length > 1 ? h('div.colours', { role: 'group', 'aria-label': 'Colorway' }, h('p.label', `Colorway: ${p.colorway}`),
    h('div.colours__row', sib.map((q) => h('a.colour', {
      href: href(`/products/${q.handle}`), 'data-link': true, 'aria-current': q === p ? 'true' : 'false', 'aria-label': `${q.colorway}${q === p ? ' (selected)' : ''}`,
      style: { '--sw': q.palette[0] || (q.colorway === 'Pink' ? '#F899DF' : '#0b0b0b') },
      onclick: (e) => { if (q === p) return; e.preventDefault(); const swap = () => navigate(`/products/${q.handle}`); document.startViewTransition && !prefersReducedMotion() ? document.startViewTransition(swap) : swap(); },
    }, h('i'), q.colorway)))) : null;

  const sizeBtns = p.variants.map((v) => h('button.size', {
    type: 'button', role: 'radio', 'aria-checked': 'false', disabled: !v.available, 'aria-label': `${v.title}${v.available ? '' : ', sold out'}`,
    onclick: () => select(v),
  }, v.title));
  const sizes = h('div.sizes.sizes--lg', { role: 'radiogroup', 'aria-label': 'Size' }, sizeBtns);
  const addBtn = h('button.btn.btn--block.pdp__add', { type: 'button', onclick: add, 'data-magnetic': true }, 'Select a size');
  const stickyBtn = h('button.btn', { type: 'button', onclick: () => (chosen ? add() : sizes.scrollIntoView({ behavior: 'smooth', block: 'center' })) }, 'Select a size');
  const sticky = h('div.sticky-buy', { 'aria-hidden': 'true', inert: true }, h('div', h('strong', p.short), h('span', money(p.price))), stickyBtn);
  function select(v) {
    chosen = v;
    sizeBtns.forEach((b, i) => b.setAttribute('aria-checked', String(p.variants[i] === v)));
    const t = `Add to bag — ${v.title}`; addBtn.textContent = t; stickyBtn.textContent = t;
  }
  function add() {
    if (!chosen) { toast('Choose a size first'); sizes.querySelector('.size:not([disabled])')?.focus(); return; }
    try { addToCart(p.handle, chosen.id); toast(`${p.short} (${chosen.title}) added to bag`); openCart(); } catch (e) { toast(e.message); }
  }
  const inStock = p.variants.filter((v) => v.available).map((v) => v.title);
  const partner = setPartner(p);
  const sec = (title, body, open = false) => h('details.acc', { open }, h('summary', title), h('div.acc__b', body));

  const panel = h('div.pdp__info',
    h('nav.crumbs', { 'aria-label': 'Breadcrumb' }, h('a', { href: href('/collections/all'), 'data-link': true }, 'Shop'), ' / ',
      p.collections[0] ? h('a', { href: href(`/collections/${p.collections[0]}`), 'data-link': true }, getCatalog().collections.find((c) => c.handle === p.collections[0])?.title) : null),
    h('h1.pdp__t', p.title.replace(/^PER7ECTION\s+/, '')),
    h('p.pdp__price', money(p.price)),
    colours,
    h('div.pdp__sizehead', h('p.label', 'Size'), sizeChart(p) ? h('button.linkish', { type: 'button', onclick: () => sizeGuide(p) }, 'Size guide') : null),
    sizes,
    h('p.fine', inStock.length ? `In stock: ${inStock.join(', ')}` : 'Currently sold out'),
    addBtn,
    partner ? h('a.pdp__partner', { href: href(`/products/${partner.handle}`), 'data-link': true }, 'Complete the set → ', h('b', partner.short), ` ${money(partner.price)}`) : null,
    sec('Description', h('p', p.description), true),
    sec('Shipping', [h('p', 'Free U.S. shipping. Premade items are on hand — please allow 2–3 days for processing; shipped via USPS for domestic orders.'), h('a', { href: shopUrl(info.shipping.canonical) }, 'Full shipping policy')]),
    sec('Returns', [h('p', info.returns.paragraphs[0]), h('a', { href: shopUrl(info.returns.canonical) }, 'Refund policy')]),
    sec('Questions', h('p', 'Email ', h('a', { href: 'mailto:support@per7ection.net' }, 'support@per7ection.net'), ' — include your order number for order questions.')));

  const related = (getCatalog().collections.find((c) => c.handle === p.collections[0])?.products || []).map(product).filter((q) => q && q !== p);
  main.append(
    h('section.pdp', h('div.pdp__gallery', track, h('div.pdp__meta', counter, h('span.fine', 'Drag · swipe · tap to zoom')), thumbs), panel),
    related.length ? h('section.wrap.related', { 'aria-labelledby': 'relH' }, h('h2#relH.display.sm', 'COMPLETE THE LOOK'), h('div.grid', related.map((q) => card(q, { href, openProduct })))) : null,
    sticky);
  addBtn.insertAdjacentElement('afterend', h('span.sr-only', { 'aria-live': 'polite' }));

  // sticky purchase bar when the main button scrolls away
  let raf = 0;
  const check = () => { raf = 0; const show = addBtn.getBoundingClientRect().bottom < 0; if (show !== sticky.classList.contains('show')) { sticky.classList.toggle('show', show); sticky.setAttribute('aria-hidden', String(!show)); sticky.inert = !show; } };
  const onScroll = () => { if (!raf) raf = requestAnimationFrame(check); };
  addEventListener('scroll', onScroll, { passive: true });

  // structured data with real offers
  const ld = h('script', { type: 'application/ld+json' });
  ld.textContent = JSON.stringify({ '@context': 'https://schema.org', '@type': 'ProductGroup', name: p.title, brand: { '@type': 'Brand', name: 'PER7ECTION' }, description: p.description, url: p.url, productGroupID: String(p.id), variesBy: 'https://schema.org/size',
    hasVariant: p.variants.map((v) => ({ '@type': 'Product', name: `${p.title} - ${v.title}`, size: v.title, offers: { '@type': 'Offer', price: v.price, priceCurrency: 'USD', availability: `https://schema.org/${v.available ? 'InStock' : 'OutOfStock'}`, url: `${p.url}?variant=${v.id}` } })) });
  main.append(ld);
  document.title = `${p.title} — PER7ECTION`;
  return { dispose() { removeEventListener('scroll', onScroll); sticky.remove(); } };
}
