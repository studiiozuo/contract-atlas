// Shared building blocks for the PER7ECTION District scenes: procedural CC0 materials,
// backlit signage, product lightboxes (real brand photography only), render loop.
import * as THREE from 'three';
import { RoomEnvironment } from '../../vendor/RoomEnvironment.js';
import { asset } from '../store.js';
import { FrameGovernor } from './capability.js';

export { THREE };
export const PINK = new THREE.Color('#F899DF');
export const COOL = new THREE.Color('#dfe7f2');
export const WARM = new THREE.Color('#ffe2bf');

const loader = new THREE.TextureLoader();
const texCache = new Map();
export function tex(path, { repeat, srgb = true, renderer } = {}) {
  const key = path + (repeat || '');
  if (texCache.has(key)) return texCache.get(key);
  const t = loader.load(asset(path));
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  if (renderer) t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  texCache.set(key, t);
  return t;
}

export function makeRenderer(canvas, tierName) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: tierName === 'high', powerPreference: 'high-performance', alpha: false });
  renderer.setPixelRatio(Math.min(devicePixelRatio, tierName === 'high' ? 2 : 1.25));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = tierName === 'high';
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  return renderer;
}

export function envMap(renderer) {
  const pm = new THREE.PMREMGenerator(renderer);
  const rt = pm.fromScene(new RoomEnvironment(), 0.04);
  pm.dispose();
  return rt.texture;
}

export function materials(renderer) {
  const m = {
    concrete: new THREE.MeshStandardMaterial({ map: tex('assets/materials/concrete.webp', { repeat: [2, 2], renderer }), color: 0xbdb9b3, roughness: 0.94, metalness: 0 }),
    concreteBlock: new THREE.MeshStandardMaterial({ map: tex('assets/materials/concrete-512.webp', { repeat: [1, 1], renderer }), color: 0xc9c5bf, roughness: 0.9, metalness: 0 }),
    ground: new THREE.MeshStandardMaterial({ map: tex('assets/materials/concrete-512.webp', { repeat: [18, 18], renderer }), color: 0x6b6966, roughness: 0.55, metalness: 0.15 }),
    alu: new THREE.MeshStandardMaterial({ map: tex('assets/materials/brushed_aluminium-512.webp', { repeat: [1, 4], renderer }), metalness: 0.95, roughness: 0.32 }),
    steel: new THREE.MeshStandardMaterial({ map: tex('assets/materials/black_steel-512.webp', { repeat: [2, 2], renderer }), metalness: 0.85, roughness: 0.45 }),
    glass: new THREE.MeshStandardMaterial({ color: 0x0d0f12, metalness: 0.9, roughness: 0.06, transparent: true, opacity: 0.42, envMapIntensity: 1.4 }),
    white: new THREE.MeshStandardMaterial({ color: 0xf4f2ee, roughness: 0.6 }),
    glow: new THREE.MeshBasicMaterial({ color: 0xfff6ea }),
  };
  return m;
}

export const box = (w, h, d, mat, x = 0, y = 0, z = 0, { cast = true, receive = true } = {}) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z); mesh.castShadow = cast; mesh.receiveShadow = receive;
  return mesh;
};

// Text rendered with the self-hosted display face into a texture (crisp, no font JSON needed)
export async function textTexture(text, { font = 'Archivo Black', size = 220, color = '#fff', pad = 40, letter = 0.06 } = {}) {
  try { await document.fonts.load(`${size}px "${font}"`); } catch { /* fall back to system face */ }
  const c = document.createElement('canvas'), ctx = c.getContext('2d');
  ctx.font = `${size}px "${font}", Impact, sans-serif`;
  const chars = [...text]; const gap = size * letter;
  const w = Math.ceil(chars.reduce((s, ch) => s + ctx.measureText(ch).width + gap, 0) + pad * 2 - gap);
  c.width = w; c.height = Math.ceil(size * 1.25 + pad * 2);
  ctx.font = `${size}px "${font}", Impact, sans-serif`; ctx.fillStyle = color; ctx.textBaseline = 'middle';
  let x = pad; for (const ch of chars) { ctx.fillText(ch, x, c.height / 2); x += ctx.measureText(ch).width + gap; }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return { texture: t, aspect: c.width / c.height };
}

