// Procedural apparel-graphic engine. Produces original vector artwork (SVG) from a DesignConcept.
// Everything is drawn from primitives and the bundled OFL fonts — no third-party logos, characters or marks.
// Output is deterministic for a given concept (seeded), so every design version can be re-rendered exactly.
import type { ArtStyle, DesignConcept } from "../types";

export const VB_W = 1000;
export const VB_H = 1200;

export const FONTS = {
  block: "Inter Display", // Black 900
  italic: "Inter Display", // ExtraBold Italic
  serif: "DejaVu Serif",
  heritage: "Caladea",
  classic: "Liberation Serif",
  mono: "JetBrains Mono",
  sans: "Inter",
} as const;

// Approximate advance width per character (em) for uppercase text, used to fit lines to a width.
const ADV: Record<string, number> = { block: 0.7, italic: 0.68, serif: 0.74, heritage: 0.62, classic: 0.68, mono: 0.6, sans: 0.62 };

export const STYLE_INFO: Record<ArtStyle, { label: string; category: string; defaultMotif: string; placement: "front" | "back" | "chest" }> = {
  vintage_collegiate: { label: "Vintage collegiate", category: "Vintage collegiate", defaultMotif: "laurel", placement: "front" },
  racing: { label: "Racing / motorsport", category: "Automotive and motorsports", defaultMotif: "checker", placement: "back" },
  wildlife_badge: { label: "Wildlife badge", category: "Wildlife streetwear", defaultMotif: "mountains", placement: "front" },
  gym_block: { label: "Gym block type", category: "Gym and bodybuilding", defaultMotif: "barbell", placement: "back" },
  finance_type: { label: "Finance typography", category: "Entrepreneurship and finance", defaultMotif: "chart", placement: "front" },
  outdoor_heritage: { label: "Outdoor heritage", category: "Outdoor heritage", defaultMotif: "pines", placement: "back" },
  motivational_stack: { label: "Motivational stack", category: "Motivational graphics", defaultMotif: "bolt", placement: "back" },
  occupation_humor: { label: "Occupation humor", category: "Occupation-based humor", defaultMotif: "wrench", placement: "front" },
  pet_owner: { label: "Pet owner", category: "Pet owners", defaultMotif: "paw", placement: "front" },
  minimal_line: { label: "Minimal line", category: "Premium typography", defaultMotif: "wave", placement: "chest" },
  premium_type: { label: "Premium wordmark", category: "Premium typography", defaultMotif: "star", placement: "front" },
  retro_sunset: { label: "Retro sunset", category: "Seasonal collections", defaultMotif: "sunset", placement: "front" },
  comic_burst: { label: "Original comic burst", category: "Original anime-inspired artwork", defaultMotif: "burst", placement: "front" },
};

export const MOTIFS = ["laurel", "checker", "mountains", "barbell", "chart", "pines", "bolt", "wrench", "paw", "wave", "star", "sunset", "burst", "wheel", "flame", "coffee", "moon", "heart", "anchor", "eye"] as const;

// ───────────────────────────────────────────────────────────── helpers
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const up = (s?: string) => (s ?? "").toUpperCase();

function fit(text: string, font: keyof typeof ADV, maxW: number, maxSize: number, tracking = 0) {
  const n = Math.max(1, [...text].length);
  const perChar = ADV[font] + tracking;
  return Math.max(18, Math.min(maxSize, (maxW * 0.95) / (n * perChar)));
}

