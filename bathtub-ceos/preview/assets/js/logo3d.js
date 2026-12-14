/* ==========================================================================
   BATHTUB CEOs — 3D chrome logo (Three.js, WebGL)
   The brand mark (crowned clawfoot tub) is extruded from the same SVG path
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
  <path d="M19 21 L21 11 L27 16 L32 9 L37 16 L43 11 L45 21 Z"/>
  <path d="M21 8.5 A2.4 2.4 0 1 1 20.99 8.5 Z M32 6.2 A2.6 2.6 0 1 1 31.99 6.2 Z M43 8.5 A2.4 2.4 0 1 1 42.99 8.5 Z"/>
  <path d="M5 26 C5 23 8 23 11 24 C24 26 40 26 53 24 C56 23 59 23 59 26 C59 29 56 30 54 30 H10 C8 30 5 29 5 26 Z"/>
  <path d="M10 30 H54 C54 41 47 48 37 48 H27 C17 48 10 41 10 30 Z"/>
  <path d="M17 46 C14 50 12 54 11 57 H15 C16 55 18 54 19 55 C20 53 21 50 23 48 Z"/>
  <path d="M47 46 C50 50 52 54 53 57 H49 C48 55 46 54 45 55 C44 53 43 50 41 48 Z"/>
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
  renderer.toneMappingExposure = 1.05;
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
  const lime = new THREE.PointLight(0xc4ff00, 40, 20); lime.position.set(-3, 2, 4); scene.add(lime);
  const rim = new THREE.DirectionalLight(0xffffff, 2.2); rim.position.set(3, 4, -4); scene.add(rim);
  scene.add(new THREE.AmbientLight(0xffffff, 0.25));

  // Extrude the mark
  const data = new SVGLoader().parse(MARK_SVG);
  const group = new THREE.Group();
  const chrome = new THREE.MeshPhysicalMaterial({ color: 0xf4f4f0, metalness: 1, roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.08 });
  const limeMat = new THREE.MeshPhysicalMaterial({ color: 0xc4ff00, metalness: 0.35, roughness: 0.28, clearcoat: 1, emissive: 0x4a6600, emissiveIntensity: 0.35 });
  data.paths.forEach((path, i) => {
    SVGLoader.createShapes(path).forEach((shape) => {
      const geo = new THREE.ExtrudeGeometry(shape, { depth: 6, bevelEnabled: true, bevelThickness: 1.4, bevelSize: 0.9, bevelSegments: 6, curveSegments: 24 });
      const mesh = new THREE.Mesh(geo, i <= 1 ? limeMat : chrome); // crown + crown tips = lime
      group.add(mesh);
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
    const limeBubble = new THREE.MeshStandardMaterial({ color: 0xc4ff00, emissive: 0xc4ff00, emissiveIntensity: 0.6 });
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
