// Decide whether (and how heavily) to run WebGL. Tiers:
//   'off'  -> no WebGL / user opted out / reduced motion + save-data: static image fallback
//   'low'  -> phones & weak GPUs: DPR <= 1.25, no shadows, fewer lights, 30 fps cap
//   'high' -> desktop: DPR <= 2, soft shadows
const KEY = 'p7.3d';
let glOk;
export function webglAvailable() {
  if (glOk !== undefined) return glOk;
  return (glOk = probe());
}
function probe() {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    if (!gl) return false;
    // CPU-emulated GL (SwiftShader, llvmpipe, Microsoft Basic Render) turns every frame into a
    // long main-thread task; those visitors get the static renders instead.
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const name = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return !/swiftshader|llvmpipe|softpipe|basic render|software/i.test(name);
  } catch { return false; }
}
export function tier() {
  const q = new URLSearchParams(location.search).get('3d');
  if (q === 'off' || q === 'low' || q === 'high') return q;
  try { if (localStorage.getItem(KEY) === 'off') return 'off'; } catch { /* storage blocked */ }
  if (!webglAvailable()) return 'off';
  const conn = navigator.connection || {};
  if (conn.saveData) return 'off';
  const mem = navigator.deviceMemory || 4, cores = navigator.hardwareConcurrency || 4;
  const coarse = matchMedia('(pointer: coarse)').matches;
  if (mem <= 2 || cores <= 2) return 'low';
  if (coarse || innerWidth < 900) return 'low';
  return 'high';
}
export const set3d = (on) => { try { on ? localStorage.removeItem(KEY) : localStorage.setItem(KEY, 'off'); } catch { /* storage blocked */ } };

// Watches real frame times; if the scene can't hold ~40fps it steps DPR down, then asks to bail.
export class FrameGovernor {
  constructor(renderer, { min = 0.75, max = 2, onGiveUp } = {}) {
    Object.assign(this, { renderer, min, max, onGiveUp, samples: [], dpr: renderer.getPixelRatio(), strikes: 0 });
  }
  tick(dtMs) {
    this.samples.push(dtMs);
    if (this.samples.length < 45) return;
    const avg = this.samples.reduce((a, b) => a + b, 0) / this.samples.length;
    this.samples.length = 0;
    if (avg > 25 && this.dpr > this.min) { this.dpr = Math.max(this.min, this.dpr - 0.25); this.renderer.setPixelRatio(this.dpr); }
    else if (avg < 14 && this.dpr < this.max) { this.dpr = Math.min(this.max, this.dpr + 0.25); this.renderer.setPixelRatio(this.dpr); }
    if (avg > 60) { if (++this.strikes >= 3 && this.onGiveUp) this.onGiveUp(); } else this.strikes = 0;
  }
}