interface TextOpts {
  font: keyof typeof FONTS;
  size: number;
  fill: string;
  weight?: number;
  italic?: boolean;
  anchor?: "start" | "middle" | "end";
  tracking?: number; // em
  stroke?: string;
  strokeW?: number;
  extra?: string;
}
/** Small lines are kept out of the distress filter: worn texture on 30-unit type makes it illegible in print. */
const CRISP_BELOW = 56;
const crisp = (size: number) => (size < CRISP_BELOW ? ' data-crisp="1"' : "");
function text(x: number, y: number, s: string, o: TextOpts) {
  const weight = o.weight ?? (o.font === "block" ? 900 : o.font === "italic" ? 800 : 700);
  const style = o.italic || o.font === "italic" ? ' font-style="italic"' : "";
  const stroke = o.stroke ? ` stroke="${o.stroke}" stroke-width="${o.strokeW ?? 8}" stroke-linejoin="round" paint-order="stroke"` : "";
  const ls = o.tracking ? ` letter-spacing="${(o.tracking * o.size).toFixed(1)}"` : "";
  return `<text${crisp(o.size)} x="${x.toFixed(1)}" y="${y.toFixed(1)}" font-family="${FONTS[o.font]}" font-weight="${weight}"${style} font-size="${o.size.toFixed(1)}" fill="${o.fill}" text-anchor="${o.anchor ?? "middle"}"${ls}${stroke}${o.extra ?? ""}>${esc(s)}</text>`;
}
/** Text along a circular arc (top = convex up, bottom = reads left→right along the lower arc). */
function arcText(id: string, cx: number, cy: number, r: number, s: string, o: TextOpts, bottom = false) {
  const d = bottom
    ? `M ${cx - r} ${cy} A ${r} ${r} 0 0 0 ${cx + r} ${cy}`
    : `M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`;
  const weight = o.weight ?? (o.font === "block" ? 900 : 700);
  const ls = o.tracking ? ` letter-spacing="${(o.tracking * o.size).toFixed(1)}"` : "";
  const stroke = o.stroke ? ` stroke="${o.stroke}" stroke-width="${o.strokeW ?? 8}" paint-order="stroke"` : "";
  return `<path id="${id}" d="${d}" fill="none"/><text${crisp(o.size)} font-family="${FONTS[o.font]}" font-weight="${weight}" font-size="${o.size.toFixed(1)}" fill="${o.fill}"${ls}${stroke}><textPath href="#${id}" startOffset="50%" text-anchor="middle">${esc(s)}</textPath></text>`;
}

