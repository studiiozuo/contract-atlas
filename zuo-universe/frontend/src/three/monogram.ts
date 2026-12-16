/**
 * Point targets for the intro: the "ZUO" monogram sampled from canvas-rendered
 * type, plus points on a hexagonal architectural frame around it.
 */
export function monogramPoints(count: number): Float32Array {
  const w = 512;
  const h = 200;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.fillStyle = '#fff';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '700 150px Unbounded, "Arial Black", sans-serif';
  g.fillText('ZUO', w / 2, h / 2 + 6);
  const data = g.getImageData(0, 0, w, h).data;
  const filled: number[] = [];
  for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) if (data[(y * w + x) * 4 + 3] > 128) filled.push(x, y);

  const out = new Float32Array(count * 3);
  const glyphShare = Math.floor(count * 0.72);
  const scale = 7.2 / w;
  for (let i = 0; i < glyphShare; i++) {
    const k = (Math.floor(Math.random() * (filled.length / 2))) * 2;
    out[i * 3] = (filled[k] - w / 2) * scale + (Math.random() - 0.5) * 0.02;
    out[i * 3 + 1] = -(filled[k + 1] - h / 2) * scale + (Math.random() - 0.5) * 0.02;
    out[i * 3 + 2] = (Math.random() - 0.5) * 0.35;
  }
  // Hexagonal frame (two rings, slightly offset in depth).
  const R = 4.6;
  for (let i = glyphShare; i < count; i++) {
    const side = Math.floor(Math.random() * 6);
    const t = Math.random();
    const a0 = (side / 6) * Math.PI * 2 + Math.PI / 2;
    const a1 = ((side + 1) / 6) * Math.PI * 2 + Math.PI / 2;
    const ring = Math.random() < 0.5 ? 1 : 0.86;
    out[i * 3] = (Math.cos(a0) * (1 - t) + Math.cos(a1) * t) * R * ring;
    out[i * 3 + 1] = (Math.sin(a0) * (1 - t) + Math.sin(a1) * t) * R * ring;
    out[i * 3 + 2] = ring === 1 ? -0.3 : 0.3;
  }
  return out;
}

export function scatterPoints(count: number, radius = 14): Float32Array {
  const out = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const u = Math.random();
    const v = Math.random();
    const th = 2 * Math.PI * u;
    const ph = Math.acos(2 * v - 1);
    const r = radius * (0.35 + Math.cbrt(Math.random()) * 0.65);
    out[i * 3] = r * Math.sin(ph) * Math.cos(th);
    out[i * 3 + 1] = r * Math.sin(ph) * Math.sin(th);
    out[i * 3 + 2] = r * Math.cos(ph);
  }
  return out;
}
