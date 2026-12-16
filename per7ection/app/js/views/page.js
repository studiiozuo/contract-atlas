import { h } from '../ui.js';
import { asset, links, shopUrl } from '../store.js';

export default async function page(main, { key, href }) {
  if (key === '404') {
    main.append(h('section.wrap.notfound', h('p.eyebrow', '404'), h('h1.display', 'NOT ON THE FLOOR'), h('a.btn', { href: href('/collections/all'), 'data-link': true }, 'Shop everything')));
    return {};
  }
  const pages = await (await fetch(asset('assets/pages.json'))).json();
  const pg = pages[key];
  const extra = {
    contact: [h('div.contact', h('a.btn', { href: `mailto:${links.email}` }, `Email ${links.email}`), h('a.btn.btn--ghost', { href: links.track }, 'Track an order'), h('a.btn.btn--ghost', { href: links.instagram, rel: 'noopener' }, 'Instagram @per7ectionn'))],
    about: [h('a.btn', { href: href('/collections/v2-sweatsuits'), 'data-link': true }, 'Shop the V2 sets')],
  }[key] || [];
  main.append(h(`article.wrap.prose.prose--${key}`,
    h('p.eyebrow', 'PER7ECTION'),
    h('h1.display', { 'data-split': true }, pg.title.toUpperCase()),
    pg.paragraphs.map((t, i) => (/^[A-Z][A-Z\s:&'-]+:?$/.test(t) || /:$/.test(t) ? h('h2', t.replace(/:$/, '')) : h('p', { 'data-reveal': i > 1 }, t))),
    extra,
    h('p.fine', 'Authoritative version: ', h('a', { href: shopUrl(pg.canonical) }, shopUrl(pg.canonical).replace('https://', '')))));
  document.title = `${pg.title} — PER7ECTION`;
  return {};
}
