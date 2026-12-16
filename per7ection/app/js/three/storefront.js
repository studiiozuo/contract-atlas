// Homepage: the PER7ECTION flagship - a brutalist board-formed concrete building with a
// brushed-aluminium and smoked-glass storefront, halo-lit wordmark and the 7L emblem cast into
// the facade. Scroll drives the camera toward the doors, the doors slide open, and the camera
// steps inside where the real V2 packshots float on lit pedestals.
import { THREE, PINK, COOL, WARM, makeRenderer, envMap, materials, box, sign, emblem, lightbox, loop, fit, disposeScene } from './kit.js';

export async function mountStorefront(host, { tier = 'high', products = [], accent = 'black', onReady, onGiveUp } = {}) {
  const canvas = document.createElement('canvas');
  canvas.className = 'gl'; canvas.setAttribute('aria-hidden', 'true');
  host.append(canvas);
  const renderer = makeRenderer(canvas, tier);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0a0a0b);
  scene.fog = new THREE.FogExp2(0x0a0a0b, 0.028);
  scene.environment = envMap(renderer);
  scene.environmentIntensity = 0.22;
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 200);
  const unfit = fit(renderer, camera, host);
  const m = materials(renderer);
  const hi = tier === 'high';

  // ---------- site ----------
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), m.ground);
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
  // kerb + sidewalk slab
  scene.add(box(40, 0.16, 6, m.concrete, 0, 0.08, 4.2));

  // ---------- building masses ----------
  const B = new THREE.Group(); scene.add(B);
  const H = 12, D = 10;
  B.add(box(8, H, D, m.concrete, -8.5, H / 2, -D / 2 + 0.2));   // left mass
  B.add(box(8, H, D, m.concrete, 8.5, H / 2, -D / 2 + 0.2));    // right mass
  B.add(box(9.2, H - 7.2, D, m.concrete, 0, 7.2 + (H - 7.2) / 2, -D / 2 + 0.2)); // lintel band
  // cantilevered canopy slab with a light slot underneath
  B.add(box(15, 0.45, 4.2, m.concrete, 0, 7.0, 1.6));
  const slot = box(12, 0.04, 0.18, m.glow, 0, 6.76, 2.9, { cast: false }); B.add(slot);
  // vertical fins on the left mass (brutalist rhythm)
  for (let i = 0; i < 7; i++) B.add(box(0.22, H - 0.6, 0.9, m.concrete, -12.2 + i * 1.05, H / 2, 0.55));
  // black steel reveal around the opening
  B.add(box(0.35, 7.2, 0.6, m.steel, -4.6, 3.6, 0.15), box(0.35, 7.2, 0.6, m.steel, 4.6, 3.6, 0.15), box(9.55, 0.35, 0.6, m.steel, 0, 7.05, 0.15));

  // ---------- interior (seen through the glass) ----------
  const I = new THREE.Group(); scene.add(I);
  I.add(box(9, 0.1, 9, m.concrete, 0, 0.05, -4.6, { cast: false }));
  I.add(box(9.2, 7.2, 0.3, m.concrete, 0, 3.6, -9.1));
  I.add(box(0.3, 7.2, 9, m.concrete, -4.45, 3.6, -4.6), box(0.3, 7.2, 9, m.concrete, 4.45, 3.6, -4.6));
  I.add(box(9.2, 0.3, 9, m.steel, 0, 7.05, -4.6));
  for (let i = 0; i < 4; i++) I.add(box(0.08, 0.04, 8, m.glow, -3 + i * 2, 6.86, -4.6, { cast: false })); // linear ceiling lights
  const back = await sign('OUR LIFESTYLES ARE PER7ECT', 0.55, { size: 160 });
  back.position.set(0, 5.6, -8.92); I.add(back);
  // pedestals with the real V2 packshots floating above
  const floats = [];
  const shots = products.slice(0, 4);
  shots.forEach((p, i) => {
    const x = -3 + i * 2;
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.6, 1.0, 40), m.concreteBlock);
    ped.position.set(x, 0.55, -5.4); ped.castShadow = ped.receiveShadow = true; I.add(ped);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.015, 8, 64), m.glow); ring.rotation.x = Math.PI / 2; ring.position.set(x, 1.06, -5.4); I.add(ring);
    const lb = lightbox(p.img, 1.7, m); lb.position.set(x, 2.25, -5.4); I.add(lb);
    floats.push({ obj: lb, base: 2.25, phase: i * 1.3 });
  });

  // ---------- glazing + doors ----------
  const G = new THREE.Group(); scene.add(G);
  const glassL = box(3.0, 6.9, 0.04, m.glass, -2.95, 3.45, 0, { cast: false }); const glassR = glassL.clone(); glassR.position.x = 2.95;
  G.add(glassL, glassR);
  for (const x of [-4.4, -1.45, 1.45, 4.4]) G.add(box(0.12, 6.9, 0.16, m.alu, x, 3.45, 0));
  G.add(box(8.9, 0.14, 0.16, m.alu, 0, 6.85, 0), box(8.9, 0.1, 0.16, m.alu, 0, 0.05, 0));
  const door = (dir) => {
    const d = new THREE.Group();
    d.add(box(1.4, 4.6, 0.04, m.glass, 0, 2.3, 0, { cast: false }));
    d.add(box(1.44, 0.08, 0.08, m.alu, 0, 4.6, 0), box(1.44, 0.08, 0.08, m.alu, 0, 0.04, 0), box(0.06, 4.6, 0.08, m.alu, 0.69 * -dir, 2.3, 0));
    d.add(box(0.05, 1.6, 0.05, m.alu, 0.55 * -dir, 2.2, 0.09)); // pull bar
    d.position.set(0.7 * dir, 0, 0.12); d.userData.dir = dir;
    return d;
  };
  const doorL = door(-1), doorR = door(1); G.add(doorL, doorR);
  G.add(box(2.9, 2.2, 0.04, m.glass, 0, 5.75, 0.12, { cast: false })); // transom above doors

  // ---------- identity on the architecture ----------
  const word = await sign('PER7ECTION', 1.25, { size: 240, letter: 0.08, glowOpacity: 0.28 });
  word.position.set(0, 9.6, 0.24); B.add(word);
  const mark = emblem(2.6); mark.position.set(8.5, 6.3, 0.23); B.add(mark);
  const est = await sign('LOS ANGELES  ·  EST. 2024', 0.28, { size: 120, font: 'Barlow Condensed', letter: 0.18, glow: false });
  est.position.set(0, 8.55, 0.24); B.add(est);

  // ---------- light ----------
  scene.add(new THREE.HemisphereLight(0x8d97aa, 0x141414, 0.16));
  const moon = new THREE.DirectionalLight(0xb8c6df, 0.55);
  moon.position.set(-14, 20, 18); moon.castShadow = hi; moon.shadow.mapSize.set(1024, 1024);
  Object.assign(moon.shadow.camera, { left: -16, right: 16, top: 16, bottom: -6, near: 1, far: 60 }); moon.shadow.bias = -0.0004;
  scene.add(moon);
  // grazing uplights on the concrete (architectural wall-wash)
  const grazers = hi ? [-10.5, -6.5, 6.5, 10.5] : [-8.5, 8.5];
  for (const x of grazers) {
    const s = new THREE.SpotLight(0xffe6c8, 34, 15, 0.3, 0.9, 1.7);
    s.position.set(x, 0.2, 1.6); s.target.position.set(x, 9, 0); scene.add(s, s.target);
  }
  const interior = new THREE.PointLight(WARM, 40, 16, 1.4); interior.position.set(0, 5.6, -4.5); scene.add(interior);
  const windowGlow = new THREE.PointLight(WARM, 14, 12, 1.6); windowGlow.position.set(0, 3, -1.2); scene.add(windowGlow);
  const accentLight = new THREE.SpotLight(COOL, 70, 22, 0.55, 0.7, 1.4);
  accentLight.position.set(0, 6.6, 2.6); accentLight.target.position.set(0, 0, -1); accentLight.castShadow = hi;
  scene.add(accentLight, accentLight.target);
  const wordLight = new THREE.PointLight(0xffffff, 10, 7, 2); wordLight.position.set(0, 9.6, 1.6); scene.add(wordLight);

  // ---------- camera choreography ----------
  const path = [
    { t: 0, pos: new THREE.Vector3(1.2, 2.4, 25), look: new THREE.Vector3(0, 5.6, 0) },
    { t: 0.45, pos: new THREE.Vector3(0.2, 2.0, 8.5), look: new THREE.Vector3(0, 3.4, 0) },
    { t: 0.72, pos: new THREE.Vector3(0, 1.8, 2.8), look: new THREE.Vector3(0, 2.4, -4) },
    { t: 1, pos: new THREE.Vector3(0, 1.75, -1.2), look: new THREE.Vector3(0, 2.2, -6) },
  ];
  const ease = (t) => t * t * (3 - 2 * t);
  const sample = (p) => {
    let i = 0; while (i < path.length - 2 && p > path[i + 1].t) i++;
    const a = path[i], b = path[i + 1], k = ease(THREE.MathUtils.clamp((p - a.t) / (b.t - a.t), 0, 1));
    return { pos: a.pos.clone().lerp(b.pos, k), look: a.look.clone().lerp(b.look, k) };
  };
  let progress = 0, shown = 0;
  const mouse = new THREE.Vector2(), mouseS = new THREE.Vector2();
  const onMove = (e) => { mouse.set((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1); };
  addEventListener('pointermove', onMove, { passive: true });
  const accentTarget = new THREE.Color(COOL);
  const setAccent = (c) => accentTarget.copy(c === 'pink' ? PINK : COOL);
  setAccent(accent);

  const L = loop(renderer, scene, camera, (dt, t) => {
    shown += (progress - shown) * Math.min(1, dt * 4);
    mouseS.lerp(mouse, Math.min(1, dt * 3));
    const { pos, look } = sample(shown);
    const drift = Math.sin(t * 0.18) * 0.25 * (1 - shown);
    camera.position.set(pos.x + mouseS.x * 0.7 + drift, pos.y - mouseS.y * 0.35, pos.z);
    camera.lookAt(look.x + mouseS.x * 0.4, look.y - mouseS.y * 0.2, look.z);
    const open = THREE.MathUtils.smoothstep(shown, 0.42, 0.7);
    doorL.position.x = -0.7 - open * 1.45; doorR.position.x = 0.7 + open * 1.45;
    floats.forEach((f) => { f.obj.position.y = f.base + Math.sin(t * 0.9 + f.phase) * 0.06; f.obj.rotation.y = Math.sin(t * 0.35 + f.phase) * 0.22 + mouseS.x * 0.15; });
    accentLight.color.lerp(accentTarget, Math.min(1, dt * 3));
    interior.intensity = 40 + open * 20;
  }, { fpsCap: hi ? 60 : 30, onGiveUp });

  requestAnimationFrame(() => { L.renderOnce(); onReady?.(); });

  return {
    setProgress: (p) => { progress = THREE.MathUtils.clamp(p, 0, 1); },
    setAccent,
    snapshot: () => { L.renderOnce(); return canvas.toDataURL('image/webp', 0.86); },
    dispose() { L.dispose(); unfit(); removeEventListener('pointermove', onMove); disposeScene(scene); renderer.dispose(); canvas.remove(); },
  };
}
