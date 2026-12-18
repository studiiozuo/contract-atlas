/**
 * Executive Nexus VFX engine (§08).
 * One WebGL2 renderer per mounted canvas. Components are GPU-driven: positions are computed in the
 * vertex shader from a per-instance seed and the time uniform, so a frame costs one draw call per
 * component and no per-particle CPU work.
 * Rules: no flashing, no camera shake, pauses off-screen and in hidden tabs, DPR capped, and
 * nothing renders unless the page is on the ULTRA tier and motion is allowed.
 */
import * as THREE from "three";

export interface NexusComponent {
  readonly name: string;
  readonly object: THREE.Object3D;
  update(t: number, dt: number, pointer: THREE.Vector2): void;
  dispose(): void;
}

export interface EngineOptions {
  maxDpr?: number;
  fov?: number;
}

export class NexusEngine {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  private readonly components: NexusComponent[] = [];
  private readonly pointer = new THREE.Vector2();
  private readonly ease = new THREE.Vector2();
  private raf = 0;
  private visible = false;
  private last = 0;
  private time = 0;
  private io?: IntersectionObserver;
  private ro?: ResizeObserver;

  constructor(private readonly canvas: HTMLCanvasElement, opts: EngineOptions = {}) {
    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(opts.maxDpr ?? 1.5, window.devicePixelRatio || 1));
    this.renderer.setClearColor(0x000000, 0);
    this.camera = new THREE.PerspectiveCamera(opts.fov ?? 45, 1, 0.1, 100);
    this.camera.position.set(0, 0, 10);
    this.resize();
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(canvas);
    this.io = new IntersectionObserver(([e]) => { this.visible = e.isIntersecting; this.loop(); }, { rootMargin: "80px" });
    this.io.observe(canvas);
    document.addEventListener("visibilitychange", this.onVis);
    window.addEventListener("pointermove", this.onMove, { passive: true });
  }

  add(c: NexusComponent): this { this.components.push(c); this.scene.add(c.object); return this; }

  private onVis = () => this.loop();
  private onMove = (e: PointerEvent) => {
    this.pointer.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  };

  private resize() {
    const w = this.canvas.clientWidth || 1, h = this.canvas.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  private loop() {
    const run = this.visible && !document.hidden;
    if (run && !this.raf) { this.last = performance.now(); this.raf = requestAnimationFrame(this.frame); }
    if (!run && this.raf) { cancelAnimationFrame(this.raf); this.raf = 0; }
  }

  private frame = (now: number) => {
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now; this.time += dt;
    // slow parallax only — never a shake
    this.ease.lerp(this.pointer, 0.04);
    this.camera.position.x = this.ease.x * 0.35;
    this.camera.position.y = this.ease.y * 0.2;
    this.camera.lookAt(0, 0, 0);
    for (const c of this.components) c.update(this.time, dt, this.ease);
    this.renderer.render(this.scene, this.camera);
    this.raf = requestAnimationFrame(this.frame);
  };

  dispose() {
    cancelAnimationFrame(this.raf); this.raf = 0;
    this.io?.disconnect(); this.ro?.disconnect();
    document.removeEventListener("visibilitychange", this.onVis);
    window.removeEventListener("pointermove", this.onMove);
    for (const c of this.components) c.dispose();
    this.renderer.dispose();
  }
}

/** Shared GLSL: 3D simplex-style hash noise + curl approximation, cheap enough for vertex shaders. */
export const GLSL_NOISE = /* glsl */ `
vec3 hash3(vec3 p){ p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx) * 2.0 - 1.0; }
float noise(vec3 p){ vec3 i = floor(p), f = fract(p); vec3 u = f*f*(3.0-2.0*f);
  return mix(mix(mix(dot(hash3(i), f), dot(hash3(i+vec3(1,0,0)), f-vec3(1,0,0)), u.x),
                 mix(dot(hash3(i+vec3(0,1,0)), f-vec3(0,1,0)), dot(hash3(i+vec3(1,1,0)), f-vec3(1,1,0)), u.x), u.y),
             mix(mix(dot(hash3(i+vec3(0,0,1)), f-vec3(0,0,1)), dot(hash3(i+vec3(1,0,1)), f-vec3(1,0,1)), u.x),
                 mix(dot(hash3(i+vec3(0,1,1)), f-vec3(0,1,1)), dot(hash3(i+vec3(1,1,1)), f-vec3(1,1,1)), u.x), u.y), u.z); }
vec3 curl(vec3 p){ float e = .1;
  vec3 dx = vec3(e,0,0), dy = vec3(0,e,0), dz = vec3(0,0,e);
  float x = noise(p+dy) - noise(p-dy) - noise(p+dz) + noise(p-dz);
  float y = noise(p+dz) - noise(p-dz) - noise(p+dx) + noise(p-dx);
  float z = noise(p+dx) - noise(p-dx) - noise(p+dy) + noise(p-dy);
  return vec3(x, y, z) / (2.0 * e); }
`;