// soft radial glow card used behind halo-lit lettering
let glowTex = null;
function glowTexture() {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas'); c.width = 256; c.height = 128;
  const g = c.getContext('2d'); const r = g.createRadialGradient(128, 64, 4, 128, 64, 128);
  r.addColorStop(0, 'rgba(255,255,255,0.9)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 256, 128);
  glowTex = new THREE.CanvasTexture(c); return glowTex;
}
// Halo-lit sign: crisp letters plus a soft wash of light on the wall behind them
export async function sign(text, height, opts = {}) {
  const { texture, aspect } = await textTexture(text, opts);
  const g = new THREE.Group();
  const w = height * aspect;
  const letters = new THREE.Mesh(new THREE.PlaneGeometry(w, height), new THREE.MeshBasicMaterial({ map: texture, transparent: true, toneMapped: false, fog: false, color: opts.tint || 0xffffff }));
  letters.position.z = 0.03;
  g.add(letters);
  if (opts.glow !== false) {
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.25, height * 2.6), new THREE.MeshBasicMaterial({ map: glowTexture(), transparent: true, opacity: opts.glowOpacity ?? 0.18, color: opts.halo || 0xfff1e0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    g.add(glow);
  }
  g.userData.width = w;
  return g;
}

export function emblem(size) {
  const t = tex('assets/brand/emblem-512.png');
  return new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map: t, transparent: true, toneMapped: false, fog: false }));
}

// A product lightbox: real packshot on a white backlit panel inside a brushed-aluminium frame.
// The garment image is shown exactly as photographed (no relighting, cut-out or reshaping).
export function lightbox(img, height, mats, { frame = true } = {}) {
  const aspect = img.w / img.h;
  const w = height * aspect;
  const g = new THREE.Group();
  const photo = new THREE.Mesh(new THREE.PlaneGeometry(w, height), new THREE.MeshBasicMaterial({ map: tex(img.texture), toneMapped: false, fog: false }));
  photo.position.z = 0.031;
  g.add(photo);
  if (frame) {
    const f = 0.06;
    g.add(box(w + f * 2, height + f * 2, 0.06, mats.alu, 0, 0, 0, { cast: true }));
  }
  g.userData = { photo, w, h: height };
  return g;
}

// Render loop that pauses when the canvas is offscreen or the tab is hidden; adaptive DPR.
export function loop(renderer, scene, camera, update, { fpsCap = 60, onGiveUp } = {}) {
  const gov = new FrameGovernor(renderer, { max: renderer.getPixelRatio(), onGiveUp });
  let raf = 0, last = performance.now(), visible = true, running = false;
  const minDt = 1000 / fpsCap - 1;
  const frame = (now) => {
    raf = requestAnimationFrame(frame);
    const dt = now - last; if (dt < minDt) return;
    last = now;
    update(Math.min(dt, 50) / 1000, now / 1000);
    renderer.render(scene, camera);
    gov.tick(dt);
  };
  const start = () => { if (!running && visible && !document.hidden) { running = true; last = performance.now(); raf = requestAnimationFrame(frame); } };
  const stop = () => { running = false; cancelAnimationFrame(raf); };
  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; visible ? start() : stop(); });
  io.observe(renderer.domElement);
  const vis = () => (document.hidden ? stop() : start());
  document.addEventListener('visibilitychange', vis);
  start();
  return { stop, start, renderOnce: () => renderer.render(scene, camera), dispose() { stop(); io.disconnect(); document.removeEventListener('visibilitychange', vis); } };
}

export function fit(renderer, camera, el) {
  const resize = () => {
    const w = el.clientWidth, h = el.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(resize); ro.observe(el); resize();
  return () => ro.disconnect();
}

export function disposeScene(scene) {
  scene.traverse((o) => {
    o.geometry?.dispose();
    const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    ms.forEach((m) => { for (const v of Object.values(m)) if (v?.isTexture && !texCache.has(v)) v.dispose?.(); m.dispose(); });
  });
}
