// The PER7ECTION District showroom: a concrete gallery hall with three zones -
//   V2 Exhibition (left): the four V2 pieces on illuminated pedestals, colourway-lit
//   Nylon Rack (right): black-steel garment rack with the Signature Nylon pieces
//   Campaign Wall (back): the brand's real night-shoot photography as backlit posters
// Interaction: drag / swipe to look, wheel / pinch to move, zone buttons glide the camera,
// accessible HTML hotspots are projected over every product (keyboard + screen reader).
import { THREE, PINK, COOL, WARM, makeRenderer, envMap, materials, box, sign, emblem, lightbox, loop, fit, disposeScene } from './kit.js';

export const ZONES = {
  entrance: { pos: [0, 1.7, 9], yaw: 0, pitch: -0.04, label: 'Entrance' },
  v2: { pos: [-4.2, 1.7, 2.6], yaw: 0.62, pitch: -0.06, label: 'V2 Exhibition' },
  nylon: { pos: [4.4, 1.7, 2.8], yaw: -0.66, pitch: -0.06, label: 'Nylon Rack' },
  campaign: { pos: [0, 1.8, 0.5], yaw: 0, pitch: 0.02, label: 'Campaign Wall' },
};

export async function mountShowroom(host, { tier = 'high', v2 = [], nylon = [], posters = [], onSelect, onGiveUp, gsap } = {}) {
  const canvas = document.createElement('canvas');
  canvas.className = 'gl'; canvas.setAttribute('aria-hidden', 'true'); canvas.style.touchAction = 'none';
  host.append(canvas);
  const renderer = makeRenderer(canvas, tier);
  const hi = tier === 'high';
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0c0c0d);
  scene.fog = new THREE.Fog(0x0c0c0d, 14, 34);
  scene.environment = envMap(renderer); scene.environmentIntensity = 0.2;
  const camera = new THREE.PerspectiveCamera(50, 1, 0.05, 80);
  const unfit = fit(renderer, camera, host);
  const m = materials(renderer);

  // ---------- hall: 24w x 7h x 18d ----------
  const W = 24, Hh = 7, D = 18;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), m.ground); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  scene.add(box(W, Hh, 0.4, m.concrete, 0, Hh / 2, -D / 2), box(0.4, Hh, D, m.concrete, -W / 2, Hh / 2, 0), box(0.4, Hh, D, m.concrete, W / 2, Hh / 2, 0));
  scene.add(box(W, 0.3, D, m.steel, 0, Hh, 0, { cast: false }));
  // exposed steel beams + linear light slots
  for (let z = -7; z <= 7; z += 3.5) { scene.add(box(W, 0.45, 0.3, m.steel, 0, Hh - 0.35, z, { cast: false })); scene.add(box(W - 2, 0.03, 0.1, m.glow, 0, Hh - 0.6, z + 0.6, { cast: false })); }
  // smoked-glass partitions framing the centre
  for (const x of [-2.2, 2.2]) { scene.add(box(0.04, 3.2, 3.2, m.glass, x, 1.6, -1.5, { cast: false })); scene.add(box(0.08, 3.25, 0.08, m.alu, x, 1.62, -3.1), box(0.08, 3.25, 0.08, m.alu, x, 1.62, 0.1)); }
  const mark = emblem(1.6); mark.position.set(0, 5.3, -D / 2 + 0.22); scene.add(mark);
  const title = await sign('THE PER7ECTION DISTRICT', 0.42, { size: 150, font: 'Barlow Condensed', letter: 0.2 }); title.position.set(0, 4.2, -D / 2 + 0.22); scene.add(title);

  // ---------- lights ----------
  scene.add(new THREE.HemisphereLight(0x9aa3b2, 0x1a1a1a, 0.22));
  const key = new THREE.DirectionalLight(0xffffff, 0.35); key.position.set(4, 12, 8); key.castShadow = hi; key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -13, right: 13, top: 10, bottom: -10 }); scene.add(key);

  const hotspots = []; const animated = []; const pickables = [];
  const addHotspot = (obj, product, offsetY) => { hotspots.push({ obj, product, offsetY }); obj.traverse((o) => { if (o.isMesh) { o.userData.product = product; pickables.push(o); } }); };

  // ---------- V2 exhibition (left), pedestals in an arc ----------
  const v2Accent = new THREE.SpotLight(COOL, 90, 16, 0.75, 0.6, 1.3); v2Accent.position.set(-6.5, Hh - 0.6, 1); v2Accent.target.position.set(-7, 0, -2.5); v2Accent.castShadow = hi; scene.add(v2Accent, v2Accent.target);
  const v2Title = await sign('V2', 1.1, { size: 240 }); v2Title.position.set(-11.75, 4.6, -2.2); v2Title.rotation.y = Math.PI / 2; scene.add(v2Title);
  v2.forEach((p, i) => {
    const a = -0.9 + i * 0.6; const r = 4.2; const cx = -7, cz = -1.5;
    const x = cx + Math.sin(a) * r * 0.9, z = cz - Math.cos(a) * r * 0.55;
    const ped = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.9, 1.1), m.concreteBlock); ped.position.set(x, 0.45, z); ped.castShadow = ped.receiveShadow = true; scene.add(ped);
    scene.add(box(1.14, 0.03, 1.14, m.glow, x, 0.915, z, { cast: false }));
    const lb = lightbox(p.img, 1.6, m); lb.position.set(x, 2.05, z); lb.lookAt(cx + 1.5, 2.05, cz + 6); scene.add(lb);
    animated.push({ obj: lb, base: 2.05, phase: i, product: p });
    addHotspot(lb, p, 1.0);
  });

  // ---------- Nylon rack (right): black steel pipe rack ----------
  const pipe = (len, x, y, z, rotZ = 0) => { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, len, 16), m.steel); c.position.set(x, y, z); c.rotation.z = rotZ; c.castShadow = true; return c; };
  const rx = 7.2, rz = -2.2;
  scene.add(pipe(2.6, rx - 1.7, 1.3, rz), pipe(2.6, rx + 1.7, 1.3, rz), pipe(3.4, rx, 2.6, rz, Math.PI / 2));
  scene.add(box(4.2, 0.08, 0.9, m.steel, rx, 0.04, rz));
  const nyAccent = new THREE.SpotLight(WARM, 70, 12, 0.6, 0.65, 1.4); nyAccent.position.set(rx, Hh - 0.6, 1.5); nyAccent.target.position.set(rx, 1, rz); nyAccent.castShadow = hi; scene.add(nyAccent, nyAccent.target);
  const nyTitle = await sign('SIGNATURE NYLON', 0.55, { size: 200, font: 'Barlow Condensed', letter: 0.12 }); nyTitle.position.set(11.75, 4.6, -2.2); nyTitle.rotation.y = -Math.PI / 2; scene.add(nyTitle);
  nylon.forEach((p, i) => {
    const x = rx - 0.85 + i * 1.7;
    const hanger = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.012, 6, 20, Math.PI), m.alu); hanger.position.set(x, 2.62, rz); scene.add(hanger);
    const lb = lightbox(p.img, 1.55, m); lb.position.set(x, 1.72, rz + 0.02);
    const pivot = new THREE.Group(); pivot.position.set(x, 2.55, rz); lb.position.set(0, -0.83, 0.02); pivot.add(lb); scene.add(pivot);
    scene.add(box(0.01, 0.12, 0.01, m.alu, x, 2.49, rz));
    animated.push({ obj: pivot, swing: true, phase: i * 2, product: p });
    addHotspot(lb, p, 0.95);
  });

  // ---------- campaign wall (back): real editorial photography ----------
  // three framed prints across the centre bay, two large backlit posters on the flanks
  posters.slice(0, 3).forEach((img, i) => { const lb = lightbox(img, 2.1, m); lb.position.set(-2.9 + i * 2.9, 2.1, -D / 2 + 0.3); scene.add(lb); });
  posters.slice(3, 5).forEach((img, i) => { const lb = lightbox(img, 3.4, m); lb.position.set(i ? 6.6 : -6.6, 2.9, -D / 2 + 0.3); scene.add(lb); });
  const wallWash = new THREE.SpotLight(0xfff1e0, 60, 14, 0.9, 0.7, 1.3); wallWash.position.set(0, Hh - 0.5, -4); wallWash.target.position.set(0, 2, -D / 2); scene.add(wallWash, wallWash.target);

  // ---------- look controls ----------
  const state = { pos: new THREE.Vector3(...ZONES.entrance.pos), yaw: 0, pitch: -0.04 };
  const target = { pos: state.pos.clone(), yaw: 0, pitch: -0.04 };
  const clampPos = (v) => { v.x = THREE.MathUtils.clamp(v.x, -10.5, 10.5); v.z = THREE.MathUtils.clamp(v.z, -6.5, 9.5); return v; };
  let drag = null; const pointers = new Map(); let pinch = 0; let moved = 0;
  canvas.addEventListener('pointerdown', (e) => { canvas.setPointerCapture(e.pointerId); pointers.set(e.pointerId, e); drag = { x: e.clientX, y: e.clientY }; moved = 0; });
  canvas.addEventListener('pointermove', (e) => {
    if (pointers.has(e.pointerId)) pointers.set(e.pointerId, e);
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()]; const d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
      if (pinch) walk((d - pinch) * 0.02); pinch = d; return;
    }
    if (drag) {
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y; moved += Math.abs(dx) + Math.abs(dy);
      target.yaw += dx * 0.0042; target.pitch = THREE.MathUtils.clamp(target.pitch + dy * 0.003, -0.5, 0.4);
      drag = { x: e.clientX, y: e.clientY };
    } else hover(e);
  });
  const up = (e) => { pointers.delete(e.pointerId); if (pointers.size < 2) pinch = 0; if (drag && moved < 6) pick(e); drag = null; };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); walk(-e.deltaY * 0.004); }, { passive: false });
  function walk(amount) {
    const dir = new THREE.Vector3(-Math.sin(target.yaw), 0, -Math.cos(target.yaw));
    clampPos(target.pos.addScaledVector(dir, amount));
  }
  const onKey = (e) => {
    if (e.target.closest('input,textarea,select,dialog[open]')) return;
    const k = { ArrowLeft: () => (target.yaw += 0.12), ArrowRight: () => (target.yaw -= 0.12), ArrowUp: () => walk(0.6), ArrowDown: () => walk(-0.6) }[e.key];
    if (k && document.activeElement === host) { e.preventDefault(); k(); }
  };
  host.tabIndex = 0; host.addEventListener('keydown', onKey);

  const ray = new THREE.Raycaster(); const ndc = new THREE.Vector2(); let hovered = null;
  const hit = (e) => { const r = canvas.getBoundingClientRect(); ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, camera); return ray.intersectObjects(pickables, false)[0]; };
  function hover(e) { const h = hit(e); hovered = h?.object.userData.product || null; canvas.style.cursor = hovered ? 'pointer' : 'grab'; }
  function pick(e) { const h = hit(e); if (h) onSelect?.(h.object.userData.product); }

  // ---------- HTML hotspots (accessible, keyboard focusable) ----------
  const layer = document.createElement('div'); layer.className = 'hotspots'; host.append(layer);
  hotspots.forEach((hs) => {
    const b = document.createElement('button');
    b.className = 'hotspot'; b.type = 'button';
    b.innerHTML = `<span class="hotspot__dot" aria-hidden="true"></span><span class="hotspot__label">${hs.product.short}<em>$${(+hs.product.price).toFixed(0)}</em></span>`;
    b.setAttribute('aria-label', `${hs.product.title}, view details`);
    b.addEventListener('click', () => onSelect?.(hs.product));
    b.addEventListener('focus', () => lookAtObj(hs.obj));
    layer.append(b); hs.el = b;
  });
  const v = new THREE.Vector3();
  function placeHotspots() {
    const w = host.clientWidth, h = host.clientHeight;
    hotspots.forEach((hs) => {
      hs.obj.getWorldPosition(v); v.y += hs.offsetY; v.project(camera);
      const vis = v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1;
      hs.el.style.transform = `translate(${(v.x * 0.5 + 0.5) * w}px, ${(-v.y * 0.5 + 0.5) * h}px)`;
      hs.el.classList.toggle('off', !vis);
      hs.el.classList.toggle('hot', hovered === hs.product);
    });
  }
  function lookAtObj(obj) {
    obj.getWorldPosition(v);
    const dx = v.x - target.pos.x, dz = v.z - target.pos.z;
    target.yaw = Math.atan2(-dx, -dz);
  }

  // ---------- zone travel ----------
  function goto(name) {
    const z = ZONES[name]; if (!z) return;
    const to = { x: z.pos[0], y: z.pos[1], z: z.pos[2], yaw: z.yaw, pitch: z.pitch };
    if (gsap && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      gsap.to(target.pos, { x: to.x, y: to.y, z: to.z, duration: 1.6, ease: 'power3.inOut' });
      gsap.to(target, { yaw: to.yaw, pitch: to.pitch, duration: 1.6, ease: 'power3.inOut' });
    } else { target.pos.set(to.x, to.y, to.z); Object.assign(target, { yaw: to.yaw, pitch: to.pitch }); state.pos.copy(target.pos); Object.assign(state, { yaw: to.yaw, pitch: to.pitch }); }
  }

  let accentTarget = COOL.clone();
  const L = loop(renderer, scene, camera, (dt, t) => {
    const k = Math.min(1, dt * 6);
    state.pos.lerp(target.pos, k); state.yaw += (target.yaw - state.yaw) * k; state.pitch += (target.pitch - state.pitch) * k;
    camera.position.copy(state.pos);
    camera.rotation.set(state.pitch, state.yaw, 0, 'YXZ');
    animated.forEach((a) => {
      if (a.swing) a.obj.rotation.z = Math.sin(t * 0.8 + a.phase) * 0.025;
      else { a.obj.position.y = a.base + Math.sin(t * 0.9 + a.phase) * 0.05; }
      const isHot = hovered && a.product === hovered;
      const s = THREE.MathUtils.lerp(a.obj.scale.x, isHot ? 1.06 : 1, k); a.obj.scale.setScalar(s);
    });
    v2Accent.color.lerp(accentTarget, Math.min(1, dt * 3));
    placeHotspots();
  }, { fpsCap: hi ? 60 : 30, onGiveUp });

  return {
    goto,
    setAccent: (c) => { accentTarget = (c === 'pink' ? PINK : COOL).clone(); },
    dispose() { L.dispose(); unfit(); host.removeEventListener('keydown', onKey); disposeScene(scene); renderer.dispose(); canvas.remove(); layer.remove(); },
  };
}
