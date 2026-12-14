/* ==========================================================================
   BATHTUB CEOs — 3D vinyl-toy logo (Three.js, WebGL)
   The brand mark (sunglasses bathtub mascot) is extruded from the same SVG path
   used in the 2D header logo, so 2D and 3D stay identical.
   - Lazy: starts only when its host scrolls into view, pauses off-screen.
   - Pointer/gyro reactive tilt, slow idle spin, orbiting foam bubbles.
   - prefers-reduced-motion → renders one still frame. No WebGL → keeps the
     static SVG fallback already inside the host.
   ========================================================================== */
import * as THREE from "three";
import { SVGLoader } from "./../vendor/three/SVGLoader.js";
import { RoomEnvironment } from "./../vendor/three/RoomEnvironment.js";

export const MARK_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <path data-mat="aqua" data-z="-2" d="M10 20 a6 6 0 1 0 12 0 a6 6 0 1 0 -12 0 Z M19.0 16.5 a7.5 7.5 0 1 0 15.0 0 a7.5 7.5 0 1 0 -15.0 0 Z M31.0 18.5 a6.5 6.5 0 1 0 13.0 0 a6.5 6.5 0 1 0 -13.0 0 Z M42 21.5 a5 5 0 1 0 10 0 a5 5 0 1 0 -10 0 Z"/>
  <path data-mat="aqua" data-z="2" d="M49.4 11 a2.6 2.6 0 1 0 5.2 0 a2.6 2.6 0 1 0 -5.2 0 Z M43.2 7 a1.8 1.8 0 1 0 3.6 0 a1.8 1.8 0 1 0 -3.6 0 Z M7 13 a2 2 0 1 0 4 0 a2 2 0 1 0 -4 0 Z"/>
  <path data-mat="sun" data-z="-1" d="M17.5 46.5 L14 56 H21 L23.5 48.5 Z M46.5 46.5 L50 56 H43 L40.5 48.5 Z"/>
  <path data-mat="body" data-z="0" d="M10 31 H54 C54 42 47 49 37 49 H27 C17 49 10 42 10 31 Z"/>
  <path data-mat="pink" data-z="1" d="M5 27 C5 24 8 24 11 25 C24 27 40 27 53 25 C56 24 59 24 59 27 C59 30 56 31 54 31 H10 C8 31 5 30 5 27 Z"/>
  <path data-mat="ink" data-z="7" data-d="2" d="M18.5 34 H30 V36.5 C30 40 28 41 24.5 41 C21 41 18.5 40 18.5 36.5 Z M34 34 H45.5 V36.5 C45.5 40 43 41 39.5 41 C36 41 34 40 34 36.5 Z M29.5 34.6 H34.5 V36.2 H29.5 Z"/>
  <path data-mat="ink" data-z="7" data-d="1.5" d="M26.5 43 H37.5 C36.5 47 27.5 47 26.5 43 Z"/>
  <path data-mat="pink" data-z="5" data-d="3" d="M50.5 8.5 L57.5 7 L60.5 19.5 L53.5 21 Z"/>
