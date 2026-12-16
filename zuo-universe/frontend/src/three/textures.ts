import * as THREE from 'three';

/** Draw text into a canvas texture using the page's loaded web fonts (woff2). */
export function textTexture(opts: {
  lines: { text: string; font: string; color?: string; gap?: number }[];
  width?: number; height?: number; background?: string; align?: CanvasTextAlign; padding?: number; frame?: boolean;
}): THREE.CanvasTexture {
  const w = opts.width ?? 1024;
  const h = opts.height ?? 576;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  if (opts.background !== 'transparent') {
    const bg = g.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, opts.background ?? '#0c1018');
    bg.addColorStop(1, '#05070b');
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    // Brushed texture.
    g.globalAlpha = 0.05;
    for (let x = 0; x < w; x += 3) {
      g.fillStyle = x % 2 ? '#ffffff' : '#000000';
      g.fillRect(x, 0, 1, h);
    }
    g.globalAlpha = 1;
  } else {
    g.shadowColor = 'rgba(0,0,0,.95)';
    g.shadowBlur = 10;
  }
  if (opts.frame !== false) {
    g.strokeStyle = 'rgba(201,206,216,.35)';
    g.lineWidth = 2;
    g.strokeRect(16, 16, w - 32, h - 32);
  }
  const pad = opts.padding ?? 64;
  g.textAlign = opts.align ?? 'left';
  g.textBaseline = 'top';
  const x = g.textAlign === 'center' ? w / 2 : pad;
  let y = pad;
  for (const line of opts.lines) {
    g.font = line.font;
    g.fillStyle = line.color ?? '#eef1f6';
    const words = line.text.split(' ');
    let row = '';
    const size = parseInt(/(\d+)px/.exec(line.font)?.[1] ?? '32', 10);
    for (const word of words) {
      const test = row ? `${row} ${word}` : word;
      if (g.measureText(test).width > w - pad * 2 && row) {
        g.fillText(row, x, y);
        y += size * 1.2;
        row = word;
      } else row = test;
    }
    g.fillText(row, x, y);
    y += size * 1.2 + (line.gap ?? 16);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export const FONT = {
  display: (px: number, weight = 500) => `${weight} ${px}px Unbounded, Arial Black, sans-serif`,
  mono: (px: number) => `500 ${px}px "JetBrains Mono", monospace`,
  body: (px: number) => `500 ${px}px Manrope, system-ui, sans-serif`,
};

/** Wait (briefly) for web fonts so canvas text uses them. */
export async function fontsReady(): Promise<void> {
  try {
    await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 1200))]);
  } catch {
    /* ignore */
  }
}

/** Window-grid facade texture (emissive). */
export function facadeTexture(color: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 512;
  const g = c.getContext('2d')!;
  g.fillStyle = '#000';
  g.fillRect(0, 0, 128, 512);
  for (let y = 8; y < 512; y += 16) for (let x = 8; x < 128; x += 20) {
    if (Math.random() < 0.55) {
      g.fillStyle = Math.random() < 0.25 ? color : `rgba(200,210,225,${0.25 + Math.random() * 0.4})`;
      g.fillRect(x, y, 10, 6);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
