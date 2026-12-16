import { loadCatalog, onCart, cartLines, cartCount, cartSubtotal, setQty, checkoutUrl, money, heroImage, addToCart, sizeChart, links, clearUnavailable } from './store.js';
import { h, picture, toast, reveal, magnetic } from './ui.js';
import { tier, set3d } from './three/capability.js';

const CFG = window.P7_CONFIG;
const views = {
  home: () => import('./views/home.js'),
  collection: () => import('./views/collection.js'),
  product: () => import('./views/product.js'),
  showroom: () => import('./views/showroom.js'),
  page: () => import('./views/page.js'),
};

// ---------- routing (hash for static hosting, real paths under WordPress) ----------
export function href(path) {
  return CFG.routing === 'path' ? (CFG.base || '') + path : '#' + path;
}
function currentPath() {
  if (CFG.routing === 'path') return location.pathname.replace(CFG.base || '', '') || '/';
  return location.hash.replace(/^#/, '') || '/';
}
function match(path) {
  const p = path.split('?')[0].replace(/\/+$/, '') || '/';
  let m;
  if (p === '/') return ['home', {}];
  if ((m = p.match(/^\/collections\/([\w-]+)$/))) return ['collection', { handle: m[1] }];
  if ((m = p.match(/^\/products\/([\w-]+)$/))) return ['product', { handle: m[1] }];
  if (p === '/showroom') return ['showroom', {}];
  if ((m = p.match(/^\/(about|contact|shipping|returns)$/))) return ['page', { key: m[1] }];
  return ['page', { key: '404' }];
}

let current = null; let navToken = 0;
async function render() {
  const token = ++navToken;
  const [name, params] = match(currentPath());
  const main = document.getElementById('main');
  const mod = await views[name]();
  if (token !== navToken) return;
  try { current?.dispose?.(); } catch (e) { console.warn(e); }
  // each view renders into its own container so a superseded (slower) render can be discarded whole
  const root = document.createElement('div'); root.className = 'view';
  main.replaceChildren(root);
  document.body.dataset.view = name;
  const view = await mod.default(root, { ...params, href, openProduct, tier3d: tier() });
  if (token !== navToken) { view?.dispose?.(); root.remove(); return; }
  current = view;
  document.querySelectorAll('.hdr__nav a, .tabbar a, .ftr nav a').forEach((a) => a.setAttribute('aria-current', a.getAttribute('href') === href(currentPath()) ? 'page' : 'false'));
  document.querySelectorAll('.tabbar [data-tab]').forEach((t) => t.classList.toggle('on', t.dataset.tab === ({ home: 'home', showroom: 'showroom' }[name] || (name === 'collection' || name === 'product' ? 'shop' : ''))));
  reveal(root); magnetic(document);
  document.body.dataset.route = currentPath().split('?')[0].replace(/\/+$/, '') || '/';
  if (!history.state?.keepScroll) window.scrollTo(0, 0);
}

function rewriteLinks(root = document) {
  // static markup uses #/ links; under WordPress path routing rewrite them once
  if (CFG.routing !== 'path') return;
  root.querySelectorAll('a[data-link]').forEach((a) => { const hr = a.getAttribute('href'); if (hr.startsWith('#/')) a.setAttribute('href', href(hr.slice(1))); });
}
export function navigate(path) {
  if (CFG.routing === 'path') { history.pushState({}, '', href(path)); render(); }
  else location.hash = path;
}
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[data-link]');
  if (!a || e.metaKey || e.ctrlKey || e.shiftKey || CFG.routing !== 'path') return;
  e.preventDefault(); history.pushState({}, '', a.getAttribute('href')); render();
});
addEventListener(CFG.routing === 'path' ? 'popstate' : 'hashchange', render);

// ---------- cart drawer ----------
const drawer = document.getElementById('cart');
let lastFocus = null;
export function openCart() {
  lastFocus = document.activeElement;
  drawer.removeAttribute('inert'); drawer.setAttribute('aria-hidden', 'false'); drawer.classList.add('open');
  document.getElementById('cartBtn').setAttribute('aria-expanded', 'true');
  drawer.querySelector('.x').focus();
}
function closeCart() {
  drawer.classList.remove('open'); drawer.setAttribute('aria-hidden', 'true'); drawer.setAttribute('inert', '');
  document.getElementById('cartBtn').setAttribute('aria-expanded', 'false');
  lastFocus?.focus?.();
}
drawer.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) closeCart(); });
addEventListener('keydown', (e) => { if (e.key === 'Escape' && drawer.classList.contains('open')) closeCart(); });
document.getElementById('cartBtn').addEventListener('click', openCart);
document.getElementById('tabBag').addEventListener('click', openCart);

