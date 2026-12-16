import { asset } from './store.js';

// Tiny hyperscript: h('div.a.b', {attrs}, ...children)
export function h(sel, attrs, ...kids) {
  const m = sel.trim().replace(/\s+/g, '.').match(/^([a-z0-9-]*)(?:#([\w-]+))?((?:\.[\w-]+)*)$/i);
  if (!m) throw new Error(`bad selector ${sel}`);
  const el = document.createElement(m[1] || 'div');
  if (m[2]) el.id = m[2];
  if (m[3]) el.className = m[3].slice(1).split('.').join(' ');
  if (attrs && (attrs.constructor !== Object)) { kids.unshift(attrs); attrs = null; }
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'html') el.innerHTML = v;
    else if (k === 'style' && typeof v === 'object') for (const [sk, sv] of Object.entries(v)) { if (sk.startsWith('--')) el.style.setProperty(sk, sv); else el.style[sk] = sv; }
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(Infinity)) if (c != null && c !== false) el.append(c.nodeType ? c : document.createTextNode(String(c)));
  return el;
}

// <picture> with AVIF + WebP srcsets, intrinsic size (no CLS) and blurred LQIP background
export function picture(img, { sizes = '100vw', eager = false, cls = '', alt } = {}) {
  if (!img) return h('div.ph');
  const ratio = `${img.w} / ${img.h}`;
  if (img.remote) {
    return h(`img.${cls || 'pic'}`, { src: img.remote, alt: alt ?? img.alt, loading: eager ? 'eager' : 'lazy', decoding: 'async', style: { aspectRatio: ratio } });
  }
  const set = (fmt) => Object.entries(img[fmt]).map(([w, p]) => `${asset(p)} ${Math.min(+w, img.w)}w`).join(', ');
  const widths = Object.keys(img.webp).map(Number);
  const fallback = asset(img.webp[widths.includes(960) ? 960 : widths[widths.length - 1]]);
  const el = h('img', {
    src: fallback, srcset: set('webp'), sizes, alt: alt ?? img.alt, width: img.w, height: img.h,
    loading: eager ? 'eager' : 'lazy', fetchpriority: eager ? 'high' : null, decoding: 'async',
  });
  const pic = h(`picture.${cls || 'pic'}`, { style: { aspectRatio: ratio, backgroundImage: `url(${img.lqip})` } },
    (window.P7_CONFIG || {}).avif === false ? null : h('source', { type: 'image/avif', srcset: set('avif'), sizes }), el);
  el.addEventListener('load', () => pic.classList.add('is-loaded'), { once: true });
  if (el.complete) pic.classList.add('is-loaded');
  return pic;
}

export const prefersReducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const isTouch = () => matchMedia('(hover: none), (pointer: coarse)').matches;

let toastTimer;
export function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
}

// Scroll-reveal for [data-reveal] and kinetic split headlines [data-split]
const io = 'IntersectionObserver' in window ? new IntersectionObserver((es) => {
  es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
}, { rootMargin: '0px 0px -8% 0px' }) : null;
export function reveal(root = document) {
  root.querySelectorAll('[data-split]:not(.split)').forEach((el) => {
    const words = el.textContent.trim().split(/\s+/);
    el.setAttribute('aria-label', el.textContent.trim());
    el.innerHTML = words.map((w, i) => `<span class="w" aria-hidden="true"><span style="--i:${i}">${w}</span></span>`).join(' ');
    el.classList.add('split');
  });
  root.querySelectorAll('[data-reveal],[data-split]').forEach((el) => (io && !prefersReducedMotion() ? io.observe(el) : el.classList.add('in')));
}

// Magnetic buttons (desktop, fine pointer, motion allowed)
export function magnetic(root = document) {
  if (isTouch() || prefersReducedMotion()) return;
  root.querySelectorAll('[data-magnetic]:not(.mag)').forEach((el) => {
    el.classList.add('mag');
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      const x = (e.clientX - r.left - r.width / 2) * 0.25, y = (e.clientY - r.top - r.height / 2) * 0.35;
      el.style.transform = `translate(${x}px, ${y}px)`;
    });
    el.addEventListener('pointerleave', () => { el.style.transform = ''; });
  });
}

// Cursor-responsive light: sets --mx/--my on an element for CSS radial lighting
export function cursorLight(el) {
  if (isTouch()) return () => {};
  let raf = 0;
  const on = (e) => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      const r = el.getBoundingClientRect();
      el.style.setProperty('--mx', `${((e.clientX - r.left) / r.width) * 100}%`);
      el.style.setProperty('--my', `${((e.clientY - r.top) / r.height) * 100}%`);
    });
  };
  el.addEventListener('pointermove', on);
  return () => el.removeEventListener('pointermove', on);
}

// Swipe/drag horizontal track with scroll-snap; adds keyboard arrows
export function swipeTrack(track) {
  let down = false, sx = 0, sl = 0, moved = false;
  track.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse') return; down = true; moved = false; sx = e.clientX; sl = track.scrollLeft; track.classList.add('drag'); });
  window.addEventListener('pointermove', (e) => { if (!down) return; const dx = e.clientX - sx; if (Math.abs(dx) > 4) moved = true; track.scrollLeft = sl - dx; });
  window.addEventListener('pointerup', () => { if (!down) return; down = false; track.classList.remove('drag'); });
  track.addEventListener('click', (e) => { if (moved) { e.preventDefault(); e.stopPropagation(); } }, true);
  track.tabIndex = 0;
  track.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight') track.scrollBy({ left: track.clientWidth * 0.8, behavior: 'smooth' });
    if (e.key === 'ArrowLeft') track.scrollBy({ left: -track.clientWidth * 0.8, behavior: 'smooth' });
  });
}