</svg>`;

const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

function webglOK() {
  try { const c = document.createElement("canvas"); return !!(window.WebGLRenderingContext && (c.getContext("webgl2") || c.getContext("webgl"))); } catch { return false; }
}

export function mountLogo3D(host, { bubbles = true, spin = 0.25, zoom = 1 } = {}) {
  if (!host || host.dataset.logo3d === "on" || !webglOK()) return null;
  host.dataset.logo3d = "on";

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const canvas = renderer.domElement;
  canvas.setAttribute("aria-hidden", "true");
  canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;";
  host.append(canvas);
  host.classList.add("is-3d");

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
  camera.position.set(0, 0, 9.5 / zoom);

  // Lights: lime key from the "phone screen", cool rim from behind
  const lime = new THREE.PointLight(0xff8fc4, 30, 20); lime.position.set(-3, 2, 4); scene.add(lime);
  const rim = new THREE.DirectionalLight(0xffffff, 2.2); rim.position.set(3, 4, -4); scene.add(rim);
  scene.add(new THREE.AmbientLight(0xffffff, 0.6));

  // Extrude the mark
  const data = new SVGLoader().parse(MARK_SVG);
  const group = new THREE.Group();
  // Glossy "vinyl toy" materials — one per brand colour
  const toy = (color, extra = {}) => new THREE.MeshPhysicalMaterial({ color, metalness: 0, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.12, ...extra });
  const MATS = {
    body: toy(0xffffff, { roughness: 0.22 }),
    pink: toy(0xff5fa8),
    aqua: toy(0x4fd8e8, { roughness: 0.12, sheen: 1, sheenColor: new THREE.Color(0xffffff) }),
    sun: toy(0xffd84d),
    ink: toy(0x1d1338, { roughness: 0.08 }),
  };
  data.paths.forEach((path) => {
    const node = path.userData.node;
    const mat = MATS[node.getAttribute("data-mat")] || MATS.body;
    const z = +(node.getAttribute("data-z") || 0);
    const depth = +(node.getAttribute("data-d") || 6);
    SVGLoader.createShapes(path).forEach((shape) => {
      const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: depth > 3 ? 1.4 : 0.6, bevelSize: depth > 3 ? 0.9 : 0.35, bevelSegments: 6, curveSegments: 24 });
      geo.translate(0, 0, z - depth / 2);
      group.add(new THREE.Mesh(geo, mat));
    });
  });
  // Centre, flip (SVG y-down), scale
  const box = new THREE.Box3().setFromObject(group); const c = box.getCenter(new THREE.Vector3());
  group.children.forEach((m) => m.geometry.translate(-c.x, -c.y, -c.z));
  group.scale.set(0.07, -0.07, 0.07);
  const pivot = new THREE.Group(); pivot.add(group); scene.add(pivot);

  // Foam bubbles orbiting the tub
  const foam = new THREE.Group();
  if (bubbles) {
    const bubbleMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 0, roughness: 0.05, transmission: 0.92, thickness: 0.4, ior: 1.33, clearcoat: 1 });
    const limeBubble = new THREE.MeshPhysicalMaterial({ color: 0xff5fa8, roughness: 0.15, clearcoat: 1 });
    for (let i = 0; i < 16; i++) {
      const r = 0.06 + Math.random() * 0.16;
      const m = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), i % 5 === 0 ? limeBubble : bubbleMat);
      m.userData = { a: Math.random() * Math.PI * 2, rad: 2.3 + Math.random() * 0.9, y: -0.4 + Math.random() * 1.6, sp: 0.15 + Math.random() * 0.35 };
      foam.add(m);
    }
    scene.add(foam);
  }

  // Interaction
  const target = { x: 0, y: 0 };
  const onMove = (e) => { const r = host.getBoundingClientRect(); const cl = (v) => Math.max(-1, Math.min(1, v)); target.x = cl(((e.clientX - r.left) / r.width - 0.5) * 2); target.y = cl(((e.clientY - r.top) / r.height - 0.5) * 2); };
  addEventListener("pointermove", onMove, { passive: true });
  const onTilt = (e) => { if (e.gamma == null) return; target.x = Math.max(-1, Math.min(1, e.gamma / 30)); target.y = Math.max(-1, Math.min(1, (e.beta - 40) / 30)); };
  addEventListener("deviceorientation", onTilt, { passive: true });

  function resize() { const w = host.clientWidth || 1, h = host.clientHeight || 1; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
  const ro = new ResizeObserver(resize); ro.observe(host); resize();

  let running = false, raf = 0; const clock = new THREE.Clock();
  function frame() {
    const t = clock.getElapsedTime();
    pivot.rotation.y += ((target.x * 0.4 + Math.sin(t * spin) * 0.38) - pivot.rotation.y) * 0.06;
    pivot.rotation.x += ((target.y * 0.25) - pivot.rotation.x) * 0.06;
    pivot.position.y = Math.sin(t * 1.2) * 0.08;
    lime.position.x = Math.sin(t * 0.7) * 3.5;
    foam.children.forEach((b) => { const u = b.userData; u.a += u.sp * 0.016; b.position.set(Math.cos(u.a) * u.rad, u.y + Math.sin(t + u.a) * 0.2, Math.sin(u.a) * u.rad * 0.6); });
    renderer.render(scene, camera);
    if (running) raf = requestAnimationFrame(frame);
  }
  const io = new IntersectionObserver(([en]) => {
    if (reduced) { frame(); return; }
    if (en.isIntersecting && !running) { running = true; clock.start(); frame(); }
    else if (!en.isIntersecting && running) { running = false; cancelAnimationFrame(raf); }
  });
  io.observe(host);
  document.addEventListener("visibilitychange", () => { if (document.hidden) { running = false; cancelAnimationFrame(raf); } });
  return { destroy() { running = false; cancelAnimationFrame(raf); io.disconnect(); ro.disconnect(); removeEventListener("pointermove", onMove); renderer.dispose(); canvas.remove(); } };
}

// Auto-mount every [data-logo3d] host when it nears the viewport.
const hosts = [...document.querySelectorAll("[data-logo3d]")];
const lazy = new IntersectionObserver((entries) => entries.forEach((en) => {
  if (en.isIntersecting) { lazy.unobserve(en.target); const o = en.target.dataset; mountLogo3D(en.target, { bubbles: o.bubbles !== "0", zoom: +(o.zoom || 1) }); }
}), { rootMargin: "200px" });
hosts.forEach((h) => lazy.observe(h));
window.BC_LOGO3D = { mountLogo3D, MARK_SVG };
document.dispatchEvent(new CustomEvent("bc:logo3d-ready"));
