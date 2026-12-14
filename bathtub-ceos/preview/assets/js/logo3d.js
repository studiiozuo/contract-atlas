/* ==========================================================================
   BATHTUB CEOs — 3D circuit-tub logo (Three.js, WebGL)
   The brand mark (bathtub with circuit traces rising into AI-node bubbles) is extruded from the same SVG path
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
  <path data-mat="ink" data-z="0" data-d="4" d="M0.97 42.99 L1.48 45.20 L2.33 46.90 L3.50 48.32 L4.98 49.54 L6.76 50.59 L8.81 51.51 L11.12 52.30 L13.66 52.97 L13.74 52.99 L11.46 58.73 L11.41 58.87 L11.38 59.02 L11.36 59.17 L11.35 59.32 L11.36 59.48 L11.38 59.63 L11.42 59.77 L11.48 59.91 L11.54 60.05 L11.62 60.18 L11.72 60.30 L11.82 60.41 L11.93 60.51 L12.06 60.60 L12.19 60.68 L12.33 60.74 L12.47 60.79 L12.62 60.82 L12.77 60.84 L12.92 60.85 L13.08 60.84 L13.23 60.82 L13.37 60.78 L13.51 60.72 L13.65 60.66 L13.78 60.58 L13.90 60.48 L14.01 60.38 L14.11 60.27 L14.20 60.14 L14.28 60.01 L14.34 59.87 L16.64 54.07 L16.69 53.93 L16.72 53.78 L16.74 53.63 L16.75 53.59 L19.31 53.99 L22.36 54.35 L25.51 54.60 L28.74 54.75 L32.00 54.80 L35.26 54.75 L38.49 54.60 L41.64 54.35 L44.69 53.99 L47.25 53.59 L47.26 53.63 L47.28 53.78 L47.31 53.93 L47.36 54.07 L49.66 59.87 L49.72 60.01 L49.80 60.14 L49.89 60.27 L49.99 60.38 L50.10 60.48 L50.22 60.58 L50.35 60.66 L50.49 60.72 L50.63 60.78 L50.77 60.82 L50.92 60.84 L51.08 60.85 L51.23 60.84 L51.38 60.82 L51.53 60.79 L51.67 60.74 L51.81 60.68 L51.94 60.60 L52.07 60.51 L52.18 60.41 L52.28 60.30 L52.38 60.18 L52.46 60.05 L52.52 59.91 L52.58 59.77 L52.62 59.63 L52.64 59.48 L52.65 59.32 L52.64 59.17 L52.62 59.02 L52.59 58.87 L52.54 58.73 L50.26 52.99 L50.34 52.97 L52.88 52.30 L55.19 51.51 L57.24 50.59 L59.02 49.54 L60.50 48.32 L61.67 46.90 L62.52 45.20 L63.03 42.99 L63.20 38.20 L63.13 37.40 L62.92 36.63 L62.58 35.90 L62.12 35.24 L61.56 34.68 L60.90 34.22 L60.17 33.88 L59.40 33.67 L58.60 33.60 L5.40 33.60 L4.60 33.67 L3.83 33.88 L3.10 34.22 L2.44 34.68 L1.88 35.24 L1.42 35.90 L1.08 36.63 L0.87 37.40 L0.80 38.20 L0.80 38.20ZM6.06 39.61 L6.25 39.20 L6.51 38.83 L6.83 38.51 L7.20 38.25 L7.61 38.06 L8.05 37.94 L8.50 37.90 L55.50 37.90 L55.95 37.94 L56.39 38.06 L56.80 38.25 L57.17 38.51 L57.49 38.83 L57.75 39.20 L57.94 39.61 L58.06 40.05 L58.10 40.50 L57.96 43.42 L57.53 44.76 L56.82 45.79 L55.84 46.66 L54.60 47.40 L53.12 48.04 L51.40 48.60 L49.46 49.08 L47.34 49.49 L45.05 49.83 L42.62 50.11 L40.07 50.33 L37.43 50.48 L34.73 50.57 L32.00 50.60 L29.27 50.57 L26.57 50.48 L23.93 50.33 L21.38 50.11 L18.95 49.83 L16.66 49.49 L14.54 49.08 L12.60 48.60 L10.88 48.04 L9.40 47.40 L8.16 46.66 L7.18 45.79 L6.47 44.76 L6.04 43.42 L5.90 40.50 L5.90 40.50 L5.94 40.05Z"/>
  <path data-mat="violet" data-z="0" data-d="3" d="M43.81 6.05 L43.60 5.60 L43.34 5.17 L43.04 4.76 L42.71 4.39 L42.34 4.06 L41.93 3.76 L41.50 3.50 L41.05 3.29 L40.58 3.12 L40.09 3.00 L39.60 2.92 L39.10 2.90 L38.60 2.92 L38.11 3.00 L37.62 3.12 L37.15 3.29 L36.70 3.50 L36.27 3.76 L35.86 4.06 L35.49 4.39 L35.16 4.76 L34.86 5.17 L34.60 5.60 L34.39 6.05 L34.22 6.52 L34.10 7.01 L34.02 7.50 L34.00 8.00 L34.02 8.50 L34.10 8.99 L34.22 9.48 L34.39 9.95 L34.60 10.40 L34.86 10.83 L35.16 11.24 L35.49 11.61 L35.86 11.94 L36.27 12.24 L36.70 12.50 L37.15 12.71 L37.62 12.88 L37.85 12.94 L37.85 19.85 L28.60 19.85 L28.48 19.86 L28.36 19.87 L28.24 19.90 L28.12 19.95 L28.01 20.00 L27.91 20.06 L27.81 20.13 L27.72 20.22 L27.63 20.31 L27.56 20.41 L27.50 20.51 L27.45 20.62 L27.40 20.74 L27.37 20.86 L27.36 20.98 L27.35 21.10 L27.35 29.15 L22.10 29.15 L21.98 29.16 L21.86 29.17 L21.74 29.20 L21.62 29.25 L21.51 29.30 L21.41 29.36 L21.31 29.43 L21.22 29.52 L21.13 29.61 L21.06 29.71 L21.00 29.81 L20.95 29.92 L20.90 30.04 L20.87 30.16 L20.86 30.28 L20.85 30.40 L20.85 33.60 L23.35 33.60 L23.35 31.65 L28.60 31.65 L28.72 31.64 L28.84 31.63 L28.96 31.60 L29.08 31.55 L29.19 31.50 L29.29 31.44 L29.39 31.37 L29.48 31.28 L29.57 31.19 L29.64 31.09 L29.70 30.99 L29.75 30.88 L29.80 30.76 L29.83 30.64 L29.84 30.52 L29.85 30.40 L29.85 22.35 L39.10 22.35 L39.22 22.34 L39.34 22.33 L39.46 22.30 L39.58 22.25 L39.69 22.20 L39.79 22.14 L39.89 22.07 L39.98 21.98 L40.07 21.89 L40.14 21.79 L40.20 21.69 L40.25 21.58 L40.30 21.46 L40.33 21.34 L40.34 21.22 L40.35 21.10 L40.35 12.94 L40.58 12.88 L41.05 12.71 L41.50 12.50 L41.93 12.24 L42.34 11.94 L42.71 11.61 L43.04 11.24 L43.34 10.83 L43.60 10.40 L43.81 9.95 L43.98 9.48 L44.10 8.99 L44.18 8.50 L44.20 8.00 L44.18 7.50 L44.10 7.01 L43.98 6.52ZM48.79 23.13 L48.67 22.88 L48.53 22.64 L48.36 22.42 L48.18 22.22 L47.98 22.04 L47.76 21.87 L47.52 21.73 L47.27 21.61 L47.01 21.52 L46.75 21.45 L46.47 21.41 L46.20 21.40 L45.93 21.41 L45.65 21.45 L45.39 21.52 L45.13 21.61 L44.88 21.73 L44.64 21.87 L44.42 22.04 L44.22 22.22 L44.04 22.42 L43.87 22.64 L43.73 22.88 L43.61 23.13 L43.52 23.39 L43.45 23.65 L43.41 23.93 L43.40 24.20 L43.41 24.47 L43.45 24.75 L43.52 25.01 L43.61 25.27 L43.73 25.52 L43.87 25.76 L44.02 25.95 L38.40 25.95 L38.28 25.96 L38.16 25.97 L38.04 26.00 L37.92 26.05 L37.81 26.10 L37.71 26.16 L37.61 26.23 L37.52 26.32 L37.43 26.41 L37.36 26.51 L37.30 26.61 L37.25 26.72 L37.20 26.84 L37.17 26.96 L37.16 27.08 L37.15 27.20 L37.15 33.60 L39.65 33.60 L39.65 28.45 L44.60 28.45 L44.60 26.50 L44.64 26.53 L44.88 26.67 L45.13 26.79 L45.39 26.88 L45.65 26.95 L45.93 26.99 L46.20 27.00 L46.47 26.99 L46.75 26.95 L47.01 26.88 L47.27 26.79 L47.52 26.67 L47.76 26.53 L47.98 26.36 L48.18 26.18 L48.36 25.98 L48.53 25.76 L48.67 25.52 L48.79 25.27 L48.88 25.01 L48.95 24.75 L48.99 24.47 L49.00 24.20 L48.99 23.93 L48.95 23.65 L48.88 23.39Z"/>
  <path data-mat="bubble" data-z="0" data-d="3" data-float="1" d="M29.56 12.97 L29.51 12.76 L29.43 12.56 L29.34 12.36 L29.23 12.18 L29.10 12.00 L28.96 11.84 L28.80 11.70 L28.62 11.57 L28.44 11.46 L28.24 11.37 L28.04 11.29 L27.83 11.24 L27.62 11.21 L27.40 11.20 L27.18 11.21 L26.97 11.24 L26.76 11.29 L26.56 11.37 L26.36 11.46 L26.18 11.57 L26.00 11.70 L25.84 11.84 L25.70 12.00 L25.57 12.18 L25.46 12.36 L25.37 12.56 L25.29 12.76 L25.24 12.97 L25.21 13.18 L25.20 13.40 L25.21 13.62 L25.24 13.83 L25.29 14.04 L25.37 14.24 L25.46 14.44 L25.57 14.62 L25.70 14.80 L25.84 14.96 L26.00 15.10 L26.18 15.23 L26.36 15.34 L26.56 15.43 L26.76 15.51 L26.97 15.56 L27.18 15.59 L27.40 15.60 L27.62 15.59 L27.83 15.56 L28.04 15.51 L28.24 15.43 L28.44 15.34 L28.62 15.23 L28.80 15.10 L28.96 14.96 L29.10 14.80 L29.23 14.62 L29.34 14.44 L29.43 14.24 L29.51 14.04 L29.56 13.83 L29.59 13.62 L29.60 13.40 L29.59 13.18ZM52.94 14.71 L52.87 14.43 L52.77 14.15 L52.65 13.89 L52.49 13.63 L52.32 13.40 L52.12 13.18 L51.90 12.98 L51.67 12.81 L51.41 12.65 L51.15 12.53 L50.87 12.43 L50.59 12.36 L50.29 12.31 L50.00 12.30 L49.71 12.31 L49.41 12.36 L49.13 12.43 L48.85 12.53 L48.59 12.65 L48.33 12.81 L48.10 12.98 L47.88 13.18 L47.68 13.40 L47.51 13.63 L47.35 13.89 L47.23 14.15 L47.13 14.43 L47.06 14.71 L47.01 15.01 L47.00 15.30 L47.01 15.59 L47.06 15.89 L47.13 16.17 L47.23 16.45 L47.35 16.71 L47.51 16.97 L47.68 17.20 L47.88 17.42 L48.10 17.62 L48.33 17.79 L48.59 17.95 L48.85 18.07 L49.13 18.17 L49.41 18.24 L49.71 18.29 L50.00 18.30 L50.29 18.29 L50.59 18.24 L50.87 18.17 L51.15 18.07 L51.41 17.95 L51.67 17.79 L51.90 17.62 L52.12 17.42 L52.32 17.20 L52.49 16.97 L52.65 16.71 L52.77 16.45 L52.87 16.17 L52.94 15.89 L52.99 15.59 L53.00 15.30 L52.99 15.01ZM23.43 20.66 L23.34 20.30 L23.21 19.95 L23.05 19.61 L22.86 19.29 L22.64 18.99 L22.39 18.71 L22.11 18.46 L21.81 18.24 L21.49 18.05 L21.15 17.89 L20.80 17.76 L20.44 17.67 L20.07 17.62 L19.70 17.60 L19.33 17.62 L18.96 17.67 L18.60 17.76 L18.25 17.89 L17.91 18.05 L17.59 18.24 L17.29 18.46 L17.01 18.71 L16.76 18.99 L16.54 19.29 L16.35 19.61 L16.19 19.95 L16.06 20.30 L15.97 20.66 L15.92 21.03 L15.90 21.40 L15.92 21.77 L15.97 22.14 L16.06 22.50 L16.19 22.85 L16.35 23.19 L16.54 23.51 L16.76 23.81 L17.01 24.09 L17.29 24.34 L17.59 24.56 L17.91 24.75 L18.25 24.91 L18.60 25.04 L18.96 25.13 L19.33 25.18 L19.70 25.20 L20.07 25.18 L20.44 25.13 L20.80 25.04 L21.15 24.91 L21.49 24.75 L21.81 24.56 L22.11 24.34 L22.39 24.09 L22.64 23.81 L22.86 23.51 L23.05 23.19 L23.21 22.85 L23.34 22.50 L23.43 22.14 L23.48 21.77 L23.50 21.40 L23.48 21.03ZM55.41 26.76 L55.33 26.56 L55.24 26.36 L55.13 26.18 L55.00 26.00 L54.86 25.84 L54.70 25.70 L54.52 25.57 L54.34 25.46 L54.14 25.37 L53.94 25.29 L53.73 25.24 L53.52 25.21 L53.30 25.20 L53.08 25.21 L52.87 25.24 L52.66 25.29 L52.46 25.37 L52.26 25.46 L52.08 25.57 L51.90 25.70 L51.74 25.84 L51.60 26.00 L51.47 26.18 L51.36 26.36 L51.27 26.56 L51.19 26.76 L51.14 26.97 L51.11 27.18 L51.10 27.40 L51.11 27.62 L51.14 27.83 L51.19 28.04 L51.27 28.24 L51.36 28.44 L51.47 28.62 L51.60 28.80 L51.74 28.96 L51.90 29.10 L52.08 29.23 L52.26 29.34 L52.46 29.43 L52.66 29.51 L52.87 29.56 L53.08 29.59 L53.30 29.60 L53.52 29.59 L53.73 29.56 L53.94 29.51 L54.14 29.43 L54.34 29.34 L54.52 29.23 L54.70 29.10 L54.86 28.96 L55.00 28.80 L55.13 28.62 L55.24 28.44 L55.33 28.24 L55.41 28.04 L55.46 27.83 L55.49 27.62 L55.50 27.40 L55.49 27.18 L55.46 26.97ZM13.87 26.99 L13.82 26.83 L13.74 26.68 L13.66 26.53 L13.55 26.39 L13.44 26.26 L13.31 26.15 L13.17 26.04 L13.02 25.96 L12.87 25.88 L12.71 25.83 L12.54 25.78 L12.37 25.76 L12.20 25.75 L12.03 25.76 L11.86 25.78 L11.69 25.83 L11.53 25.88 L11.38 25.96 L11.23 26.04 L11.09 26.15 L10.96 26.26 L10.85 26.39 L10.74 26.53 L10.66 26.68 L10.58 26.83 L10.53 26.99 L10.48 27.16 L10.46 27.33 L10.45 27.50 L10.46 27.67 L10.48 27.84 L10.53 28.01 L10.58 28.17 L10.66 28.32 L10.74 28.47 L10.85 28.61 L10.96 28.74 L11.09 28.85 L11.23 28.96 L11.38 29.04 L11.53 29.12 L11.69 29.17 L11.86 29.22 L12.03 29.24 L12.20 29.25 L12.37 29.24 L12.54 29.22 L12.71 29.17 L12.87 29.12 L13.02 29.04 L13.17 28.96 L13.31 28.85 L13.44 28.74 L13.55 28.61 L13.66 28.47 L13.74 28.32 L13.82 28.17 L13.87 28.01 L13.92 27.84 L13.94 27.67 L13.95 27.50 L13.94 27.33 L13.92 27.16Z"/>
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
  const lime = new THREE.PointLight(0xb9a8ff, 34, 20); lime.position.set(-3, 2, 4); scene.add(lime);
  const rim = new THREE.DirectionalLight(0xffffff, 2.2); rim.position.set(3, 4, -4); scene.add(rim);
  scene.add(new THREE.AmbientLight(0xffffff, 0.6));

  // Extrude the mark
  const data = new SVGLoader().parse(MARK_SVG);
  const group = new THREE.Group();
  // Materials: glossy ink tub, electric-violet circuit, glowing node bubbles
  const MATS = {
    ink: new THREE.MeshPhysicalMaterial({ color: 0x1d1338, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.08 }),
    violet: new THREE.MeshPhysicalMaterial({ color: 0x6c4dff, roughness: 0.2, clearcoat: 1, emissive: 0x2a10a0, emissiveIntensity: 0.35 }),
    bubble: new THREE.MeshPhysicalMaterial({ color: 0x7a5cff, roughness: 0.1, clearcoat: 1, emissive: 0x4a2cff, emissiveIntensity: 0.45 }),
  };
  const floaters = [];
  data.paths.forEach((path) => {
    const node = path.userData.node;
    const mat = MATS[node.getAttribute("data-mat")] || MATS.ink;
    const z = +(node.getAttribute("data-z") || 0);
    const depth = +(node.getAttribute("data-d") || 4);
    const float = node.hasAttribute("data-float");
    SVGLoader.createShapes(path).forEach((shape, i) => {
      const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: 0.9, bevelSize: 0.5, bevelSegments: 8, curveSegments: 32 });
      geo.translate(0, 0, z - depth / 2);
      const mesh = new THREE.Mesh(geo, mat);
      if (float) { mesh.userData.phase = i * 1.3; floaters.push(mesh); }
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
    const limeBubble = new THREE.MeshStandardMaterial({ color: 0x6c4dff, emissive: 0x6c4dff, emissiveIntensity: 0.5 });
    for (let i = 0; i < 16; i++) {
      const r = 0.06 + Math.random() * 0.16;
      const m = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), i % 3 === 0 ? limeBubble : bubbleMat);
      m.userData = { a: Math.random() * Math.PI * 2, rad: 2.9 + Math.random() * 0.9, y: -0.4 + Math.random() * 1.6, sp: 0.15 + Math.random() * 0.35 };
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
    floaters.forEach((m) => { m.position.y = Math.sin(t * 1.6 + m.userData.phase) * 0.9; m.position.z = Math.cos(t * 1.2 + m.userData.phase) * 1.2; });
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
