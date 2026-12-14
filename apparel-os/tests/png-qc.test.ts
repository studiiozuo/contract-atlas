import { describe, expect, it } from "vitest";
import { renderSvg } from "@/lib/art/engine";
import { rasterize } from "@/lib/art/render";
import { alphaStats, decodeRgba, isPng, pngInfo, withPrintMetadata } from "@/lib/png";
import { runQc } from "@/lib/engine/qc";
import { screenText } from "@/lib/engine/ip";
import { generateConcepts } from "@/lib/engine/concepts";

describe("artwork pipeline", () => {
  const [concept] = generateConcepts({ category: "Vintage collegiate", count: 1, seed: 1234 });
  // Small render for speed; the production path renders the garment's full print area (e.g. 4500×5400).
  const png = withPrintMetadata(rasterize(renderSvg(concept, 900, 1080), { transparent: true }), 300);

  it("writes a valid RGBA PNG with 300 DPI and sRGB", () => {
    expect(isPng(png)).toBe(true);
    const info = pngInfo(png);
    expect(info.width).toBe(900);
    expect(info.height).toBe(1080);
    expect(info.dpi).toBe(300);
    expect(info.srgb).toBe(true);
    expect(info.hasAlpha).toBe(true);
  });

  it("has a transparent background with clean edges", () => {
    const { width, height, rgba } = decodeRgba(png);
    const a = alphaStats(rgba, width, height);
    expect(a.transparentPct).toBeGreaterThan(5);
    expect(a.cornersOpaque).toBe(0);
    expect(a.borderOpaquePct).toBeLessThan(1);
  });

  it("passes QC for a matching print area and fails resolution for a larger one", () => {
    const { width, height, rgba } = decodeRgba(png);
    const input = { info: pngInfo(png), alpha: alphaStats(rgba, width, height), concept, garmentHex: concept.targetGarmentColor, ip: screenText(concept.headline) };
    const ok = runQc({ ...input, area: { placement: "front", widthIn: 3, heightIn: 3.6, dpi: 300 } });
    expect(ok.checks.find((c) => c.id === "resolution")!.passed).toBe(true);
    expect(ok.checks.find((c) => c.id === "dpi")!.passed).toBe(true);
    const big = runQc({ ...input, area: { placement: "front", widthIn: 15, heightIn: 18, dpi: 300 } });
    expect(big.checks.find((c) => c.id === "resolution")!.passed).toBe(false);
    expect(big.passed).toBe(false);
  });

  it("blocks approval when the IP screen flags the text", () => {
    const { width, height, rgba } = decodeRgba(png);
    const r = runQc({ info: pngInfo(png), alpha: alphaStats(rgba, width, height), concept, garmentHex: concept.targetGarmentColor, ip: screenText("Disney summer"), area: { placement: "front", widthIn: 3, heightIn: 3.6, dpi: 300 } });
    expect(r.checks.find((c) => c.id === "ip")!.passed).toBe(false);
    expect(r.passed).toBe(false);
  });
});
