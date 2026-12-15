import "server-only";
// Proposal PDF (pdf-lib, standard fonts — no external assets). Renders the proposal's markdown
// (headings, paragraphs, bullets, bold) plus a pricing table and a footer on every page.
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import type { Company, Proposal, Settings } from "./types";
import { usd } from "./engine/pricing";

const A4: [number, number] = [595.28, 841.89];
const M = 54;

// Standard fonts are WinAnsi only: replace characters they cannot encode.
const safe = (s: string) =>
  s.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, "-").replace(/…/g, "...").replace(/ /g, " ").replace(/[^\x20-\x7E\xA0-\xFF\n]/g, "");

export async function proposalPdf(p: Proposal, company: Company, settings: Settings): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(safe(p.title));
  doc.setAuthor(safe(settings.studioName));
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  let page: PDFPage = doc.addPage(A4);
  let y = A4[1] - M;
  const width = A4[0] - M * 2;
  const ink = rgb(0.06, 0.09, 0.16);
  const muted = rgb(0.39, 0.45, 0.55);
  const accent = rgb(0.15, 0.39, 0.92);

  const newPage = () => {
    page = doc.addPage(A4);
    y = A4[1] - M;
  };
  const ensure = (h: number) => {
    if (y - h < M + 24) newPage();
  };
  const wrap = (text: string, f: PDFFont, size: number, w = width) => {
    const out: string[] = [];
    for (const para of safe(text).split("\n")) {
      let line = "";
      for (const word of para.split(/\s+/)) {
        const t = line ? `${line} ${word}` : word;
        if (f.widthOfTextAtSize(t, size) > w && line) {
          out.push(line);
          line = word;
        } else line = t;
      }
      out.push(line);
    }
    return out;
  };
  const write = (text: string, opts: { f?: PDFFont; size?: number; color?: ReturnType<typeof rgb>; indent?: number; gap?: number } = {}) => {
    const f = opts.f ?? font;
    const size = opts.size ?? 10.5;
    for (const line of wrap(text, f, size, width - (opts.indent ?? 0))) {
      ensure(size * 1.45);
      page.drawText(line, { x: M + (opts.indent ?? 0), y: y - size, size, font: f, color: opts.color ?? ink });
      y -= size * 1.45;
    }
    y -= opts.gap ?? 4;
  };

  // Header band
  page.drawRectangle({ x: 0, y: A4[1] - 6, width: A4[0], height: 6, color: accent });
  write(settings.studioName.toUpperCase(), { f: bold, size: 9, color: accent, gap: 2 });
  write(`Proposal for ${company.name}`, { f: bold, size: 20, gap: 2 });
  write(`${new Date(p.createdAt).toISOString().slice(0, 10)}  ·  Reference ${p.id}`, { size: 9, color: muted, gap: 14 });
  if (p.demo) write("DEMONSTRATION PROPOSAL — fictional company, not for sending.", { f: bold, size: 10, color: rgb(0.8, 0.3, 0.1), gap: 10 });

  for (const raw of p.body.split(/\n{2,}/)) {
    const block = raw.trim();
    if (!block || /^# /.test(block)) continue; // title already rendered
    if (/^## /.test(block)) {
      y -= 6;
      write(block.replace(/^## /, ""), { f: bold, size: 13.5, gap: 4 });
    } else if (/^### /.test(block)) write(block.replace(/^### /, ""), { f: bold, size: 11.5, gap: 2 });
    else if (/^(- |\d+\. )/m.test(block)) {
      for (const item of block.split("\n")) write(`•  ${item.replace(/^(- |\d+\. )/, "").replace(/\*\*/g, "")}`, { indent: 8, gap: 1 });
      y -= 4;
    } else write(block.replace(/\*\*/g, "").replace(/ {2}\n/g, "\n"), { gap: 6 });
  }

  // Pricing table
  y -= 8;
  ensure(120);
  write("Investment", { f: bold, size: 13.5, gap: 6 });
  for (const li of p.lineItems) {
    ensure(18);
    page.drawText(safe(li.label), { x: M, y: y - 10.5, size: 10.5, font, color: ink });
    const amt = usd(li.amountUsd);
    page.drawText(amt, { x: M + width - font.widthOfTextAtSize(amt, 10.5), y: y - 10.5, size: 10.5, font, color: ink });
    y -= 18;
  }
  page.drawLine({ start: { x: M, y }, end: { x: M + width, y }, thickness: 0.7, color: muted });
  y -= 6;
  const total = usd(p.priceUsd);
  page.drawText("Total", { x: M, y: y - 12, size: 12, font: bold, color: ink });
  page.drawText(total, { x: M + width - bold.widthOfTextAtSize(total, 12), y: y - 12, size: 12, font: bold, color: ink });
  y -= 30;

  const pages = doc.getPages();
  pages.forEach((pg, i) => {
    const foot = safe(`${settings.studioName}${settings.website ? ` · ${settings.website}` : ""}${settings.senderEmail ? ` · ${settings.senderEmail}` : ""}   —   ${i + 1}/${pages.length}`);
    pg.drawText(foot, { x: M, y: 28, size: 8, font, color: muted });
  });
  return doc.save();
}