// ───────────────────────────────────────────────────────────── motifs (original geometric icons)
export function motif(key: string, cx: number, cy: number, size: number, c: string, c2: string, r: () => number): string {
  const s = size / 100; // icons are authored in a 100x100 box centered on 0,0
  const g = (body: string) => `<g transform="translate(${cx.toFixed(1)} ${cy.toFixed(1)}) scale(${s.toFixed(3)})">${body}</g>`;
  switch (key) {
    case "laurel": {
      let leaves = "";
      for (let i = 0; i < 7; i++) {
        const a = -100 + i * 22;
        const rad = (a * Math.PI) / 180;
        const x = Math.cos(rad) * 42, y = Math.sin(rad) * 42;
        leaves += `<ellipse cx="${(-x).toFixed(1)}" cy="${(-y).toFixed(1)}" rx="5" ry="11" transform="rotate(${-a + 90 + 25} ${(-x).toFixed(1)} ${(-y).toFixed(1)})" fill="${c}"/>`;
        leaves += `<ellipse cx="${x.toFixed(1)}" cy="${(-y).toFixed(1)}" rx="5" ry="11" transform="rotate(${a - 90 - 25} ${x.toFixed(1)} ${(-y).toFixed(1)})" fill="${c}"/>`;
      }
      return g(`<g transform="rotate(180)">${leaves}</g>`);
    }
    case "checker": {
      let sq = "";
      for (let y = 0; y < 4; y++) for (let x = 0; x < 10; x++) if ((x + y) % 2 === 0) sq += `<rect x="${-50 + x * 10}" y="${-20 + y * 10}" width="10" height="10" fill="${c}"/>`;
      return g(`<g transform="skewX(-12)">${sq}<rect x="-50" y="-20" width="100" height="40" fill="none" stroke="${c}" stroke-width="1.5"/></g>`);
    }
    case "mountains":
      return g(`<path d="M-50 30 L-18 -22 L-4 -2 L12 -34 L50 30 Z" fill="${c}"/><path d="M12 -34 L20 -21 L14 -18 L9 -24 L4 -17 Z M-18 -22 L-12 -12 L-17 -10 L-21 -16 Z" fill="${c2}"/><circle cx="30" cy="-34" r="8" fill="${c2}"/>`);
    case "pines": {
      const tree = (x: number, h: number) => `<path d="M${x} ${30 - h} L${x - h * 0.32} ${30} L${x + h * 0.32} ${30} Z" fill="${c}"/><rect x="${x - 2}" y="28" width="4" height="8" fill="${c}"/>`;
      return g(tree(-30, 46) + tree(-8, 66) + tree(16, 54) + tree(36, 40) + `<rect x="-50" y="34" width="100" height="4" fill="${c2}"/>`);
    }
    case "barbell":
      return g(`<rect x="-48" y="-3" width="96" height="6" rx="2" fill="${c}"/><rect x="-40" y="-20" width="9" height="40" rx="2" fill="${c}"/><rect x="-30" y="-15" width="7" height="30" rx="2" fill="${c2}"/><rect x="31" y="-20" width="9" height="40" rx="2" fill="${c}"/><rect x="23" y="-15" width="7" height="30" rx="2" fill="${c2}"/>`);
    case "chart":
      return g(`<polyline points="-48,30 -26,10 -10,18 10,-6 26,2 44,-30" fill="none" stroke="${c}" stroke-width="7" stroke-linejoin="round" stroke-linecap="round"/><path d="M44 -30 L28 -28 L42 -14 Z" fill="${c}"/><line x1="-48" y1="38" x2="48" y2="38" stroke="${c2}" stroke-width="3"/>`);
    case "bolt":
      return g(`<path d="M8 -50 L-26 6 L-4 6 L-12 50 L26 -8 L4 -8 Z" fill="${c}" stroke="${c2}" stroke-width="3" stroke-linejoin="round"/>`);
    case "wrench":
      return g(`<path d="M-40 34 L10 -16 A18 18 0 1 1 22 -4 L-28 46 A8 8 0 0 1 -40 34 Z" fill="${c}"/><circle cx="24" cy="-22" r="7" fill="${c2}"/>`);
    case "paw":
      return g(`<ellipse cx="0" cy="16" rx="24" ry="20" fill="${c}"/><ellipse cx="-28" cy="-10" rx="9" ry="12" fill="${c}"/><ellipse cx="-10" cy="-28" rx="9" ry="12" fill="${c}"/><ellipse cx="10" cy="-28" rx="9" ry="12" fill="${c}"/><ellipse cx="28" cy="-10" rx="9" ry="12" fill="${c}"/>`);
    case "wave":
      return g(`<path d="M-50 10 C-35 -10 -20 -10 -10 6 C0 22 14 22 24 4 C32 -10 44 -12 50 -4" fill="none" stroke="${c}" stroke-width="6" stroke-linecap="round"/><path d="M-50 26 C-35 6 -20 6 -10 22 C0 38 14 38 24 20 C32 6 44 4 50 12" fill="none" stroke="${c2}" stroke-width="4" stroke-linecap="round"/>`);
    case "star": {
      const pts = Array.from({ length: 10 }, (_, i) => {
        const rr = i % 2 ? 20 : 48;
        const a = (Math.PI / 5) * i - Math.PI / 2;
        return `${(Math.cos(a) * rr).toFixed(1)},${(Math.sin(a) * rr).toFixed(1)}`;
      }).join(" ");
      return g(`<polygon points="${pts}" fill="${c}"/>`);
    }
    case "sunset": {
      const id = `sc${Math.floor(r() * 1e9)}`;
      let bands = "";
      for (let i = 0; i < 6; i++) bands += `<rect x="-50" y="${-50 + i * 17}" width="100" height="${13 - i * 1.6}" fill="${c}"/>`;
      return g(`<clipPath id="${id}"><circle r="48"/></clipPath><g clip-path="url(#${id})">${bands}</g><rect x="-50" y="44" width="100" height="5" fill="${c2}"/>`);
    }
    case "burst": {
      const n = 14;
      const pts = Array.from({ length: n * 2 }, (_, i) => {
        const rr = i % 2 ? 30 + r() * 6 : 50;
        const a = (Math.PI / n) * i;
        return `${(Math.cos(a) * rr).toFixed(1)},${(Math.sin(a) * rr).toFixed(1)}`;
      }).join(" ");
      return g(`<polygon points="${pts}" fill="${c}" stroke="${c2}" stroke-width="3" stroke-linejoin="round"/>`);
    }
    case "wheel": {
      let spokes = "";
      for (let i = 0; i < 6; i++) spokes += `<line x1="0" y1="0" x2="${(Math.cos((i * Math.PI) / 3) * 30).toFixed(1)}" y2="${(Math.sin((i * Math.PI) / 3) * 30).toFixed(1)}" stroke="${c}" stroke-width="6"/>`;
      return g(`<circle r="46" fill="none" stroke="${c}" stroke-width="10"/><circle r="34" fill="none" stroke="${c2}" stroke-width="3"/>${spokes}<circle r="9" fill="${c2}"/>`);
    }
    case "flame":
      return g(`<path d="M0 50 C-34 50 -40 18 -24 -6 C-18 8 -10 10 -8 2 C-14 -20 0 -40 8 -50 C10 -28 40 -14 34 18 C30 40 16 50 0 50 Z" fill="${c}"/><path d="M0 46 C-14 46 -18 30 -8 16 C-4 24 4 22 2 12 C14 20 18 34 12 40 C8 44 4 46 0 46 Z" fill="${c2}"/>`);
    case "coffee":
      return g(`<path d="M-34 -10 L30 -10 L24 40 L-28 40 Z" fill="${c}"/><path d="M30 0 C48 0 48 26 26 26" fill="none" stroke="${c}" stroke-width="7"/><path d="M-14 -22 C-20 -30 -8 -36 -14 -46 M4 -22 C-2 -30 10 -36 4 -46" fill="none" stroke="${c2}" stroke-width="4" stroke-linecap="round"/>`);
    case "moon":
      return g(`<path d="M10 -46 A46 46 0 1 0 46 10 A36 36 0 1 1 10 -46 Z" fill="${c}"/><circle cx="30" cy="-30" r="3" fill="${c2}"/><circle cx="40" cy="-12" r="2" fill="${c2}"/>`);
    case "heart":
      return g(`<path d="M0 40 C-50 6 -44 -38 -14 -38 C-4 -38 0 -30 0 -24 C0 -30 4 -38 14 -38 C44 -38 50 6 0 40 Z" fill="${c}"/>`);
    case "anchor":
      return g(`<circle cx="0" cy="-36" r="8" fill="none" stroke="${c}" stroke-width="6"/><line x1="0" y1="-28" x2="0" y2="42" stroke="${c}" stroke-width="7"/><line x1="-20" y1="-14" x2="20" y2="-14" stroke="${c}" stroke-width="6"/><path d="M-38 16 C-34 40 -12 44 0 44 C12 44 34 40 38 16" fill="none" stroke="${c}" stroke-width="7"/>`);
    case "eye":
      return g(`<path d="M-50 0 C-24 -34 24 -34 50 0 C24 34 -24 34 -50 0 Z" fill="none" stroke="${c}" stroke-width="6"/><circle r="16" fill="${c}"/><circle r="6" cx="5" cy="-5" fill="${c2}"/>`);
    default:
      return g(`<circle r="40" fill="${c}"/>`);
  }
}

