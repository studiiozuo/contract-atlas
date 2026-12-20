/**
 * Executive Nexus VFX components (§08). Implemented here:
 *   EnergyField      — CrimsonEnergyField / BlueEnergyField presets: curl-noise particle flow (GPU)
 *   QuantumBubbles   — instanced fresnel bubbles rising slowly (GPU)
 *   EnergyNetwork    — nodes + pulse travelling along links (for the AI workforce network)
 *   CinematicLighting — two soft area lights (crimson left, blue right) for lit meshes
 * Every animated value is smooth and low-frequency: no strobing, nothing above ~1 Hz brightness change.
 */
import * as THREE from "three";
import { GLSL_NOISE, type NexusComponent } from "./engine";

const CRIMSON = new THREE.Color("#FF7A45");
const BLUE = new THREE.Color("#E7B65E");
const CYAN = new THREE.Color("#4FE0BD");

/* ------------------------------------------------------------------ EnergyField */
export interface EnergyFieldOptions { count?: number; color?: THREE.Color; center?: THREE.Vector3; spread?: THREE.Vector3; speed?: number; size?: number; }

export class EnergyField implements NexusComponent {
  readonly object: THREE.Points;
  private readonly mat: THREE.ShaderMaterial;
  constructor(readonly name: string, o: EnergyFieldOptions = {}) {
    const n = o.count ?? 2600;
    const seeds = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) seeds.set([Math.random(), Math.random(), Math.random(), Math.random()], i * 4);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute("seed", new THREE.BufferAttribute(seeds, 4));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 50);
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 }, uColor: { value: o.color ?? CRIMSON }, uCyan: { value: CYAN },
        uCenter: { value: o.center ?? new THREE.Vector3() }, uSpread: { value: o.spread ?? new THREE.Vector3(3, 4, 2) },
        uSpeed: { value: o.speed ?? 0.12 }, uSize: { value: (o.size ?? 2.2) * Math.min(2, devicePixelRatio || 1) },
      },
      vertexShader: /* glsl */ `
        ${GLSL_NOISE}
        attribute vec4 seed; uniform float uTime, uSpeed, uSize; uniform vec3 uCenter, uSpread;
        varying float vA; varying float vHot;
        void main(){
          float life = fract(seed.w + uTime * uSpeed * (.6 + seed.z * .8));
          vec3 p = (seed.xyz * 2.0 - 1.0) * uSpread;
          p += curl(p * .35 + vec3(0.0, uTime * .05, seed.w * 4.0)) * life * 1.6;
          p.y += life * uSpread.y * .6;
          vec4 mv = modelViewMatrix * vec4(p + uCenter, 1.0);
          gl_Position = projectionMatrix * mv;
          vA = smoothstep(0.0, .15, life) * (1.0 - smoothstep(.7, 1.0, life));
          vHot = step(.985, seed.x);
          gl_PointSize = uSize * (1.0 + vHot * 1.5) * (10.0 / -mv.z);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor, uCyan; varying float vA; varying float vHot;
        void main(){
          vec2 c = gl_PointCoord - .5; float d = dot(c, c); if (d > .25) discard;
          float k = smoothstep(.25, .0, d);
          gl_FragColor = vec4(mix(uColor, uCyan, vHot * .7), k * vA * .55);
        }`,
    });
    this.object = new THREE.Points(g, this.mat);
  }
  update(t: number) { this.mat.uniforms.uTime.value = t; }
  dispose() { this.object.geometry.dispose(); this.mat.dispose(); }
}

export const CrimsonEnergyField = (o: EnergyFieldOptions = {}) =>
  new EnergyField("CrimsonEnergyField", { color: CRIMSON, center: new THREE.Vector3(-4.2, -0.6, 0), ...o });
export const BlueEnergyField = (o: EnergyFieldOptions = {}) =>
  new EnergyField("BlueEnergyField", { color: BLUE, center: new THREE.Vector3(4.2, -0.6, 0), ...o });

