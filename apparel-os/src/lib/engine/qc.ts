// Print-quality control scoring. Inputs come from real measurements of the PNG (png.ts) — never assumed.
import type { DesignConcept, PrintArea, QcCheck, QcReport } from "../types";
import type { AlphaStats, PngInfo } from "../png";
import type { IpResult } from "./ip";
import { contrastRatio } from "../art/mockup";

export interface QcInput {
  info: PngInfo;
  alpha: AlphaStats;
  area: PrintArea;
  concept?: DesignConcept;
  garmentHex: string;
  ip: IpResult;
  duplicateOf?: string; // design id with identical artwork hash or identical headline+style
  spelling?: { ok: boolean; issues: string[]; method: "ai" | "rules" };
}

export function textLines(c?: DesignConcept) {
  return c ? [c.headline, c.subline, c.tagline, c.year].filter((s): s is string => !!s && s.trim().length > 0) : [];
}

/** Rule-based spelling hygiene (used when AI proofreading is unavailable). */
export function ruleSpelling(lines: string[]): { ok: boolean; issues: string[]; method: "rules" } {
  const issues: string[] = [];
  for (const l of lines) {
    if (/(\b\w+\b)\s+\1\b/i.test(l)) issues.push(`Repeated word in "${l}"`);
    if (/([a-z])\1\1/i.test(l.replace(/[0-9]/g, ""))) issues.push(`Triple letter in "${l}"`);
    if (/[^\p{L}\p{N}\s&'’.,!?#+\-·:%/$]/u.test(l)) issues.push(`Unusual character in "${l}"`);
    if (l.length > 34) issues.push(`Line longer than 34 characters may be illegible: "${l}"`);
  }
  return { ok: issues.length === 0, issues, method: "rules" };
}

export function runQc(i: QcInput): QcReport {
  const { info, alpha, area } = i;
  const needW = Math.round(area.widthIn * area.dpi);
  const needH = Math.round(area.heightIn * area.dpi);
  const checks: QcCheck[] = [];
  const add = (id: string, label: string, passed: boolean, mandatory: boolean, detail: string) => checks.push({ id, label, passed, mandatory, detail });

  add("resolution", "Resolution", info.width >= needW * 0.98 && info.height >= needH * 0.98, true, `${info.width}×${info.height}px; print area needs ${needW}×${needH}px (${area.widthIn}×${area.heightIn} in @ ${area.dpi} DPI)`);
  add("dpi", "DPI metadata", info.dpi !== null && info.dpi >= 300, true, info.dpi ? `${info.dpi} DPI declared` : "No pHYs resolution chunk");
  add("transparency", "Transparent background", info.hasAlpha && alpha.transparentPct > 5 && alpha.cornersOpaque === 0, true, `${alpha.transparentPct.toFixed(1)}% transparent; ${alpha.cornersOpaque} opaque corners`);
  add("edges", "Clean edges (no background left in)", alpha.borderOpaquePct < 1, true, `${alpha.borderOpaquePct.toFixed(2)}% of the outer frame has ink`);
  add("halo", "Crisp alpha (no soft halos)", alpha.semiPct < 30, false, `${alpha.semiPct.toFixed(1)}% of inked pixels are semi-transparent`);
  add("srgb", "sRGB colour profile", info.srgb || info.iccProfile, false, info.srgb ? "sRGB chunk present" : info.iccProfile ? "Embedded ICC profile (verify it is sRGB)" : "No colour space declared");
  const fill = alpha.bbox ? (alpha.bbox.w * alpha.bbox.h) / (info.width * info.height) : 0;
  add("composition", "Composition fills the print area", fill > 0.12 && fill <= 1, false, `Artwork covers ${(fill * 100).toFixed(0)}% of the canvas`);
  const ratios = alpha.inkColors.map((c) => contrastRatio(c, i.garmentHex));
  const visible = ratios.filter((r) => r >= 1.6).length;
  add("contrast", "Garment contrast", ratios.length > 0 && visible / ratios.length >= 0.5, ratios.length > 0 && visible === 0, `${visible}/${ratios.length} dominant inks have ≥1.6:1 contrast on ${i.garmentHex}`);
  const lines = textLines(i.concept);
  const sp = i.spelling ?? ruleSpelling(lines);
  add("spelling", "Spelling & text", sp.ok, false, sp.ok ? `${lines.length} text line(s) checked (${sp.method})` : sp.issues.join("; "));
  add("typography", "Typography legibility", lines.every((l) => l.length <= 34), false, lines.length ? `Longest line ${Math.max(...lines.map((l) => l.length))} chars` : "No text");
  add("print", "Print compatibility", info.bitDepth === 8 && (info.colorType === 6 || info.colorType === 4), true, `${info.bitDepth}-bit, colour type ${info.colorType} (RGBA required)`);
  add("duplicate", "Not a duplicate", !i.duplicateOf, false, i.duplicateOf ? `Matches design ${i.duplicateOf}` : "No matching artwork hash or headline/style");
  add("ip", "IP screen", i.ip.status !== "flagged", true, i.ip.status === "clear" ? i.ip.note : `${i.ip.status}: ${i.ip.hits.join(", ")}`);

  const weight: Record<string, number> = { resolution: 16, dpi: 8, transparency: 12, edges: 10, halo: 6, srgb: 4, composition: 8, contrast: 10, spelling: 8, typography: 4, print: 6, duplicate: 4, ip: 14 };
  const total = checks.reduce((acc, c) => acc + weight[c.id], 0);
  let score = (100 * checks.reduce((acc, c) => acc + (c.passed ? weight[c.id] : 0), 0)) / total;
  if (i.ip.status === "review") score -= 6;
  const passed = checks.every((c) => !c.mandatory || c.passed);
  return {
    score: Math.max(0, Math.min(100, Math.round(score))),
    passed,
    checks,
    ip: i.ip,
    inspectedAt: new Date().toISOString(),
    width: info.width,
    height: info.height,
    dpi: info.dpi,
    transparentPct: +alpha.transparentPct.toFixed(1),
    printInches: { w: +(info.width / (info.dpi ?? 300)).toFixed(2), h: +(info.height / (info.dpi ?? 300)).toFixed(2) },
  };
}