function renderCart() {
  const n = cartCount();
  document.getElementById('cartCount').textContent = n;
  document.getElementById('tabCount').textContent = n;
  const body = document.getElementById('cartBody'), foot = document.getElementById('cartFoot');
  const ls = cartLines();
  if (!ls.length) {
    body.replaceChildren(h('div.empty', h('p', 'Your bag is empty.'), h('a.btn', { href: href('/collections/all'), 'data-link': true, onclick: closeCart }, 'Shop the drop')));
    foot.replaceChildren();
    return;
  }
  body.replaceChildren(...ls.map((l) => h('div.line',
    picture(heroImage(l.product), { sizes: '88px', cls: 'line__img' }),
    h('div.line__info',
      h('a.line__t', { href: href(`/products/${l.product.handle}`), 'data-link': true, onclick: closeCart }, l.product.short),
      h('p.line__m', `Size ${l.variant.title} · ${money(l.variant.price)}`),
      h('div.qty', { role: 'group', 'aria-label': `Quantity for ${l.product.short} size ${l.variant.title}` },
        h('button', { type: 'button', 'aria-label': 'Decrease quantity', onclick: () => setQty(l.variantId, l.qty - 1) }, '−'),
        h('span', { 'aria-live': 'polite' }, l.qty),
        h('button', { type: 'button', 'aria-label': 'Increase quantity', onclick: () => setQty(l.variantId, l.qty + 1) }, '+'),
        h('button.linkish', { type: 'button', onclick: () => setQty(l.variantId, 0) }, 'Remove'))),
    h('p.line__p', money(l.qty * +l.variant.price)))));
  foot.replaceChildren(
    h('p.sub', h('span', 'Subtotal'), h('strong', money(cartSubtotal()))),
    h('p.fine', 'Shipping, taxes, discount codes and set offers are calculated on the secure PER7ECTION checkout (Shopify).'),
    h('a.btn.btn--block', { href: checkoutUrl(), id: 'checkoutBtn', 'data-magnetic': true }, 'Checkout securely'),
    h('p.fine', 'You\'ll continue on per7ection.us with your bag ready.'),
  );
}
onCart(renderCart);

// ---------- product quick view (used by showroom hotspots & quick add) ----------
const sheet = document.getElementById('sheet');
sheet.addEventListener('click', (e) => { if (e.target === sheet || e.target.closest('[data-close]')) sheet.close(); });
export function openProduct(p, { from } = {}) {
  let chosen = null;
  const sizes = h('div.sizes', { role: 'radiogroup', 'aria-label': 'Size' }, p.variants.map((v) => h('button.size', {
    type: 'button', role: 'radio', 'aria-checked': 'false', disabled: !v.available, 'aria-label': `${v.title}${v.available ? '' : ' — sold out'}`,
    onclick: (e) => { chosen = v; sizes.querySelectorAll('.size').forEach((b) => b.setAttribute('aria-checked', String(b === e.currentTarget))); add.disabled = false; add.textContent = `Add ${v.title} — ${money(v.price)}`; },
  }, v.title)));
  const add = h('button.btn.btn--block', { type: 'button', disabled: true, onclick: () => {
    try { addToCart(p.handle, chosen.id); sheet.close(); toast(`${p.short} (${chosen.title}) added to bag`); openCart(); } catch (err) { toast(err.message); }
  } }, 'Select a size');
  const chart = sizeChart(p);
  sheet.replaceChildren(h('div.sheet__in',
    h('button.x', { type: 'button', 'data-close': true, 'aria-label': 'Close' }, '✕'),
    h('div.sheet__media', picture(heroImage(p), { sizes: '(min-width: 800px) 40vw, 90vw', eager: true })),
    h('div.sheet__info',
      h('p.eyebrow', p.colorway ? `${p.colorway} colorway` : 'Signature Nylon'),
      h('h2#sheetTitle.sheet__t', p.short),
      h('p.price', money(p.price)),
      h('p.desc', p.description),
      h('p.label', 'Size'), sizes,
      chart ? h('button.linkish', { type: 'button', onclick: () => sizeGuide(p) }, 'Size guide') : null,
      add,
      h('a.btn.btn--ghost.btn--block', { href: href(`/products/${p.handle}`), 'data-link': true, onclick: () => sheet.close() }, 'Full product details'))));
  sheet.showModal();
  sheet.dataset.from = from || '';
}
export function sizeGuide(p) {
  const chart = sizeChart(p);
  const d = h('dialog.sheet.sheet--chart', { 'aria-label': `${p.short} size chart` },
    h('div.sheet__in.chart', h('button.x', { type: 'button', 'aria-label': 'Close size chart', onclick: () => d.close() }, '✕'),
      h('h2', 'Size guide'), h('p.fine', `${p.short} — measurements in inches, from the PER7ECTION size chart.`),
      picture(chart, { sizes: '(min-width: 800px) 700px, 95vw', alt: `${p.title} size chart` }),
      h('p.fine', `Questions about fit? Email ${links.email}. All sales are final — please check measurements before ordering.`)));
  d.addEventListener('close', () => d.remove());
  d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
  document.body.append(d); d.showModal();
}

// ---------- 3D toggle ----------
const t3 = document.getElementById('toggle3d');
const sync3d = () => { t3.textContent = `3D: ${tier() === 'off' ? 'off' : 'on'}`; t3.setAttribute('aria-pressed', String(tier() !== 'off')); };
t3.addEventListener('click', () => { set3d(tier() === 'off'); sync3d(); render(); });

// ---------- header behaviour ----------
let lastY = 0;
addEventListener('scroll', () => {
  const y = scrollY; const hdr = document.getElementById('hdr');
  hdr.classList.toggle('scrolled', y > 40);
  hdr.classList.toggle('hide', y > 300 && y > lastY && !drawer.classList.contains('open'));
  lastY = y;
}, { passive: true });

// ---------- boot ----------
(async () => {
  rewriteLinks();
  await loadCatalog();
  const removed = clearUnavailable();
  renderCart(); sync3d();
  if (removed) toast(`${removed} item${removed > 1 ? 's' : ''} in your bag sold out and ${removed > 1 ? 'were' : 'was'} removed`);
  await render();
  document.documentElement.classList.add('ready');
})();
