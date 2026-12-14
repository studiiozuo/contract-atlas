// Minimal PNG toolkit (no native deps): chunk parsing, DPI/sRGB metadata, full RGBA decode for print QC.
import { unzlibSync } from "fflate";

const SIG = Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10]);
export interface Chunk { type: string; data: Uint8Array }

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
export function crc32(buf: Uint8Array) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
const u32 = (b: Uint8Array, o: number) => ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0;

export function isPng(buf: Uint8Array) {
  return buf.length > 8 && SIG.every((v, i) => buf[i] === v);
}
export function parseChunks(buf: Uint8Array): Chunk[] {
  if (!isPng(buf)) throw new Error("Not a PNG file");
  const out: Chunk[] = [];
  let o = 8;
  while (o + 8 <= buf.length) {
    const len = u32(buf, o);
    const type = String.fromCharCode(buf[o + 4], buf[o + 5], buf[o + 6], buf[o + 7]);
    out.push({ type, data: buf.subarray(o + 8, o + 8 + len) });
    o += 12 + len;
    if (type === "IEND") break;
  }
  return out;
}
export function encodeChunks(chunks: Chunk[]): Uint8Array {
  const size = 8 + chunks.reduce((a, c) => a + 12 + c.data.length, 0);
  const out = new Uint8Array(size);
  out.set(SIG, 0);
  let o = 8;
  for (const c of chunks) {
    const dv = new DataView(out.buffer, o);
    dv.setUint32(0, c.data.length);
    for (let i = 0; i < 4; i++) out[o + 4 + i] = c.type.charCodeAt(i);
    out.set(c.data, o + 8);
    const crcInput = out.subarray(o + 4, o + 8 + c.data.length);
    dv.setUint32(8 + c.data.length, crc32(crcInput));
    o += 12 + c.data.length;
  }
  return out;
}

export interface PngInfo {
  width: number;
  height: number;
  bitDepth: number;
  colorType: number; // 6 = RGBA, 2 = RGB, 3 = palette, 4 = gray+alpha, 0 = gray
  hasAlpha: boolean;
  dpi: number | null;
  srgb: boolean;
  iccProfile: boolean;
}
export function pngInfo(buf: Uint8Array): PngInfo {
  const chunks = parseChunks(buf);
  const ihdr = chunks.find((c) => c.type === "IHDR");
  if (!ihdr) throw new Error("PNG has no IHDR");
  const d = ihdr.data;
  const colorType = d[9];
  const phys = chunks.find((c) => c.type === "pHYs");
  let dpi: number | null = null;
  if (phys && phys.data[8] === 1) dpi = Math.round(u32(phys.data, 0) * 0.0254);
  return {
    width: u32(d, 0),
    height: u32(d, 4),
    bitDepth: d[8],
    colorType,
    hasAlpha: colorType === 6 || colorType === 4 || chunks.some((c) => c.type === "tRNS"),
    dpi,
    srgb: chunks.some((c) => c.type === "sRGB"),
    iccProfile: chunks.some((c) => c.type === "iCCP"),
  };
}

/** Set print resolution (pHYs) and declare the sRGB colour space; strips conflicting colour chunks. */
export function withPrintMetadata(buf: Uint8Array, dpi = 300): Uint8Array {
  const ppm = Math.round(dpi / 0.0254);
  const phys = new Uint8Array(9);
  const dv = new DataView(phys.buffer);
  dv.setUint32(0, ppm);
  dv.setUint32(4, ppm);
  phys[8] = 1;
  const chunks = parseChunks(buf).filter((c) => !["pHYs", "sRGB", "iCCP", "gAMA", "cHRM"].includes(c.type));
  const i = chunks.findIndex((c) => c.type === "IHDR") + 1;
  chunks.splice(i, 0, { type: "sRGB", data: Uint8Array.of(0) }, { type: "pHYs", data: phys });
  return encodeChunks(chunks);
}

