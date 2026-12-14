import "server-only";
// Rasterises engine SVG / mockup SVG to PNG with the bundled fonts (works on serverless hosts with no system fonts).
import path from "node:path";
import { readdirSync } from "node:fs";
import { Resvg } from "@resvg/resvg-js";
import { withPrintMetadata } from "../png";

let fontFiles: string[] | null = null;
function fonts() {
  if (fontFiles) return fontFiles;
  const dir = path.join(process.cwd(), "assets", "fonts");
  fontFiles = readdirSync(dir).filter((f) => /\.(otf|ttf)$/i.test(f)).map((f) => path.join(dir, f));
  return fontFiles;
}

export function rasterize(svg: string, opts: { dpi?: number; transparent?: boolean } = {}): Uint8Array {
  const r = new Resvg(svg, {
    font: { fontFiles: fonts(), loadSystemFonts: false, defaultFontFamily: "Inter" },
    background: opts.transparent === false ? undefined : "rgba(0,0,0,0)",
    imageRendering: 0,
    shapeRendering: 2,
    textRendering: 2,
  });
  const png = new Uint8Array(r.render().asPng());
  return opts.dpi ? withPrintMetadata(png, opts.dpi) : png;
}