function distressDefs(seed: number, amount: number) {
  // Fractal-noise knock-out mask: pixels whose noise value falls below a threshold lose their ink.
  // A steep slope keeps edges crisp (print-friendly, no soft halos); amount 0..1 sets how much ink is removed.
  const k = 14;
  const t = 0.3 + amount * 0.16; // ~5% knock-out at 0.1, ~30% at 1.0
  return `<filter id="distress" filterUnits="userSpaceOnUse" x="0" y="0" width="${VB_W}" height="${VB_H}"><feTurbulence type="fractalNoise" baseFrequency="${(0.05 + amount * 0.03).toFixed(3)}" numOctaves="4" seed="${seed % 1000}" result="n"/><feColorMatrix in="n" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  ${k} 0 0 0 ${(-k * t).toFixed(2)}" result="m"/><feComposite in="SourceGraphic" in2="m" operator="in"/></filter>`;
}

// ───────────────────────────────────────────────────────────── layouts
type Layout = (c: DesignConcept, ink: string[], r: () => number) => string;

const L: Record<ArtStyle, Layout> = {
  vintage_collegiate: (c, ink, r) => {
    const head = up(c.headline);
    const year = c.year ?? String(1950 + Math.floor(r() * 60));
    return [
      motif(c.motif ?? "laurel", 500, 700, 560, ink[1], ink[0], r),
      arcText("arc1", 500, 640, 360, head, { font: "serif", size: fit(head, "serif", 760, 120, 0.08), fill: ink[0], tracking: 0.08, stroke: ink[1], strokeW: 10 }),
      text(500, 790, year, { font: "serif", size: Math.min(300, fit(year, "serif", 600, 300)), fill: ink[0], stroke: ink[2] ?? ink[1], strokeW: 12 }),
      text(500, 900, up(c.subline ?? "Athletic Department"), { font: "serif", size: fit(up(c.subline ?? "Athletic Department"), "serif", 720, 64, 0.12), fill: ink[0], tracking: 0.12 }),
      `<rect x="250" y="930" width="500" height="6" fill="${ink[1]}"/>`,
      text(500, 990, up(c.tagline ?? "Property of the Varsity"), { font: "heritage", size: 40, fill: ink[1], tracking: 0.2 }),
    ].join("");
  },
  racing: (c, ink, r) => {
    const head = up(c.headline);
    const num = c.year ?? String(10 + Math.floor(r() * 89));
    let lines = "";
    for (let i = 0; i < 5; i++) lines += `<rect x="${90 + i * 18}" y="${520 + i * 22}" width="${220 - i * 30}" height="10" fill="${ink[1]}" transform="skewX(-20)"/>`;
    return [
      motif("checker", 500, 300, 640, ink[0], ink[1], r),
      text(500, 560, head, { font: "italic", size: fit(head, "italic", 860, 170), fill: ink[0], stroke: ink[2] ?? ink[1], strokeW: 12 }),
      lines,
      `<g transform="translate(760 720)"><circle r="105" fill="${ink[1]}"/><circle r="88" fill="none" stroke="${ink[0]}" stroke-width="8"/></g>`,
      text(760, 760, num, { font: "italic", size: 120, fill: ink[0] }),
      text(400, 740, up(c.subline ?? "Grand Circuit Team"), { font: "italic", size: fit(up(c.subline ?? "Grand Circuit Team"), "italic", 560, 62, 0.04), fill: ink[0], tracking: 0.04 }),
      text(400, 810, up(c.tagline ?? "Speed · Endurance · Precision"), { font: "sans", size: 32, fill: ink[1], tracking: 0.18, weight: 600 }),
      motif("wheel", 500, 960, 200, ink[0], ink[1], r),
    ].join("");
  },
  wildlife_badge: (c, ink, r) => {
    const head = up(c.headline);
    return [
      `<circle cx="500" cy="560" r="400" fill="none" stroke="${ink[0]}" stroke-width="22"/><circle cx="500" cy="560" r="368" fill="none" stroke="${ink[1]}" stroke-width="6"/>`,
      `<clipPath id="cb"><circle cx="500" cy="560" r="300"/></clipPath><g clip-path="url(#cb)">${motif("moon", 650, 400, 90, ink[0], ink[1], r)}${motif(c.motif ?? "mountains", 470, 560, 470, ink[0], ink[1], r)}<rect x="180" y="700" width="640" height="200" fill="${ink[1]}"/>${motif("pines", 500, 660, 420, ink[0], ink[1], r)}</g>`,
      arcText("wt", 500, 560, 335, head, { font: "block", size: fit(head, "block", 640, 88, 0.12), fill: ink[0], tracking: 0.12 }),
      arcText("wb", 500, 560, 335, up(c.subline ?? "Wild & Free"), { font: "heritage", size: 52, fill: ink[0], tracking: 0.25 }, true),
      text(500, 1080, up(c.tagline ?? "Untamed Territory"), { font: "block", size: fit(up(c.tagline ?? "Untamed Territory"), "block", 760, 70, 0.1), fill: ink[0], tracking: 0.1 }),
    ].join("");
  },
  gym_block: (c, ink, r) => {
    const words = up(c.headline).split(/\s+/).filter(Boolean).slice(0, 3);
    let y = 320;
    const out: string[] = [motif(c.motif ?? "barbell", 500, 170, 420, ink[1], ink[0], r)];
    words.forEach((w, i) => {
      const size = fit(w, "block", 900, 300);
      y += size * 0.86;
      out.push(text(500, y, w, { font: "block", size, fill: i % 2 ? "none" : ink[0], stroke: i % 2 ? ink[0] : undefined, strokeW: i % 2 ? 10 : undefined }));
      y += 18;
    });
    out.push(`<rect x="80" y="${y + 20}" width="840" height="14" fill="${ink[1]}"/>`);
    out.push(text(500, y + 110, up(c.subline ?? "No Days Off"), { font: "italic", size: fit(up(c.subline ?? "No Days Off"), "italic", 800, 90), fill: ink[1] }));
    out.push(text(500, y + 180, up(c.tagline ?? "Strength Club · Est. " + (c.year ?? "2026")), { font: "sans", size: 34, fill: ink[0], tracking: 0.3, weight: 600 }));
    return out.join("");
  },
  finance_type: (c, ink, r) => {
    const head = up(c.headline);
    const words = head.split(/\s+/);
    const half = Math.ceil(words.length / 2);
    const l1 = words.slice(0, half).join(" "), l2 = words.slice(half).join(" ");
    return [
      motif(c.motif ?? "chart", 500, 330, 420, ink[1], ink[0], r),
      text(500, 640, l1, { font: "mono", size: fit(l1, "mono", 860, 150), fill: ink[0], weight: 800 }),
      l2 ? text(500, 790, l2, { font: "mono", size: fit(l2, "mono", 860, 150), fill: ink[0], weight: 800 }) : "",
      `<rect x="140" y="840" width="720" height="4" fill="${ink[1]}"/>`,
      text(500, 910, up(c.subline ?? "Long-term thinking"), { font: "mono", size: 46, fill: ink[1], tracking: 0.08, weight: 800 }),
      text(500, 975, c.tagline ?? "+12.4% · YTD · Built daily", { font: "mono", size: 30, fill: ink[0], tracking: 0.06, weight: 800 }),
    ].join("");
  },
  outdoor_heritage: (c, ink, r) => {
    const head = up(c.headline);
    let rays = "";
    for (let i = 0; i < 13; i++) {
      const a = Math.PI + (i * Math.PI) / 12;
      rays += `<line x1="${500 + Math.cos(a) * 150}" y1="${560 + Math.sin(a) * 150}" x2="${500 + Math.cos(a) * 300}" y2="${560 + Math.sin(a) * 300}" stroke="${ink[1]}" stroke-width="10"/>`;
    }
    return [
      `<rect x="110" y="140" width="780" height="900" rx="80" fill="none" stroke="${ink[0]}" stroke-width="20"/><rect x="140" y="170" width="720" height="840" rx="60" fill="none" stroke="${ink[1]}" stroke-width="5"/>`,
      `<clipPath id="hb"><rect x="150" y="180" width="700" height="440"/></clipPath><g clip-path="url(#hb)">${rays}<circle cx="500" cy="560" r="120" fill="${ink[1]}"/>${motif(c.motif ?? "pines", 500, 560, 700, ink[0], ink[1], r)}</g>`,
      `<rect x="150" y="640" width="700" height="10" fill="${ink[0]}"/>`,
      text(500, 790, head, { font: "heritage", size: fit(head, "heritage", 680, 150, 0.04), fill: ink[0], tracking: 0.04 }),
      text(500, 870, up(c.subline ?? "Trail Supply Co."), { font: "heritage", size: fit(up(c.subline ?? "Trail Supply Co."), "heritage", 620, 64, 0.2), fill: ink[1], tracking: 0.2 }),
      text(500, 960, up(c.tagline ?? `Est. ${c.year ?? "1972"} · Outfitters`), { font: "sans", size: 32, fill: ink[0], tracking: 0.3, weight: 600 }),
    ].join("");
  },
  motivational_stack: (c, ink, r) => {
    const words = up(c.headline).split(/\s+/).filter(Boolean).slice(0, 5);
    const out: string[] = [];
    const lineH = Math.min(220, 900 / Math.max(words.length, 1));
    let y = 180;
    words.forEach((w, i) => {
      const size = Math.min(lineH * 1.05, fit(w, "block", 880, 260));
      y += size * 0.82 + 14;
      out.push(text(500, y, w, { font: "block", size, fill: i === words.length - 1 ? ink[1] : i % 2 ? "none" : ink[0], stroke: i % 2 && i !== words.length - 1 ? ink[0] : undefined, strokeW: 9 }));
    });
    out.push(motif(c.motif ?? "bolt", 500, Math.min(1080, y + 110), 150, ink[1], ink[0], r));
    if (c.subline) out.push(text(500, 120, up(c.subline), { font: "sans", size: 36, fill: ink[0], tracking: 0.35, weight: 600 }));
    return out.join("");
  },
  occupation_humor: (c, ink, r) => {
    const head = up(c.headline);
    const sub = c.subline ?? "Because miracles take a little longer";
    return [
      `<circle cx="500" cy="380" r="230" fill="${ink[1]}"/>`,
      motif(c.motif ?? "wrench", 500, 380, 300, ink[0], ink[2] ?? ink[1], r),
      text(500, 740, head, { font: "block", size: fit(head, "block", 880, 150), fill: ink[0] }),
      text(500, 830, up(sub), { font: "italic", size: fit(up(sub), "italic", 860, 60), fill: ink[1] }),
      text(500, 920, up(c.tagline ?? "Certified · Overworked · Underpaid"), { font: "sans", size: 30, fill: ink[0], tracking: 0.2, weight: 600 }),
    ].join("");
  },
  pet_owner: (c, ink, r) => {
    const head = up(c.headline);
    return [
      motif("heart", 500, 380, 420, ink[1], ink[0], r),
      motif(c.motif ?? "paw", 500, 380, 210, ink[0], ink[1], r),
      text(500, 760, head, { font: "block", size: fit(head, "block", 860, 170), fill: ink[0] }),
      text(500, 850, c.subline ?? "Professional Treat Dispenser", { font: "heritage", size: fit(c.subline ?? "Professional Treat Dispenser", "heritage", 800, 64), fill: ink[1], weight: 700 }),
      text(500, 930, up(c.tagline ?? "Est. " + (c.year ?? "2026")), { font: "sans", size: 32, fill: ink[0], tracking: 0.35, weight: 600 }),
    ].join("");
  },
  minimal_line: (c, ink, r) => {
    const head = (c.headline ?? "").toLowerCase();
    return [
      motif(c.motif ?? "wave", 500, 440, 360, ink[0], ink[1], r),
      text(500, 720, head, { font: "sans", size: fit(head, "sans", 760, 110), fill: ink[0], weight: 600, tracking: 0.02 }),
      text(500, 800, up(c.subline ?? "Slow mornings club"), { font: "sans", size: 34, fill: ink[1], tracking: 0.4, weight: 600 }),
    ].join("");
  },
  premium_type: (c, ink, r) => {
    const head = up(c.headline);
    return [
      motif(c.motif ?? "star", 500, 330, 90, ink[1], ink[0], r),
      `<line x1="160" y1="420" x2="840" y2="420" stroke="${ink[0]}" stroke-width="3"/>`,
      text(500, 610, head, { font: "classic", size: fit(head, "classic", 820, 190, 0.06), fill: ink[0], tracking: 0.06 }),
      `<line x1="160" y1="680" x2="840" y2="680" stroke="${ink[0]}" stroke-width="3"/>`,
      text(500, 760, up(c.subline ?? "Atelier Edition"), { font: "classic", size: 54, fill: ink[1], tracking: 0.3 }),
      text(500, 840, up(c.tagline ?? `No. ${c.year ?? "001"} — Limited`), { font: "sans", size: 28, fill: ink[0], tracking: 0.4, weight: 600 }),
    ].join("");
  },
  retro_sunset: (c, ink, r) => {
    const head = up(c.headline);
    let stripes = "";
    for (let i = 0; i < 6; i++) stripes += `<rect x="200" y="${470 + i * 34}" width="600" height="${6 + i * 4}" fill="#000"/>`;
    return [
      `<mask id="sun"><rect width="${VB_W}" height="${VB_H}" fill="#fff"/>${stripes}</mask>`,
      `<circle cx="500" cy="480" r="290" fill="${ink[1]}" mask="url(#sun)"/>`,
      `<path d="M110 690 L330 470 L430 570 L560 410 L890 690 Z" fill="${ink[0]}"/>`,
      `<rect x="110" y="690" width="780" height="14" fill="${ink[0]}"/>`,
      text(500, 870, head, { font: "italic", size: fit(head, "italic", 860, 160), fill: ink[0], stroke: ink[2] ?? ink[1], strokeW: 10 }),
      text(500, 960, up(c.subline ?? "Endless Summer"), { font: "italic", size: fit(up(c.subline ?? "Endless Summer"), "italic", 760, 64, 0.1), fill: ink[1], tracking: 0.1 }),
      text(500, 1030, up(c.tagline ?? `Since ${c.year ?? "1986"}`), { font: "sans", size: 32, fill: ink[0], tracking: 0.4, weight: 600 }),
    ].join("");
  },
  comic_burst: (c, ink, r) => {
    const head = up(c.headline);
    const dots = `<pattern id="dots" width="22" height="22" patternUnits="userSpaceOnUse"><circle cx="11" cy="11" r="6" fill="${ink[2] ?? ink[0]}"/></pattern>`;
    return [
      `<defs>${dots}</defs>`,
      motif("burst", 500, 520, 880, ink[1], ink[0], r),
      `<circle cx="500" cy="520" r="250" fill="url(#dots)" opacity="0.9"/>`,
      `<g transform="rotate(-6 500 520)">${text(500, 560, head, { font: "block", size: fit(head, "block", 760, 190), fill: ink[0], stroke: ink[2] ?? "#111111", strokeW: 18 })}</g>`,
      text(500, 1000, up(c.subline ?? "Issue #1 · Original Series"), { font: "italic", size: fit(up(c.subline ?? "Issue #1 · Original Series"), "italic", 820, 64), fill: ink[0], stroke: ink[2] ?? "#111111", strokeW: 6 }),
    ].join("");
  },
};