/** Decode 8-bit non-interlaced PNG (types 0,2,3,4,6) to RGBA. */
export function decodeRgba(buf: Uint8Array): { width: number; height: number; rgba: Uint8Array } {
  const chunks = parseChunks(buf);
  const info = pngInfo(buf);
  const ihdr = chunks.find((c) => c.type === "IHDR")!.data;
  if (info.bitDepth !== 8) throw new Error(`Unsupported bit depth ${info.bitDepth} (8-bit required)`);
  if (ihdr[12] !== 0) throw new Error("Interlaced PNGs are not supported for print files");
  const channels = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[info.colorType as 0 | 2 | 3 | 4 | 6];
  if (!channels) throw new Error(`Unsupported color type ${info.colorType}`);
  const idat = chunks.filter((c) => c.type === "IDAT");
  const total = idat.reduce((a, c) => a + c.data.length, 0);
  const z = new Uint8Array(total);
  let o = 0;
  for (const c of idat) (z.set(c.data, o), (o += c.data.length));
  const raw = unzlibSync(z);
  const { width: w, height: h } = info;
  const stride = w * channels;
  const out = new Uint8Array(w * h * channels);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)];
    const src = y * (stride + 1) + 1;
    const dst = y * stride;
    for (let x = 0; x < stride; x++) {
      const r = raw[src + x];
      const a = x >= channels ? out[dst + x - channels] : 0;
      const b = y > 0 ? out[dst - stride + x] : 0;
      const c = x >= channels && y > 0 ? out[dst - stride + x - channels] : 0;
      let v: number;
      switch (f) {
        case 0: v = r; break;
        case 1: v = r + a; break;
        case 2: v = r + b; break;
        case 3: v = r + ((a + b) >> 1); break;
        case 4: {
          const p = a + b - c;
          const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
          v = r + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c);
          break;
        }
        default: throw new Error(`Bad PNG filter ${f}`);
      }
      out[dst + x] = v & 255;
    }
  }
  if (channels === 4) return { width: w, height: h, rgba: out };
  const plte = chunks.find((c) => c.type === "PLTE")?.data;
  const trns = chunks.find((c) => c.type === "tRNS")?.data;
  const rgba = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    let r: number, g: number, b: number, al = 255;
    if (info.colorType === 2) [r, g, b] = [out[i * 3], out[i * 3 + 1], out[i * 3 + 2]];
    else if (info.colorType === 0) r = g = b = out[i];
    else if (info.colorType === 4) ((r = g = b = out[i * 2]), (al = out[i * 2 + 1]));
    else {
      const p = out[i];
      [r, g, b] = [plte?.[p * 3] ?? 0, plte?.[p * 3 + 1] ?? 0, plte?.[p * 3 + 2] ?? 0];
      al = trns && p < trns.length ? trns[p] : 255;
    }
    rgba.set([r, g, b, al], i * 4);
  }
  return { width: w, height: h, rgba };
}

export interface AlphaStats {
  transparentPct: number; // share of fully transparent pixels
  semiPct: number; // share of partially transparent pixels (soft edges / halo risk)
  bbox: { x: number; y: number; w: number; h: number } | null; // opaque content bounds
  cornersOpaque: number; // 0-4 corners with alpha > 0 (a background was left in)
  borderOpaquePct: number; // share of the outer 1px frame that is not transparent
  inkColors: string[]; // dominant ink colours (quantised hex)
}
export function alphaStats(rgba: Uint8Array, w: number, h: number, step = 3): AlphaStats {
  let transparent = 0, semi = 0, n = 0;
  let minX = w, minY = h, maxX = -1, maxY = -1;
  const colors = new Map<string, number>();
  for (let y = 0; y < h; y += step) {
    for (let x = 0; x < w; x += step) {
      const i = (y * w + x) * 4;
      const a = rgba[i + 3];
      n++;
      if (a === 0) transparent++;
      else {
        if (a < 250) semi++;
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
        if (a > 200) {
          const k = `#${[0, 1, 2].map((c) => ((rgba[i + c] >> 4) * 17).toString(16).padStart(2, "0")).join("")}`;
          colors.set(k, (colors.get(k) ?? 0) + 1);
        }
      }
    }
  }
  const at = (x: number, y: number) => rgba[(y * w + x) * 4 + 3];
  const cornersOpaque = [at(0, 0), at(w - 1, 0), at(0, h - 1), at(w - 1, h - 1)].filter((a) => a > 0).length;
  let border = 0, bn = 0;
  for (let x = 0; x < w; x += step) ((border += at(x, 0) > 0 ? 1 : 0), (border += at(x, h - 1) > 0 ? 1 : 0), (bn += 2));
  for (let y = 0; y < h; y += step) ((border += at(0, y) > 0 ? 1 : 0), (border += at(w - 1, y) > 0 ? 1 : 0), (bn += 2));
  const opaque = n - transparent;
  return {
    transparentPct: (transparent / n) * 100,
    semiPct: opaque ? (semi / opaque) * 100 : 0,
    bbox: maxX < 0 ? null : { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 },
    cornersOpaque,
    borderOpaquePct: (border / bn) * 100,
    inkColors: [...colors.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k]) => k),
  };
}

/** Set only the pHYs (resolution) chunk, keeping any colour profile chunks as they are. */
export function withDpi(buf: Uint8Array, dpi = 300): Uint8Array {
  const ppm = Math.round(dpi / 0.0254);
  const phys = new Uint8Array(9);
  const dv = new DataView(phys.buffer);
  dv.setUint32(0, ppm);
  dv.setUint32(4, ppm);
  phys[8] = 1;
  const chunks = parseChunks(buf).filter((c) => c.type !== "pHYs");
  chunks.splice(chunks.findIndex((c) => c.type === "IHDR") + 1, 0, { type: "pHYs", data: phys });
  return encodeChunks(chunks);
}
