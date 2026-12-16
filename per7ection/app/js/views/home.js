import { h, picture, swipeTrack, cursorLight, prefersReducedMotion, toast } from '../ui.js';
import { getCatalog, product, imagesOf, money, setPartner, addToCart, asset } from '../store.js';
import { card, gsapReady, idle } from './components.js';
import { openCart } from '../main.js';

export default async function home(main, { href, openProduct, tier3d }) {
  const cat = getCatalog();
  const v2 = cat.collections.find((c) => c.handle === 'v2-sweatsuits')?.products.map(product).filter(Boolean) || [];
  const nylon = cat.collections.find((c) => c.handle === 'signature-nylon-pieces')?.products.map(product).filter(Boolean) || [];
  const reduced = prefersReducedMotion();
  const immersive = tier3d !== 'off' && !reduced;
  let accent = 'black';

  // ---------- 01 cinematic entrance ----------
  const stage = h('div.hero__stage');
  // art-directed static poster: real renders of the scene (portrait on phones) - also the no-WebGL fallback
  const avif = (window.P7_CONFIG || {}).avif !== false;
  const poster = h('picture.hero__poster',
    avif && h('source', { media: '(max-width: 700px)', type: 'image/avif', srcset: `${asset('assets/renders/mobile-storefront-480.avif')} 480w, ${asset('assets/renders/mobile-storefront-720.avif')} 720w`, sizes: '100vw' }),
    h('source', { media: '(max-width: 700px)', type: 'image/webp', srcset: `${asset('assets/renders/mobile-storefront-480.webp')} 480w, ${asset('assets/renders/mobile-storefront-720.webp')} 720w`, sizes: '100vw' }),
    avif && h('source', { type: 'image/avif', srcset: `${asset('assets/renders/storefront-960.avif')} 960w, ${asset('assets/renders/storefront-1600.avif')} 1600w`, sizes: '100vw' }),
    h('img', { src: asset('assets/renders/storefront-1600.webp'), srcset: `${asset('assets/renders/storefront-960.webp')} 960w, ${asset('assets/renders/storefront-1600.webp')} 1600w`, sizes: '100vw', alt: '', width: 1600, height: 900, fetchpriority: 'high', decoding: 'async' }));
  stage.append(poster);
  const prog = h('div.hero__progress', { 'aria-hidden': 'true' }, h('span'));
  const swatch = (c, label) => h('button.swatch', { type: 'button', 'data-c': c, 'aria-pressed': String(c === accent), 'aria-label': `${label} colorway lighting`, onclick: () => setAccent(c) }, h('i'), label);
  const hero = h(`section.hero${immersive ? '.hero--scroll' : ''}`, { 'aria-label': 'PER7ECTION flagship entrance' },
    h('div.hero__pin', stage,
      h('div.hero__ui',
        h('p.eyebrow', 'Los Angeles · Est. 2024 · Night Shift'),
        h('h1.hero__h', { 'data-split': true }, 'OUR LIFESTYLES ARE PER7ECT'),
        h('p.hero__sub', 'The V2 sets are back — the first sweatsuits PER7ECTION ever released, rebuilt with a cleaner design and improved fit.'),
        h('div.hero__cta',
          h('a.btn', { href: href('/collections/v2-sweatsuits'), 'data-link': true, 'data-magnetic': true }, 'Shop now'),
          h('a.btn.btn--ghost', { href: href('/showroom'), 'data-link': true, 'data-magnetic': true }, 'Enter the 3D showroom')),
        h('div.hero__swatches', { role: 'group', 'aria-label': 'Storefront lighting colorway' }, h('span.label', 'Pink or black?'), swatch('black', 'Black'), swatch('pink', 'Pink'))),
      immersive ? h('button.hero__skip', { type: 'button', onclick: () => document.getElementById('drop').scrollIntoView({ behavior: 'smooth' }) }, 'Skip intro ↓') : null,
      immersive ? prog : null));

  // ---------- 02 featured V2 drop ----------
  const setBlock = (colour) => {
    const items = v2.filter((p) => p.colorway === colour);
    if (items.length < 2) return null;
    const a = items.find((p) => /hoodie/i.test(p.title)) || items[0];
    const b = items.find((p) => p !== a) || items[1];
    const sizesBoth = a.variants.filter((v) => v.available && b.variants.find((w) => w.title === v.title && w.available)).map((v) => v.title);
    let pick = null;
    const addSet = h('button.btn', { type: 'button', disabled: true, onclick: () => {
      try {
        addToCart(a.handle, a.variants.find((v) => v.title === pick).id); addToCart(b.handle, b.variants.find((v) => v.title === pick).id);
        toast(`V2 ${colour} set (${pick}) added`); openCart();
      } catch (e) { toast(e.message); }
    } }, 'Pick a size');
    return h(`div.set.set--${colour.toLowerCase()}`, { 'data-reveal': true },
      h('div.set__head', h('p.eyebrow', `V2 ${colour}`), h('h3', colour === 'Black' ? 'Black, head to toe.' : 'Pink by PER7ECTION.'),
        h('p.fine', `${a.short.replace(/\s*(Pink|Black)$/, '')} ${money(a.price)} + ${b.short.replace(/\s*(Pink|Black)$/, '')} ${money(b.price)} — add both in one size:`),
        sizesBoth.length ? h('div.sizes', { role: 'radiogroup', 'aria-label': `V2 ${colour} set size` }, sizesBoth.map((s) => h('button.size', { type: 'button', role: 'radio', 'aria-checked': 'false', onclick: (e) => {
          pick = s; e.currentTarget.parentNode.querySelectorAll('.size').forEach((x) => x.setAttribute('aria-checked', String(x === e.currentTarget)));
          addSet.disabled = false; addSet.textContent = `Add the set — ${s}`;
        } }, s))) : h('p.fine', 'No size currently in stock for both pieces — shop them individually below.'),
        addSet),
      h('div.set__cards', items.map((p) => card(p, { href, openProduct, sizes: '(min-width: 1000px) 22vw, 45vw' }))));
  };
  const drop = h('section#drop.drop.wrap', { 'aria-labelledby': 'dropH' },
    h('header.sec-head', h('p.eyebrow', 'Featured collection'), h('h2#dropH.display', { 'data-split': true }, 'THE PER7ECT SWEATSUIT SET'),
      h('a.link-arrow', { href: href('/collections/v2-sweatsuits'), 'data-link': true }, 'Explore the V2 exhibition →')),
    setBlock('Black'), setBlock('Pink'));

  // ---------- 03 editorial: see it worn ----------
  const looks = v2.concat(nylon).flatMap((p) => imagesOf(p, 'lifestyle').slice(0, 2).map((img) => ({ img, p })));
  const track = h('div.track', { 'aria-label': 'Campaign photography — swipe or use arrow keys' },
    looks.map(({ img, p }) => h('figure.look', { 'data-reveal': true },
      h('a', { href: href(`/products/${p.handle}`), 'data-link': true, 'aria-label': `See ${p.short}` }, picture(img, { sizes: '(min-width: 900px) 30vw, 78vw', alt: `${p.short} worn on the street in Los Angeles` })),
      h('figcaption', p.short, h('span', money(p.price))))));
  const editorial = h('section.editorial', { 'aria-labelledby': 'edH' },
    h('header.sec-head.wrap', h('p.eyebrow', 'Night shift · Los Angeles'), h('h2#edH.display', { 'data-split': true }, 'SEE IT WORN')), track);

  // ---------- 04 nylon ----------
  const ny = h('section.wrap.nylon', { 'aria-labelledby': 'nyH' },
    h('header.sec-head', h('p.eyebrow', 'Signature Nylon Pieces'), h('h2#nyH.display', { 'data-split': true }, 'OUR LIFESTYLE, IN NYLON'),
      h('p.lede', 'Premium nylon with embroidered branding, zippered pockets and an everyday fit.')),
    h('div.grid', nylon.map((p) => card(p, { href, openProduct }))));

  // ---------- 05 manifesto ----------
  const manifesto = h('section.manifesto', { 'aria-labelledby': 'manH' },
    h('div.wrap',
      h('p.eyebrow', 'PER7ECTION · Est. Los Angeles'),
      h('h2#manH.mega', { 'data-split': true }, 'PERFECTION IS PERSONAL'),
      h('p.lede', { 'data-reveal': true }, 'The number 7 represents spiritual perfection, completeness, and divine purpose. PER7ECTION isn’t about fitting into society’s definition of perfect, but embracing what makes you unique.'),
      h('a.link-arrow', { href: href('/about'), 'data-link': true }, 'Our story →')),
    h('ul.facts.wrap', h('li', h('b', 'Premade'), 'On hand & ready to ship'), h('li', h('b', 'Free'), 'U.S. shipping'), h('li', h('b', 'Est. 2024'), 'Founded in Los Angeles')));

  main.append(hero, drop, editorial, ny, manifesto);
  swipeTrack(track);
  const unlight = cursorLight(manifesto);

  // ---------- deferred 3D + GSAP ----------
  let scene = null, st = null, alive = true;
  function setAccent(c) {
    accent = c;
    hero.querySelectorAll('.swatch').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.c === c)));
    document.documentElement.style.setProperty('--accent', c === 'pink' ? 'var(--pink)' : 'var(--bone)');
    scene?.setAccent(c);
  }
  if (immersive) {
    idle(async () => {
      if (!alive) return;
      const [{ mountStorefront }, gsap] = await Promise.all([import('../three/storefront.js'), gsapReady()]);
      if (!alive) return;
      const shots = v2.map((p) => ({ img: imagesOf(p, 'packshot')[0] })).filter((s) => s.img);
      scene = await mountStorefront(stage, {
        tier: tier3d, products: shots, accent,
        onReady: () => stage.classList.add('live'),
        onGiveUp: () => { scene?.dispose(); scene = null; stage.classList.remove('live'); toast('Switched to the lightweight view for smoother browsing'); },
      });
      if (!alive) { scene.dispose(); return; }
      if (new URLSearchParams(location.search).has('render')) window.__p7 = scene; // used by pipeline/render_scenes.mjs
      st = gsap.timeline({ scrollTrigger: { trigger: hero, start: 'top top', end: 'bottom bottom', scrub: 0.6,
        onUpdate: (s) => { scene?.setProgress(s.progress); prog.firstChild.style.transform = `scaleX(${s.progress})`; } } });
      st.to(hero.querySelector('.hero__ui'), { opacity: 0, y: -60, ease: 'none', duration: 0.35 }, 0.05)
        .to({}, { duration: 0.6 });
    });
  }
  return {
    dispose() { alive = false; unlight(); st?.scrollTrigger?.kill(); st?.kill(); scene?.dispose(); document.documentElement.style.removeProperty('--accent'); },
  };
}