/** Engine output as a group in the 1000x1200 design space: { defs, body } for embedding in other SVGs. */
export function renderParts(concept: DesignConcept): { defs: string; body: string } {
  const r = rng(concept.seed);
  const ink = concept.palette.length >= 2 ? concept.palette : [concept.palette[0] ?? "#F2E8D5", "#C8553D", "#1B1B1B"];
  const body = (L[concept.style] ?? L.premium_type)(concept, ink, r);
  const distress = concept.distress > 0.02;
  if (!distress) return { defs: "", body: `<g>${body}</g>` };
  const crispText: string[] = [];
  const worn = body.replace(/<text data-crisp="1"[\s\S]*?<\/text>/g, (m) => (crispText.push(m), ""));
  return { defs: distressDefs(concept.seed, concept.distress), body: `<g filter="url(#distress)">${worn}</g><g>${crispText.join("")}</g>` };
}

/** Build the SVG for a concept at the given output pixel size (aspect follows the print area). */
export function renderSvg(concept: DesignConcept, outW = 4500, outH = 5400): string {
  const { defs, body } = renderParts(concept);
  // viewBox keeps the 5:6 design space; meet-fit centers it inside other print-area aspect ratios.
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${outW}" height="${outH}" viewBox="0 0 ${VB_W} ${VB_H}" preserveAspectRatio="xMidYMid meet"><defs>${defs}</defs>${body}</svg>`;
}
