// Vector flat-lay garment mockups. The artwork is placed at its real print-area scale on a garment drawn at
// ~25 units per inch, so print size and placement are represented honestly. These are labelled
// "vector flat mockups" in the UI — they are not photographs. Photo/lifestyle imagery comes from an
// authorized generator (Higgsfield) or the supplier and is imported as separate assets.
import type { DesignConcept, GarmentType, Placement, PrintArea } from "../types";
import { renderParts, VB_H, VB_W } from "./engine";

const UNITS_PER_IN = 25;
const VIEW_W = 1000;
const VIEW_H = 1100;

function luminance(hex: string) {
  const h = hex.replace("#", "");
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrastRatio(a: string, b: string) {
  const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}

function teePath(type: GarmentType, side: "front" | "back") {
  const wide = type === "oversized_tee" ? 40 : 0; // dropped shoulders, boxier body
  const neck = side === "front" ? "C 425 175, 575 175, 615 112" : "C 440 135, 560 135, 615 112";
  return `M 385 112 ${neck} L ${770 + wide} ${152} L ${945 + wide} ${300 + wide / 2} L ${868 + wide} ${430 + wide} L ${790 + wide} ${380 + wide / 2} L ${800 + wide} 1030 Q 500 1052 ${200 - wide} 1030 L ${210 - wide} ${380 + wide / 2} L ${132 - wide} ${430 + wide} L ${55 - wide} ${300 + wide / 2} L ${230 - wide} 152 Z`;
}

/** Where the print area sits on the garment, in mockup units. */
export function printBox(area: PrintArea, side: "front" | "back") {
  const w = area.widthIn * UNITS_PER_IN;
  const h = area.heightIn * UNITS_PER_IN;
  if (area.placement === "chest") return { x: 610 - w / 2, y: 255, w, h }; // wearer's left chest (viewer's right)
  return { x: 500 - w / 2, y: side === "front" ? 225 : 195, w, h }; // ~3" below the collar
}

export interface MockupArt {
  concept?: DesignConcept; // procedural artwork is embedded as vectors (sharp at any size)
  pngDataUri?: string; // imported artwork is embedded as a bitmap
}

function artElement(art: MockupArt, box: { x: number; y: number; w: number; h: number }) {
  if (art.concept) {
    // fit the 1000x1200 design space into the print box (centered horizontally, top aligned)
    const s = Math.min(box.w / VB_W, box.h / VB_H);
    const ox = box.x + (box.w - VB_W * s) / 2;
    const { defs, body } = renderParts(art.concept);
    return `<defs>${defs}</defs><g transform="translate(${ox.toFixed(2)} ${box.y.toFixed(2)}) scale(${s.toFixed(5)})">${body}</g>`;
  }
  if (art.pngDataUri) return `<image href="${art.pngDataUri}" x="${box.x}" y="${box.y}" width="${box.w}" height="${box.h}" preserveAspectRatio="xMidYMin meet"/>`;
  return "";
}

export function garmentMockupSvg(opts: {
  art: MockupArt;
  garmentHex: string;
  garmentType: GarmentType;
  side: "front" | "back";
  area: PrintArea;
  background?: string; // e.g. "#ffffff" for marketplace white-background images
  outPx?: number;
  closeup?: boolean;
}) {
  const { garmentHex, side } = opts;
  const dark = luminance(garmentHex) < 0.18;
  const path = teePath(opts.garmentType, side);
  const box = printBox(opts.area, side);
  const shade = dark ? "#ffffff" : "#000000";
  const vb = opts.closeup ? `${box.x - 40} ${box.y - 40} ${box.w + 80} ${box.w + 80}` : `0 0 ${VIEW_W} ${VIEW_H}`;
  const outW = opts.outPx ?? 1400;
  const outH = opts.closeup ? outW : Math.round((outW * VIEW_H) / VIEW_W);
  const bg = opts.background ?? "#F4F4F2";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${outW}" height="${outH}" viewBox="${vb}">
<defs>
  <clipPath id="tee"><path d="${path}"/></clipPath>
  <linearGradient id="light" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${shade}" stop-opacity="${dark ? 0.08 : 0.0}"/><stop offset="1" stop-color="#000" stop-opacity="${dark ? 0.0 : 0.07}"/></linearGradient>
  <filter id="soft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="14"/></filter>
</defs>
<rect x="-2000" y="-2000" width="6000" height="6000" fill="${bg}"/>
<path d="${path}" transform="translate(4 9)" fill="#000" opacity="0.07"/>
<path d="${path}" fill="${garmentHex}"/>
${side === "front" ? `<path d="M 385 112 C 440 135, 560 135, 615 112 C 575 175, 425 175, 385 112 Z" fill="#000" opacity="0.28"/>` : ""}
<g clip-path="url(#tee)">
  ${artElement(opts.art, box)}
  <rect x="0" y="0" width="${VIEW_W}" height="${VIEW_H}" fill="url(#light)"/>
  <path d="M 300 300 C 360 600, 330 820, 360 1040" stroke="${shade}" stroke-opacity="0.05" stroke-width="30" fill="none" filter="url(#soft)"/>
  <path d="M 690 320 C 650 560, 690 800, 650 1040" stroke="${shade}" stroke-opacity="0.05" stroke-width="30" fill="none" filter="url(#soft)"/>
</g>
<path d="${side === "front" ? "M 385 112 C 425 175, 575 175, 615 112" : "M 385 112 C 440 135, 560 135, 615 112"}" fill="none" stroke="${shade}" stroke-opacity="0.18" stroke-width="10"/>
<path d="${path}" fill="none" stroke="#000" stroke-opacity="0.18" stroke-width="2"/>
</svg>`;
}

export const ARTWORK_VIEWBOX = { w: VB_W, h: VB_H };
export const placementLabel = (p: Placement) => ({ front: "Front", back: "Back", chest: "Left chest" })[p];