/* ------------------------------------------------------------------ QuantumBubbles */
export class QuantumBubbles implements NexusComponent {
  readonly name = "QuantumBubbles";
  readonly object: THREE.InstancedMesh;
  private readonly mat: THREE.ShaderMaterial;
  constructor(count = 26, area = new THREE.Vector3(9, 6, 3)) {
    const geo = new THREE.IcosahedronGeometry(1, 3);
    const seeds = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) seeds.set([Math.random(), Math.random(), Math.random(), Math.random()], i * 4);
    geo.setAttribute("seed", new THREE.InstancedBufferAttribute(seeds, 4));
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uTime: { value: 0 }, uArea: { value: area }, uL: { value: CRIMSON }, uR: { value: BLUE }, uC: { value: CYAN } },
      vertexShader: /* glsl */ `
        attribute vec4 seed; uniform float uTime; uniform vec3 uArea;
        varying vec3 vN; varying vec3 vV; varying float vX; varying float vA;
        void main(){
          float r = mix(.08, .32, seed.z * seed.z);
          float life = fract(seed.w + uTime * (.025 + seed.y * .02));
          vec3 c = vec3((seed.x - .5) * uArea.x, (life - .5) * uArea.y, (seed.y - .5) * uArea.z);
          c.x += sin(uTime * .4 + seed.w * 6.28) * .25;
          vec4 wp = modelMatrix * vec4(position * r + c, 1.0);
          vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - wp.xyz);
          vX = clamp(c.x / uArea.x + .5, 0.0, 1.0);
          vA = smoothstep(0.0, .12, life) * (1.0 - smoothstep(.85, 1.0, life));
          gl_Position = projectionMatrix * viewMatrix * wp;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uL, uR, uC; varying vec3 vN; varying vec3 vV; varying float vX; varying float vA;
        void main(){
          float f = pow(1.0 - abs(dot(vN, vV)), 2.4);
          vec3 rim = mix(uL, uR, vX);
          vec3 film = mix(rim, uC, smoothstep(.4, 1.0, f) * .5);   // thin-film hint, not rainbow
          float spec = pow(max(dot(reflect(-vV, vN), normalize(vec3(-.3, .8, .5))), 0.0), 40.0);
          gl_FragColor = vec4(film * f + spec * .8, (f * .55 + spec * .6) * vA);
        }`,
    });
    this.object = new THREE.InstancedMesh(geo, this.mat, count);
    for (let i = 0; i < count; i++) this.object.setMatrixAt(i, new THREE.Matrix4());
    this.object.frustumCulled = false;
  }
  update(t: number) { this.mat.uniforms.uTime.value = t; }
  dispose() { this.object.geometry.dispose(); this.mat.dispose(); }
}

/* ------------------------------------------------------------------ EnergyNetwork */
export interface NetworkNode { id: string; x: number; y: number; color?: string }
export class EnergyNetwork implements NexusComponent {
  readonly name = "EnergyNetwork";
  readonly object = new THREE.Group();
  private readonly mat: THREE.ShaderMaterial;
  constructor(nodes: NetworkNode[], links: [string, string][]) {
    const pos: number[] = [], prog: number[] = [], col: number[] = [];
    const byId = new Map(nodes.map((n) => [n.id, n]));
    for (const [a, b] of links) {
      const A = byId.get(a), B = byId.get(b); if (!A || !B) continue;
      const c = new THREE.Color(B.color ?? "#E7B65E");
      for (let s = 0; s < 32; s++) {
        for (const k of [s / 32, (s + 1) / 32]) {
          pos.push(A.x + (B.x - A.x) * k, A.y + (B.y - A.y) * k + Math.sin(k * Math.PI) * .25, 0); prog.push(k); col.push(c.r, c.g, c.b);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("prog", new THREE.Float32BufferAttribute(prog, 1));
    g.setAttribute("col", new THREE.Float32BufferAttribute(col, 3));
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: { value: 0 } },
      vertexShader: /* glsl */ `attribute float prog; attribute vec3 col; varying float vP; varying vec3 vC;
        void main(){ vP = prog; vC = col; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `uniform float uTime; varying float vP; varying vec3 vC;
        void main(){ float pulse = smoothstep(.12, 0.0, abs(fract(uTime * .18) - vP));
          gl_FragColor = vec4(vC, .16 + pulse * .6); }`,
    });
    this.object.add(new THREE.LineSegments(g, this.mat));
    const dotGeo = new THREE.CircleGeometry(.09, 24);
    for (const n of nodes) {
      const m = new THREE.Mesh(dotGeo, new THREE.MeshBasicMaterial({ color: n.color ?? "#F7EEE4", transparent: true, opacity: .9 }));
      m.position.set(n.x, n.y, 0); this.object.add(m);
    }
  }
  update(t: number) { this.mat.uniforms.uTime.value = t; }
  dispose() { this.object.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); (m.material as THREE.Material | undefined)?.dispose?.(); }); }
}

/* ------------------------------------------------------------------ CinematicLighting */
export class CinematicLighting implements NexusComponent {
  readonly name = "CinematicLighting";
  readonly object = new THREE.Group();
  constructor() {
    const l = new THREE.PointLight(CRIMSON, 24, 30, 1.6); l.position.set(-6, 2, 4);
    const r = new THREE.PointLight(BLUE, 28, 30, 1.6); r.position.set(6, 2, 4);
    const fill = new THREE.HemisphereLight(0xf7eee4, 0x0f0b09, .35);
    this.object.add(l, r, fill);
  }
  update() { /* static: lighting never flickers */ }
  dispose() { /* lights hold no GPU buffers */ }
}
