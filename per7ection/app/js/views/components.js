import { h, picture } from '../ui.js';
import { money, heroImage, imagesOf, isAvailable, asset } from '../store.js';

const loaded = new Map();
export function loadScript(src) {
  if (!loaded.has(src)) loaded.set(src, new Promise((res, rej) => { const s = document.createElement('script'); s.src = asset(src); s.onload = res; s.onerror = rej; document.head.append(s); }));
  return loaded.get(src);
}
export async function gsapReady() {
  await loadScript('vendor/gsap.min.js');
  await loadScript('vendor/ScrollTrigger.min.js');
  window.gsap.registerPlugin(window.ScrollTrigger);
  return window.gsap;
}
export const idle = (fn) => ('requestIdleCallback' in window ? requestIdleCallback(fn, { timeout: 1500 }) : setTimeout(fn, 200));

// Product card: packshot, swaps to an on-body photo on hover, quick-add opens the size sheet.
export function card(p, { href, openProduct, sizes = '(min-width: 1000px) 25vw, (min-width: 640px) 45vw, 80vw' }) {
  const alt = imagesOf(p, 'lifestyle')[0];
  const sold = !isAvailable(p);
  return h('article.card', { 'data-reveal': true },
    h('a.card__media', { href: href(`/products/${p.handle}`), 'data-link': true, 'aria-label': `${p.title}, ${money(p.price)}` },
      picture(heroImage(p), { sizes, alt: '' }),
      alt ? picture(alt, { sizes, cls: 'pic card__alt', alt: '' }) : null,
      sold ? h('span.badge', 'Sold out') : null),
    h('div.card__b',
      h('div', h('a.card__t', { href: href(`/products/${p.handle}`), 'data-link': true }, p.short), h('p.card__p', money(p.price))),
      sold ? null : h('button.card__q', { type: 'button', onclick: () => openProduct(p), 'aria-label': `Quick add ${p.short}` }, '+ Add')),
    h('ul.card__sizes', { 'aria-label': 'Sizes in stock' }, p.variants.map((v) => h(`li${v.available ? '' : '.out'}`, { title: v.available ? 'In stock' : 'Sold out' }, v.title))));
}

export function posterSrc() { return asset('assets/renders/storefront-1600.webp'); }
export { asset };
