/* ==========================================================================
   BATHTUB CEOs — Print artwork + garment mockup renderer
   --------------------------------------------------------------------------
   Two strictly separate layers:
     1. ARTWORK  — original graphics drawn on their own canvas
                   (chest: 240×120, back: 240×300). These are the source of
                   the print-ready files exported by scripts/export-artwork.mjs.
     2. MOCKUPS  — garment silhouettes (tee, hoodie, robe, cap) that place a
                   scaled copy of the artwork. Mockups are previews only and
                   are never sent to a supplier.
   All artwork is original to BATHTUB CEOs (Drop 001 concepts, DRAFT).
   ========================================================================== */
(function (root) {
  "use strict";

  const DISPLAY = "Anton, Impact, 'Arial Narrow', sans-serif";
  const MONO = "'JetBrains Mono', ui-monospace, Menlo, monospace";
  const GROT = "'Space Grotesk', Inter, sans-serif";
  let uid = 0;

  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  // Lighten (+) / darken (-) a hex colour by pct (-100..100)
  function shade(hex, pct) {
    const n = parseInt(hex.slice(1), 16);
    let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    const t = pct < 0 ? 0 : 255, p = Math.abs(pct) / 100;
    r = Math.round((t - r) * p + r); g = Math.round((t - g) * p + g); b = Math.round((t - b) * p + b);
    return "#" + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
  }

  // Text that is forced to an exact width — poster-style justified lines.
  const fit = (txt, x, y, w, size, fill, font = DISPLAY, extra = "") =>
    `<text x="${x}" y="${y}" textLength="${w}" lengthAdjust="spacingAndGlyphs" font-family="${font}" font-size="${size}" fill="${fill}" ${extra}>${esc(txt)}</text>`;
  const txt = (t, x, y, size, fill, font = MONO, anchor = "middle", extra = "") =>
    `<text x="${x}" y="${y}" text-anchor="${anchor}" font-family="${font}" font-size="${size}" fill="${fill}" ${extra}>${esc(t)}</text>`;

  /* ------------------------------------------------------------------------
     ARTWORK — each entry: { chest(c), back(c) } returning SVG markup for its
     canvas. `c` = { ink, accent, bg } colours for the chosen blank.
     ---------------------------------------------------------------------- */
  const tub = (x, y, s, fill) => `<g transform="translate(${x} ${y}) scale(${s})" fill="${fill}"><path d="M0 10h100v6c0 18-14 30-34 30H34C14 46 0 34 0 16z"/><rect x="-4" y="4" width="108" height="8" rx="4"/><path d="M18 46l-6 12h8l6-10zM82 46l6 12h-8l-6-10z"/><path d="M8 4V-14c0-8 6-12 12-12s10 4 10 10h-6c0-3-2-4-4-4s-4 2-4 6V4z"/></g>`;
  const toggle = (x, y, w, on, a, k) => `<g transform="translate(${x} ${y})"><rect width="${w}" height="${w / 2}" rx="${w / 4}" fill="${on ? a : "none"}" stroke="${a}" stroke-width="${w / 18}"/><circle cx="${on ? w - w / 4 : w / 4}" cy="${w / 4}" r="${w / 6}" fill="${k}"/></g>`;
  const barcode = (x, y, w, h, fill) => {
    const pattern = [3, 1, 2, 1, 1, 3, 1, 2, 2, 1, 3, 1, 1, 2, 1, 1, 3, 2, 1, 1, 2, 3, 1, 2, 1];
    const total = pattern.reduce((s, v) => s + v, 0) * 2; let cx = x; let out = "";
    pattern.forEach((v, i) => { const bw = (v / total) * w * 2 * 0.5; if (i % 2 === 0) out += `<rect x="${cx.toFixed(1)}" y="${y}" width="${bw.toFixed(1)}" height="${h}" fill="${fill}"/>`; cx += bw + w / total; });
    return out;
  };

  const ART = {
    // KAI × BATHTUB CEOs Episode 01: vector stand-in only; the founder's mockup photos are what the store shows.
    kai01: {
      chest: (c) => fit("KAI × BATHTUB CEOs", 20, 62, 200, 22, c.ink) + fit("EPISODE 01", 70, 84, 100, 11, c.accent, MONO),
      back: (c) => fit("KAI", 10, 150, 220, 110, c.ink) + fit("KAI / 01", 70, 286, 100, 12, c.ink, MONO),
    },
    executive: {
      chest: (c) => fit("THE EXECUTIVE", 20, 62, 200, 46, c.ink) + fit("EST. ANYWHERE · DROP 001", 52, 88, 136, 11, c.accent, MONO),
      back: (c) => [
        fit("BATHTUB CEOs ——— DROP 001", 10, 16, 220, 12, c.ink, MONO),
        fit("RUN", 10, 86, 220, 82, c.ink), fit("EMPIRES", 10, 158, 220, 82, c.ink),
        fit("FROM", 10, 222, 220, 70, c.ink), fit("ANYWHERE.", 10, 272, 220, 54, c.accent),
        fit("NO OFFICE. NO CUBICLE. NO CEILING.", 10, 296, 220, 11, c.ink, MONO),
      ].join(""),
    },
    workforce: {
      chest: (c) => {
        let g = ""; for (let i = 0; i < 25; i++) g += `<rect x="${20 + (i % 5) * 12}" y="${30 + Math.floor(i / 5) * 12}" width="9" height="9" fill="${i === 0 ? c.accent : c.ink}"/>`;
        return g + fit("AI WORKFORCE", 92, 66, 128, 38, c.ink) + fit("1 HUMAN / 100 AGENTS", 92, 88, 128, 11, c.accent, MONO);
      },
      back: (c) => {
        let g = `<rect x="80" y="6" width="80" height="30" fill="${c.ink}"/>` + txt("1 HUMAN", 120, 26, 14, c.bg, MONO, "middle", 'font-weight="500"') +
          `<path d="M120 36v14M30 50h180M30 50v8M210 50v8M120 50v8" stroke="${c.ink}" stroke-width="2" fill="none"/>`;
        for (let i = 0; i < 100; i++) g += `<rect x="${24 + (i % 10) * 19.6}" y="${62 + Math.floor(i / 10) * 13.5}" width="14" height="9" rx="1.5" fill="${c.accent}" opacity="${i % 7 === 3 ? 0.45 : 1}"/>`;
        return g + fit("100 AGENTS.", 20, 252, 200, 46, c.ink) + fit("ZERO CUBICLES.", 20, 288, 200, 34, c.accent);
      },
    },
    mogul: {
      chest: (c) => `<rect x="24" y="22" width="40" height="76" rx="9" fill="none" stroke="${c.ink}" stroke-width="4"/><rect x="36" y="28" width="16" height="4" rx="2" fill="${c.ink}"/>` + txt("HQ", 44, 72, 20, c.accent, DISPLAY) +
        fit("MOBILE MOGUL", 78, 66, 142, 40, c.ink) + fit("MY PHONE IS MY HQ", 78, 88, 142, 11, c.accent, MONO),
      back: (c) => [
        `<rect x="66" y="8" width="108" height="200" rx="22" fill="none" stroke="${c.ink}" stroke-width="7"/>`,
        `<rect x="102" y="18" width="36" height="9" rx="4.5" fill="${c.ink}"/>`,
        `<rect x="80" y="40" width="80" height="16" rx="5" fill="${c.accent}"/>`, txt("NEW ORDER ▲", 120, 52, 8.5, c.bg, MONO),
        `<rect x="80" y="62" width="80" height="16" rx="5" fill="none" stroke="${c.ink}" stroke-width="1.5"/>`, txt("AGENT ✓ DONE", 120, 74, 8.5, c.ink, MONO),
        txt("HQ", 120, 168, 72, c.ink, DISPLAY), `<rect x="104" y="190" width="32" height="4" rx="2" fill="${c.ink}"/>`,
        fit("MY PHONE IS MY HQ.", 10, 262, 220, 46, c.ink), fit("MOBILE MOGUL — OPERATING FROM: ANYWHERE", 10, 290, 220, 10.5, c.accent, MONO),
      ].join(""),
    },
    cubicles: {
      chest: (c) => `<g stroke="${c.ink}" stroke-width="3" fill="none"><rect x="22" y="28" width="56" height="56"/><path d="M22 56h56M50 28v56"/></g><path d="M16 22l68 68M84 22L16 90" stroke="${c.accent}" stroke-width="6"/>` + fit("ZERO CUBICLES", 96, 66, 124, 34, c.ink) + fit("DECOMMISSIONED", 96, 86, 124, 11, c.accent, MONO),
      back: (c) => {
        let g = `<g stroke="${c.ink}" stroke-width="3" fill="none">`;
        for (let r = 0; r < 3; r++) for (let k = 0; k < 3; k++) g += `<path d="M${40 + k * 54} ${20 + r * 46}h46v38h-46z"/><path d="M${40 + k * 54} ${30 + r * 46}h46" stroke-width="1.5"/>`;
        g += `</g><path d="M26 8L214 158M214 8L26 158" stroke="${c.accent}" stroke-width="12" stroke-linecap="square"/>`;
        return g + fit("ZERO", 14, 232, 212, 70, c.ink) + fit("CUBICLES.", 14, 280, 212, 46, c.ink) + fit("THE OFFICE IS EVERYWHERE", 14, 298, 212, 11, c.accent, MONO);
      },
    },
    prompts: {
      chest: (c) => fit("> POWERED BY PROMPTS_", 14, 58, 212, 19, c.ink, MONO, 'font-weight="500"') + `<rect x="14" y="70" width="60" height="6" fill="${c.accent}"/>` + fit("CONTEXT: UNLIMITED AMBITION", 82, 77, 144, 9, c.ink, MONO),
      back: (c) => [
        `<rect x="10" y="8" width="220" height="140" rx="10" fill="none" stroke="${c.ink}" stroke-width="3"/>`, `<path d="M10 30h220" stroke="${c.ink}" stroke-width="2"/>`,
        `<circle cx="24" cy="19" r="4" fill="${c.accent}"/><circle cx="38" cy="19" r="4" fill="${c.ink}"/><circle cx="52" cy="19" r="4" fill="${c.ink}"/>`,
        txt("> run business --from=anywhere", 22, 54, 10.5, c.ink, MONO, "start"), txt("  ✓ designs drafted", 22, 74, 10.5, c.accent, MONO, "start"),
        txt("  ✓ awaiting founder approval", 22, 92, 10.5, c.accent, MONO, "start"), txt("  ✓ office: not required", 22, 110, 10.5, c.accent, MONO, "start"),
        txt("> _", 22, 132, 12, c.ink, MONO, "start"),
        fit("POWERED", 10, 214, 220, 70, c.ink), fit("BY PROMPTS.", 10, 270, 220, 56, c.ink), fit("RUNS ON CAFFEINE + CONTEXT WINDOWS", 10, 294, 220, 10.5, c.accent, MONO),
      ].join(""),
    },
    ceomode: {
      chest: (c) => toggle(20, 40, 64, true, c.accent, c.bg) + fit("CEO MODE", 98, 70, 122, 46, c.ink) + fit("STATUS: ACTIVATED", 98, 90, 122, 11, c.accent, MONO),
      back: (c) => toggle(40, 14, 160, true, c.accent, c.bg) + fit("CEO", 16, 196, 208, 104, c.ink) + fit("MODE", 16, 262, 208, 70, c.ink) + fit("A C T I V A T E D", 16, 292, 208, 14, c.accent, MONO, 'font-weight="500"'),
    },
    automate: {
      chest: (c) => `<g fill="none" stroke="${c.ink}" stroke-width="4"><path d="M38 40a22 22 0 1 1-8 26"/></g><path d="M22 58l8 12 10-10z" fill="${c.accent}"/>` + fit("AUTOMATE", 78, 58, 142, 30, c.ink) + fit("THE HUSTLE", 78, 88, 142, 30, c.accent),
      back: (c) => {
        const cx = 120, cy = 92, r = 74, steps = ["IDEA", "AGENTS", "APPROVE", "SHIP"];
        let g = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${c.ink}" stroke-width="3" stroke-dasharray="10 7"/>`;
        steps.forEach((s, i) => { const a = (i / 4) * Math.PI * 2 - Math.PI / 2; const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
          g += `<rect x="${x - 30}" y="${y - 11}" width="60" height="22" rx="11" fill="${i === 2 ? c.accent : c.bg}" stroke="${c.ink}" stroke-width="2"/>` + txt(s, x, y + 4, 9.5, c.ink, MONO, "middle", 'font-weight="500"'); });
        g += txt("∞", cx, cy + 20, 54, c.accent, GROT, "middle", 'font-weight="700"');
        return g + fit("AUTOMATE", 10, 232, 220, 56, c.ink) + fit("THE HUSTLE.", 10, 280, 220, 46, c.ink) + fit("HUMAN APPROVAL REQUIRED", 10, 298, 220, 10, c.accent, MONO);
      },
    },
    leverage: {
      chest: (c) => `<path d="M16 76l84-26" stroke="${c.ink}" stroke-width="5"/><path d="M58 64l10 22H48z" fill="${c.accent}"/><rect x="82" y="30" width="22" height="22" fill="${c.ink}"/>` + fit("MAX LEVERAGE", 112, 66, 108, 30, c.ink) + fit("MIN OVERHEAD", 112, 86, 108, 11, c.accent, MONO),
      back: (c) => [
        `<path d="M14 128L226 58" stroke="${c.ink}" stroke-width="8" stroke-linecap="round"/>`,
        `<path d="M168 80l28 56h-56z" fill="${c.accent}"/>`,
        `<rect x="196" y="12" width="40" height="40" fill="${c.ink}"/>`, txt("100x", 216, 38, 12, c.bg, MONO, "middle", 'font-weight="500"'),
        `<circle cx="26" cy="112" r="9" fill="${c.ink}"/>`, txt("1 HUMAN", 26, 150, 10, c.ink, MONO),
        fit("MAXIMUM", 10, 206, 220, 54, c.ink), fit("LEVERAGE.", 10, 254, 220, 46, c.ink), fit("MINIMUM OVERHEAD.", 10, 290, 220, 26, c.accent),
      ].join(""),
    },
    boardroom: {
      chest: (c) => tub(20, 50, 0.62, c.ink) + fit("BATHTUB TO", 96, 58, 124, 28, c.ink) + fit("BOARDROOM", 96, 88, 124, 28, c.accent),
      back: (c) => [
        tub(14, 66, 0.86, c.ink),
        `<path d="M110 82h30m-10-10l10 10-10 10" stroke="${c.accent}" stroke-width="5" fill="none"/>`,
        `<g fill="${c.ink}"><rect x="152" y="70" width="80" height="8" rx="2"/><rect x="160" y="78" width="6" height="34"/><rect x="218" y="78" width="6" height="34"/><circle cx="168" cy="56" r="7"/><circle cx="192" cy="56" r="7"/><circle cx="216" cy="56" r="7"/></g>`,
        fit("BATHTUB", 10, 194, 220, 66, c.ink), txt("——— TO ———", 120, 226, 18, c.accent, MONO, "middle", 'font-weight="500"'),
        fit("BOARDROOM.", 10, 286, 220, 54, c.ink),
      ].join(""),
    },
    founder: {
      chest: (c) => barcode(20, 34, 70, 50, c.ink) + fit("DIGITAL FOUNDER", 100, 62, 120, 26, c.ink) + fit("ID #0001", 100, 86, 70, 12, c.accent, MONO),
      back: (c) => [
        `<rect x="14" y="10" width="212" height="134" rx="14" fill="none" stroke="${c.ink}" stroke-width="3"/>`,
        `<rect x="28" y="28" width="62" height="74" rx="6" fill="${c.accent}"/>`,
        `<circle cx="59" cy="56" r="14" fill="${c.bg}"/><path d="M36 102c4-18 14-24 23-24s19 6 23 24z" fill="${c.bg}"/>`,
        txt("BATHTUB CEOs", 102, 40, 11, c.ink, MONO, "start", 'font-weight="500"'), txt("FOUNDER ID", 102, 62, 9, c.accent, MONO, "start"),
        txt("#0001", 102, 92, 30, c.ink, DISPLAY, "start"),
        barcode(28, 112, 184, 20, c.ink),
        fit("THE DIGITAL", 10, 214, 220, 56, c.ink), fit("FOUNDER.", 10, 270, 220, 52, c.ink), fit("VERIFIED BY NOBODY", 10, 294, 220, 11, c.accent, MONO),
      ].join(""),
    },
    robe: {
      chest: (c) => `<circle cx="120" cy="60" r="50" fill="none" stroke="${c.ink}" stroke-width="5"/><circle cx="120" cy="60" r="40" fill="none" stroke="${c.accent}" stroke-width="2"/>` + txt("BC", 120, 80, 50, c.ink, DISPLAY),
      back: (c) => { const id = "arc" + (++uid); return [
        `<defs><path id="${id}" d="M20 120A100 100 0 0 1 220 120"/></defs>`,
        `<text font-family="${DISPLAY}" font-size="40" fill="${c.ink}" text-anchor="middle"><textPath href="#${id}" startOffset="50%">BATHTUB CEOs</textPath></text>`,
        tub(70, 120, 1, c.accent),
        fit("EXECUTIVE LOUNGE", 40, 214, 160, 30, c.ink), fit("MEMBERS ONLY · EST. 2026", 40, 236, 160, 10, c.ink, MONO),
      ].join(""); },
    },
    capceo: {
      chest: (c) => fit("CEO MODE", 20, 72, 200, 64, c.ink) + toggle(92, 84, 56, true, c.accent, c.bg),
      back: (c) => txt("BC", 120, 86, 70, c.ink, DISPLAY),
    },
  };

  /* ------------------------------------------------------------------------
     QUOTE LAYOUTS — used by the quote tees
     and the catalogue quote tees (art id "q01"… with text in BC_DATA.QUOTES).
     ---------------------------------------------------------------------- */
  const QUOTE = (() => {
  const GLYPH = `<path fill-rule="evenodd" d="M0.97 42.99 L1.48 45.20 L2.33 46.90 L3.50 48.32 L4.98 49.54 L6.76 50.59 L8.81 51.51 L11.12 52.30 L13.66 52.97 L13.74 52.99 L11.46 58.73 L11.41 58.87 L11.38 59.02 L11.36 59.17 L11.35 59.32 L11.36 59.48 L11.38 59.63 L11.42 59.77 L11.48 59.91 L11.54 60.05 L11.62 60.18 L11.72 60.30 L11.82 60.41 L11.93 60.51 L12.06 60.60 L12.19 60.68 L12.33 60.74 L12.47 60.79 L12.62 60.82 L12.77 60.84 L12.92 60.85 L13.08 60.84 L13.23 60.82 L13.37 60.78 L13.51 60.72 L13.65 60.66 L13.78 60.58 L13.90 60.48 L14.01 60.38 L14.11 60.27 L14.20 60.14 L14.28 60.01 L14.34 59.87 L16.64 54.07 L16.69 53.93 L16.72 53.78 L16.74 53.63 L16.75 53.59 L19.31 53.99 L22.36 54.35 L25.51 54.60 L28.74 54.75 L32.00 54.80 L35.26 54.75 L38.49 54.60 L41.64 54.35 L44.69 53.99 L47.25 53.59 L47.26 53.63 L47.28 53.78 L47.31 53.93 L47.36 54.07 L49.66 59.87 L49.72 60.01 L49.80 60.14 L49.89 60.27 L49.99 60.38 L50.10 60.48 L50.22 60.58 L50.35 60.66 L50.49 60.72 L50.63 60.78 L50.77 60.82 L50.92 60.84 L51.08 60.85 L51.23 60.84 L51.38 60.82 L51.53 60.79 L51.67 60.74 L51.81 60.68 L51.94 60.60 L52.07 60.51 L52.18 60.41 L52.28 60.30 L52.38 60.18 L52.46 60.05 L52.52 59.91 L52.58 59.77 L52.62 59.63 L52.64 59.48 L52.65 59.32 L52.64 59.17 L52.62 59.02 L52.59 58.87 L52.54 58.73 L50.26 52.99 L50.34 52.97 L52.88 52.30 L55.19 51.51 L57.24 50.59 L59.02 49.54 L60.50 48.32 L61.67 46.90 L62.52 45.20 L63.03 42.99 L63.20 38.20 L63.13 37.40 L62.92 36.63 L62.58 35.90 L62.12 35.24 L61.56 34.68 L60.90 34.22 L60.17 33.88 L59.40 33.67 L58.60 33.60 L5.40 33.60 L4.60 33.67 L3.83 33.88 L3.10 34.22 L2.44 34.68 L1.88 35.24 L1.42 35.90 L1.08 36.63 L0.87 37.40 L0.80 38.20 L0.80 38.20ZM6.06 39.61 L6.25 39.20 L6.51 38.83 L6.83 38.51 L7.20 38.25 L7.61 38.06 L8.05 37.94 L8.50 37.90 L55.50 37.90 L55.95 37.94 L56.39 38.06 L56.80 38.25 L57.17 38.51 L57.49 38.83 L57.75 39.20 L57.94 39.61 L58.06 40.05 L58.10 40.50 L57.96 43.42 L57.53 44.76 L56.82 45.79 L55.84 46.66 L54.60 47.40 L53.12 48.04 L51.40 48.60 L49.46 49.08 L47.34 49.49 L45.05 49.83 L42.62 50.11 L40.07 50.33 L37.43 50.48 L34.73 50.57 L32.00 50.60 L29.27 50.57 L26.57 50.48 L23.93 50.33 L21.38 50.11 L18.95 49.83 L16.66 49.49 L14.54 49.08 L12.60 48.60 L10.88 48.04 L9.40 47.40 L8.16 46.66 L7.18 45.79 L6.47 44.76 L6.04 43.42 L5.90 40.50 L5.90 40.50 L5.94 40.05Z"/><path d="M43.81 6.05 L43.60 5.60 L43.34 5.17 L43.04 4.76 L42.71 4.39 L42.34 4.06 L41.93 3.76 L41.50 3.50 L41.05 3.29 L40.58 3.12 L40.09 3.00 L39.60 2.92 L39.10 2.90 L38.60 2.92 L38.11 3.00 L37.62 3.12 L37.15 3.29 L36.70 3.50 L36.27 3.76 L35.86 4.06 L35.49 4.39 L35.16 4.76 L34.86 5.17 L34.60 5.60 L34.39 6.05 L34.22 6.52 L34.10 7.01 L34.02 7.50 L34.00 8.00 L34.02 8.50 L34.10 8.99 L34.22 9.48 L34.39 9.95 L34.60 10.40 L34.86 10.83 L35.16 11.24 L35.49 11.61 L35.86 11.94 L36.27 12.24 L36.70 12.50 L37.15 12.71 L37.62 12.88 L37.85 12.94 L37.85 19.85 L28.60 19.85 L28.48 19.86 L28.36 19.87 L28.24 19.90 L28.12 19.95 L28.01 20.00 L27.91 20.06 L27.81 20.13 L27.72 20.22 L27.63 20.31 L27.56 20.41 L27.50 20.51 L27.45 20.62 L27.40 20.74 L27.37 20.86 L27.36 20.98 L27.35 21.10 L27.35 29.15 L22.10 29.15 L21.98 29.16 L21.86 29.17 L21.74 29.20 L21.62 29.25 L21.51 29.30 L21.41 29.36 L21.31 29.43 L21.22 29.52 L21.13 29.61 L21.06 29.71 L21.00 29.81 L20.95 29.92 L20.90 30.04 L20.87 30.16 L20.86 30.28 L20.85 30.40 L20.85 33.60 L23.35 33.60 L23.35 31.65 L28.60 31.65 L28.72 31.64 L28.84 31.63 L28.96 31.60 L29.08 31.55 L29.19 31.50 L29.29 31.44 L29.39 31.37 L29.48 31.28 L29.57 31.19 L29.64 31.09 L29.70 30.99 L29.75 30.88 L29.80 30.76 L29.83 30.64 L29.84 30.52 L29.85 30.40 L29.85 22.35 L39.10 22.35 L39.22 22.34 L39.34 22.33 L39.46 22.30 L39.58 22.25 L39.69 22.20 L39.79 22.14 L39.89 22.07 L39.98 21.98 L40.07 21.89 L40.14 21.79 L40.20 21.69 L40.25 21.58 L40.30 21.46 L40.33 21.34 L40.34 21.22 L40.35 21.10 L40.35 12.94 L40.58 12.88 L41.05 12.71 L41.50 12.50 L41.93 12.24 L42.34 11.94 L42.71 11.61 L43.04 11.24 L43.34 10.83 L43.60 10.40 L43.81 9.95 L43.98 9.48 L44.10 8.99 L44.18 8.50 L44.20 8.00 L44.18 7.50 L44.10 7.01 L43.98 6.52ZM48.79 23.13 L48.67 22.88 L48.53 22.64 L48.36 22.42 L48.18 22.22 L47.98 22.04 L47.76 21.87 L47.52 21.73 L47.27 21.61 L47.01 21.52 L46.75 21.45 L46.47 21.41 L46.20 21.40 L45.93 21.41 L45.65 21.45 L45.39 21.52 L45.13 21.61 L44.88 21.73 L44.64 21.87 L44.42 22.04 L44.22 22.22 L44.04 22.42 L43.87 22.64 L43.73 22.88 L43.61 23.13 L43.52 23.39 L43.45 23.65 L43.41 23.93 L43.40 24.20 L43.41 24.47 L43.45 24.75 L43.52 25.01 L43.61 25.27 L43.73 25.52 L43.87 25.76 L44.02 25.95 L38.40 25.95 L38.28 25.96 L38.16 25.97 L38.04 26.00 L37.92 26.05 L37.81 26.10 L37.71 26.16 L37.61 26.23 L37.52 26.32 L37.43 26.41 L37.36 26.51 L37.30 26.61 L37.25 26.72 L37.20 26.84 L37.17 26.96 L37.16 27.08 L37.15 27.20 L37.15 33.60 L39.65 33.60 L39.65 28.45 L44.60 28.45 L44.60 26.50 L44.64 26.53 L44.88 26.67 L45.13 26.79 L45.39 26.88 L45.65 26.95 L45.93 26.99 L46.20 27.00 L46.47 26.99 L46.75 26.95 L47.01 26.88 L47.27 26.79 L47.52 26.67 L47.76 26.53 L47.98 26.36 L48.18 26.18 L48.36 25.98 L48.53 25.76 L48.67 25.52 L48.79 25.27 L48.88 25.01 L48.95 24.75 L48.99 24.47 L49.00 24.20 L48.99 23.93 L48.95 23.65 L48.88 23.39Z"/><path d="M29.56 12.97 L29.51 12.76 L29.43 12.56 L29.34 12.36 L29.23 12.18 L29.10 12.00 L28.96 11.84 L28.80 11.70 L28.62 11.57 L28.44 11.46 L28.24 11.37 L28.04 11.29 L27.83 11.24 L27.62 11.21 L27.40 11.20 L27.18 11.21 L26.97 11.24 L26.76 11.29 L26.56 11.37 L26.36 11.46 L26.18 11.57 L26.00 11.70 L25.84 11.84 L25.70 12.00 L25.57 12.18 L25.46 12.36 L25.37 12.56 L25.29 12.76 L25.24 12.97 L25.21 13.18 L25.20 13.40 L25.21 13.62 L25.24 13.83 L25.29 14.04 L25.37 14.24 L25.46 14.44 L25.57 14.62 L25.70 14.80 L25.84 14.96 L26.00 15.10 L26.18 15.23 L26.36 15.34 L26.56 15.43 L26.76 15.51 L26.97 15.56 L27.18 15.59 L27.40 15.60 L27.62 15.59 L27.83 15.56 L28.04 15.51 L28.24 15.43 L28.44 15.34 L28.62 15.23 L28.80 15.10 L28.96 14.96 L29.10 14.80 L29.23 14.62 L29.34 14.44 L29.43 14.24 L29.51 14.04 L29.56 13.83 L29.59 13.62 L29.60 13.40 L29.59 13.18ZM52.94 14.71 L52.87 14.43 L52.77 14.15 L52.65 13.89 L52.49 13.63 L52.32 13.40 L52.12 13.18 L51.90 12.98 L51.67 12.81 L51.41 12.65 L51.15 12.53 L50.87 12.43 L50.59 12.36 L50.29 12.31 L50.00 12.30 L49.71 12.31 L49.41 12.36 L49.13 12.43 L48.85 12.53 L48.59 12.65 L48.33 12.81 L48.10 12.98 L47.88 13.18 L47.68 13.40 L47.51 13.63 L47.35 13.89 L47.23 14.15 L47.13 14.43 L47.06 14.71 L47.01 15.01 L47.00 15.30 L47.01 15.59 L47.06 15.89 L47.13 16.17 L47.23 16.45 L47.35 16.71 L47.51 16.97 L47.68 17.20 L47.88 17.42 L48.10 17.62 L48.33 17.79 L48.59 17.95 L48.85 18.07 L49.13 18.17 L49.41 18.24 L49.71 18.29 L50.00 18.30 L50.29 18.29 L50.59 18.24 L50.87 18.17 L51.15 18.07 L51.41 17.95 L51.67 17.79 L51.90 17.62 L52.12 17.42 L52.32 17.20 L52.49 16.97 L52.65 16.71 L52.77 16.45 L52.87 16.17 L52.94 15.89 L52.99 15.59 L53.00 15.30 L52.99 15.01ZM23.43 20.66 L23.34 20.30 L23.21 19.95 L23.05 19.61 L22.86 19.29 L22.64 18.99 L22.39 18.71 L22.11 18.46 L21.81 18.24 L21.49 18.05 L21.15 17.89 L20.80 17.76 L20.44 17.67 L20.07 17.62 L19.70 17.60 L19.33 17.62 L18.96 17.67 L18.60 17.76 L18.25 17.89 L17.91 18.05 L17.59 18.24 L17.29 18.46 L17.01 18.71 L16.76 18.99 L16.54 19.29 L16.35 19.61 L16.19 19.95 L16.06 20.30 L15.97 20.66 L15.92 21.03 L15.90 21.40 L15.92 21.77 L15.97 22.14 L16.06 22.50 L16.19 22.85 L16.35 23.19 L16.54 23.51 L16.76 23.81 L17.01 24.09 L17.29 24.34 L17.59 24.56 L17.91 24.75 L18.25 24.91 L18.60 25.04 L18.96 25.13 L19.33 25.18 L19.70 25.20 L20.07 25.18 L20.44 25.13 L20.80 25.04 L21.15 24.91 L21.49 24.75 L21.81 24.56 L22.11 24.34 L22.39 24.09 L22.64 23.81 L22.86 23.51 L23.05 23.19 L23.21 22.85 L23.34 22.50 L23.43 22.14 L23.48 21.77 L23.50 21.40 L23.48 21.03ZM55.41 26.76 L55.33 26.56 L55.24 26.36 L55.13 26.18 L55.00 26.00 L54.86 25.84 L54.70 25.70 L54.52 25.57 L54.34 25.46 L54.14 25.37 L53.94 25.29 L53.73 25.24 L53.52 25.21 L53.30 25.20 L53.08 25.21 L52.87 25.24 L52.66 25.29 L52.46 25.37 L52.26 25.46 L52.08 25.57 L51.90 25.70 L51.74 25.84 L51.60 26.00 L51.47 26.18 L51.36 26.36 L51.27 26.56 L51.19 26.76 L51.14 26.97 L51.11 27.18 L51.10 27.40 L51.11 27.62 L51.14 27.83 L51.19 28.04 L51.27 28.24 L51.36 28.44 L51.47 28.62 L51.60 28.80 L51.74 28.96 L51.90 29.10 L52.08 29.23 L52.26 29.34 L52.46 29.43 L52.66 29.51 L52.87 29.56 L53.08 29.59 L53.30 29.60 L53.52 29.59 L53.73 29.56 L53.94 29.51 L54.14 29.43 L54.34 29.34 L54.52 29.23 L54.70 29.10 L54.86 28.96 L55.00 28.80 L55.13 28.62 L55.24 28.44 L55.33 28.24 L55.41 28.04 L55.46 27.83 L55.49 27.62 L55.50 27.40 L55.49 27.18 L55.46 26.97ZM13.87 26.99 L13.82 26.83 L13.74 26.68 L13.66 26.53 L13.55 26.39 L13.44 26.26 L13.31 26.15 L13.17 26.04 L13.02 25.96 L12.87 25.88 L12.71 25.83 L12.54 25.78 L12.37 25.76 L12.20 25.75 L12.03 25.76 L11.86 25.78 L11.69 25.83 L11.53 25.88 L11.38 25.96 L11.23 26.04 L11.09 26.15 L10.96 26.26 L10.85 26.39 L10.74 26.53 L10.66 26.68 L10.58 26.83 L10.53 26.99 L10.48 27.16 L10.46 27.33 L10.45 27.50 L10.46 27.67 L10.48 27.84 L10.53 28.01 L10.58 28.17 L10.66 28.32 L10.74 28.47 L10.85 28.61 L10.96 28.74 L11.09 28.85 L11.23 28.96 L11.38 29.04 L11.53 29.12 L11.69 29.17 L11.86 29.22 L12.03 29.24 L12.20 29.25 L12.37 29.24 L12.54 29.22 L12.71 29.17 L12.87 29.12 L13.02 29.04 L13.17 28.96 L13.31 28.85 L13.44 28.74 L13.55 28.61 L13.66 28.47 L13.74 28.32 L13.82 28.17 L13.87 28.01 L13.92 27.84 L13.94 27.67 L13.95 27.50 L13.94 27.33 L13.92 27.16Z"/>`;
  const BRIC = "'Space Grotesk', sans-serif", MONO = "'JetBrains Mono', ui-monospace, monospace";
  const glyph = (x, y, s, fill) => `<g transform="translate(${x} ${y}) scale(${s})" fill="${fill}">${GLYPH}</g>`;
  // Fit a line to a target width using an estimated advance, then let textLength nudge it exactly.
  function line(t, x, y, maxW, maxSize, fill, font = BRIC, weight = 800, anchor = "start", adv = 0.56) {
    const size = Math.min(maxSize, maxW / Math.max(1, t.length * adv)); const w = Math.min(maxW, t.length * size * adv);
    return `<text x="${x}" y="${y}" font-family="${font}" font-weight="${weight}" font-size="${size.toFixed(1)}" fill="${fill}" text-anchor="${anchor}" textLength="${w.toFixed(1)}" lengthAdjust="spacingAndGlyphs">${esc(t)}</text>`;
  }
  function wrap(text, maxChars) {
    // Prefer whole sentences per line when each one fits ("Soft life." / "Hard KPIs.")
    const sent = text.split(/(?<=[.!?])\s+/);
    if (sent.length > 1 && sent.every((t) => t.length <= maxChars)) return sent.slice(0, 6);
    const words = text.split(/\s+/); const lines = []; let cur = "";
    words.forEach((w) => { if ((cur + " " + w).trim().length > maxChars && cur) { lines.push(cur); cur = w; } else cur = (cur + " " + w).trim(); });
    if (cur) lines.push(cur); return lines.slice(0, 6);
  }
  const LAYOUTS = {
    poster: {
      name: "Poster stack", desc: "huge stacked bold sans-serif lines filling the back, last line in the accent colour",
      chest: (s, c) => { const L = wrap(s, 18).slice(0, 2); return L.map((l, i) => line(l, 120, 50 + i * 34, 200, 34, i === L.length - 1 && L.length > 1 ? c.accent : c.ink, BRIC, 800, "middle")).join("") + line("BATHTUB CEOs — EST. ANYWHERE", 120, 108, 150, 10, c.ink, MONO, 500, "middle", 0.62); },
      back: (s, c) => { const L = wrap(s, 11); const lh = Math.min(70, 250 / L.length); return line("BATHTUB CEOs ——— STUDIO", 10, 16, 220, 12, c.ink, MONO, 500, "start", 0.62) + L.map((l, i) => line(l, 10, 34 + lh * (i + 0.86), 220, lh * 1.05, i === L.length - 1 ? c.accent : c.ink)).join(""); },
    },
    terminal: {
      name: "Terminal", desc: "monospace command-line text with a '>' prompt and a solid block cursor in the accent colour",
      chest: (s, c) => line("> " + s.toLowerCase(), 20, 66, 200, 18, c.ink, MONO, 500, "start", 0.6) + `<rect x="${Math.min(222, 20 + Math.min(200, (s.length + 2) * 18 * 0.6) + 4)}" y="50" width="9" height="20" fill="${c.accent}"/>`,
      back: (s, c) => { const L = wrap(s.toLowerCase(), 14); return line("founder@bathtub:~$ run --empire", 10, 20, 220, 12, c.accent, MONO, 500, "start", 0.6) + L.map((l, i) => line("> " + l, 10, 70 + i * 40, 220, 30, c.ink, MONO, 500, "start", 0.6)).join("") + `<rect x="12" y="${78 + L.length * 40 - 24}" width="18" height="28" fill="${c.accent}"/>` + line("1 HUMAN // 100 AGENTS // 0 CUBICLES", 10, 292, 220, 11, c.ink, MONO, 500, "start", 0.62); },
    },
    badge: {
      name: "Badge", desc: "the BATHTUB CEOs tub-and-spark icon above the slogan in a centred badge composition",
      chest: (s, c) => { const L = wrap(s, 16).slice(0, 2); return glyph(8, 14, 1.45, c.accent) + L.map((l, i) => line(l, 104, 52 + i * 30, 130, 28, c.ink)).join(""); },
      back: (s, c) => { const L = wrap(s, 13).slice(0, 3); return glyph(54, 6, 2.0, c.accent) + L.map((l, i) => line(l, 120, 168 + i * 42, 210, 42, c.ink, BRIC, 800, "middle")).join("") + line("EST. ANYWHERE · DROP 002 CONCEPT", 120, 292, 190, 11, c.ink, MONO, 500, "middle", 0.62); },
    },
    minimal: {
      name: "Minimal", desc: "small, quiet monospace text on the chest and a tiny icon, lots of negative space",
      chest: (s, c) => glyph(18, 30, 0.6, c.accent) + line(s, 62, 66, 150, 13, c.ink, MONO, 500, "start", 0.6),
      back: (s, c) => line("BATHTUB CEOs", 120, 30, 120, 14, c.ink, MONO, 500, "middle", 0.62) + line(s, 120, 52, 200, 12, c.ink, MONO, 500, "middle", 0.6),
    },
  };
    return { LAYOUTS, line, wrap, glyph };
  })();
  // Catalogue quote tees: art ids resolve to a layout + line from BC_DATA.QUOTES.
  const artOf = (id) => {
    if (ART[id]) return ART[id];
    const q = root.BC_DATA && root.BC_DATA.QUOTES && root.BC_DATA.QUOTES[id];
    if (!q) throw new Error(`Unknown artwork: ${id}`);
    const L = QUOTE.LAYOUTS[q.layout];
    return (ART[id] = { chest: (c) => L.chest(q.text, c), back: (c) => L.back(q.text, c) });
  };

  const CANVAS = { chest: [240, 120], back: [240, 300] };

  /** Standalone print artwork SVG (transparent background). */
  function artworkSVG(artId, side, color, { px = null } = {}) {
    const [w, h] = CANVAS[side];
    const c = { ink: color.ink, accent: color.accent, bg: color.hex };
    const body = artOf(artId)[side](c);
    const size = px ? `width="${px}" height="${Math.round((px * h) / w)}"` : "";
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" ${size}>${body}</svg>`;
  }

  /* ------------------------------------------------------------------------
     GARMENTS — silhouettes on a 400×460 canvas.
     ---------------------------------------------------------------------- */
  const G = {
    tee: {
      body: "M136 38C154 66 246 66 264 38L326 58C340 63 350 70 356 80L396 150 344 180 318 140 320 438C250 446 150 446 80 438L82 140 56 180 4 150 44 80C50 70 60 63 74 58Z",
      front: (f) => `<path d="M136 38Q200 22 264 38C246 66 154 66 136 38Z" fill="${shade(f, -28)}"/><path d="M136 38C154 66 246 66 264 38" fill="none" stroke="${shade(f, -14)}" stroke-width="9"/>`,
      back: (f) => `<path d="M136 38C160 50 240 50 264 38" fill="none" stroke="${shade(f, -14)}" stroke-width="9"/>`,
      seams: "M74 58Q94 100 82 140M326 58Q306 100 318 140M10 146L52 172M390 146L348 172M84 428C150 436 250 436 316 428",
      folds: "M120 230c10 60 6 120 0 180M286 250c-8 50-4 110 4 160M90 160c20 10 30 30 34 60",
      place: { front: [200, 92, 150, "chest"], back: [200, 82, 196, "back"] },
    },
    hoodie: {
      body: "M128 62L272 62 330 84C352 94 362 112 366 140L386 392 338 402 316 190 316 404 84 404 84 190 62 402 14 392 34 140C38 112 48 94 70 84Z",
      front: (f) => `<path d="M120 70C118 20 160 2 200 2S282 20 280 70C262 92 232 104 200 104S138 92 120 70Z" fill="${shade(f, -8)}"/><path d="M146 64C150 32 176 22 200 22S250 32 254 64C238 82 220 90 200 90S162 82 146 64Z" fill="${shade(f, -42)}"/>
        <path d="M188 98L184 168M212 98L216 168" stroke="${shade(f, 30)}" stroke-width="4" stroke-linecap="round"/><rect x="180" y="166" width="7" height="14" rx="2" fill="${shade(f, -30)}"/><rect x="213" y="166" width="7" height="14" rx="2" fill="${shade(f, -30)}"/>
        <path d="M140 300L260 300Q268 340 292 388L108 388Q132 340 140 300Z" fill="${shade(f, -4)}" stroke="${shade(f, -18)}" stroke-width="2"/>`,
      back: (f) => `<path d="M120 70C116 26 160 8 200 8S284 26 280 70C270 120 236 150 200 152S130 120 120 70Z" fill="${shade(f, -6)}" stroke="${shade(f, -16)}" stroke-width="2"/><path d="M200 10V150" stroke="${shade(f, -16)}" stroke-width="2"/>`,
      extra: (f) => `<rect x="84" y="400" width="232" height="36" rx="4" fill="${shade(f, -10)}"/><path d="M14 392L62 402 60 432 12 422Z M386 392L338 402 340 432 388 422Z" fill="${shade(f, -10)}"/>`,
      seams: "M70 84Q92 130 84 190M330 84Q308 130 316 190M90 412h220M90 420h220",
      folds: "M110 240c6 40 4 90 -2 140M292 240c-6 40-4 90 2 140M40 200c4 60 10 120 14 180",
      place: { front: [200, 188, 140, "chest"], back: [200, 172, 168, "back"] },
    },
    robe: {
      body: "M124 40L276 40 344 70C360 78 368 92 372 108L398 262 338 274 318 170 326 446 74 446 82 170 62 274 2 262 28 108C32 92 40 78 56 70Z",
      front: (f) => `<path d="M150 40Q200 34 250 40C230 110 210 180 200 232C190 180 170 110 150 40Z" fill="${shade(f, -34)}"/>
        <path d="M250 40C238 90 214 170 206 236L232 236C238 170 262 92 278 44Z" fill="${shade(f, -7)}" stroke="${shade(f, -16)}" stroke-width="1.5"/>
        <path d="M150 40C162 92 186 170 194 236L168 236C162 170 138 92 122 44Z" fill="${shade(f, -5)}" stroke="${shade(f, -16)}" stroke-width="1.5"/>
        <rect x="80" y="236" width="240" height="20" rx="3" fill="${shade(f, -9)}"/><rect x="208" y="232" width="24" height="28" rx="5" fill="${shade(f, -13)}"/>
        <path d="M212 256L200 334 214 336 226 258ZM228 256L246 330 260 326 236 254Z" fill="${shade(f, -9)}"/>
        <rect x="96" y="296" width="74" height="64" rx="6" fill="none" stroke="${shade(f, -16)}" stroke-width="2"/><rect x="230" y="296" width="74" height="64" rx="6" fill="none" stroke="${shade(f, -16)}" stroke-width="2"/>`,
      back: (f) => `<path d="M124 40Q200 60 276 40L276 54Q200 76 124 54Z" fill="${shade(f, -10)}"/>`,
      extra: (f) => `<path d="M4 250L62 262 60 278 2 266ZM396 250L338 262 340 278 398 266Z" fill="${shade(f, -10)}"/>`,
      seams: "M56 70Q86 120 82 170M344 70Q314 120 318 170M80 436C160 442 240 442 320 436",
      folds: "M110 270c4 50 2 110-4 160M290 270c-4 50-2 110 4 160M200 260v180",
      place: { front: [267, 304, 48, "chest", 60, 120], back: [200, 70, 176, "back"] },
    },
    cap: {
      body: "M86 290C86 150 140 96 200 96S314 150 314 290Z",
      front: (f) => `<path d="M70 292C120 276 280 276 330 292C340 318 316 340 200 342C84 340 60 318 70 292Z" fill="${shade(f, -12)}"/><path d="M80 300C130 292 270 292 320 300" stroke="${shade(f, -24)}" stroke-width="2" fill="none"/>`,
      back: (f) => `<path d="M168 290C168 244 232 244 232 290Z" fill="${shade(f, -42)}"/><rect x="156" y="270" width="88" height="14" rx="4" fill="${shade(f, -16)}"/><circle cx="172" cy="277" r="2.5" fill="${shade(f, 30)}"/><circle cx="184" cy="277" r="2.5" fill="${shade(f, 30)}"/><circle cx="196" cy="277" r="2.5" fill="${shade(f, 30)}"/>`,
      extra: (f) => `<circle cx="200" cy="98" r="8" fill="${shade(f, -12)}"/><circle cx="150" cy="150" r="3" fill="${shade(f, -30)}"/><circle cx="250" cy="150" r="3" fill="${shade(f, -30)}"/>`,
      seams: "M200 98C160 132 140 200 136 290M200 98C240 132 260 200 264 290M86 288C150 280 250 280 314 288",
      folds: "",
      place: { front: [200, 152, 150, "chest"], back: [200, 176, 60, "back", 60, 120] },
    },
  };

  function placeArt(artId, side, color, garment) {
    // [centre x, top y, width, artwork side, optional crop x, crop width]
    const [x, y, w, artSide, cropX = 0, cropW = CANVAS[artSide][0]] = G[garment].place[side];
    const body = artOf(artId)[artSide]({ ink: color.ink, accent: color.accent, bg: color.hex });
    const s = w / cropW;
    return `<g transform="translate(${x - w / 2} ${y}) scale(${s}) translate(${-cropX} 0)">${body}</g>`;
  }

  /** Full garment mockup SVG. side: "front" | "back" */
  function mockupSVG(product, color, side = "front", opts = {}) {
    const g = G[product.type]; const f = color.hex; const id = "m" + (++uid);
    const art = opts.blank ? "" : placeArt(product.art, side, color, product.type);
    const label = `${product.name} — ${color.name}, ${side} (vector mockup)`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 460" role="img" aria-label="${esc(label)}">
      <defs>
        <linearGradient id="${id}l" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".16"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".2"/></linearGradient>
        <radialGradient id="${id}r" cx=".5" cy=".35" r=".7"><stop offset="0" stop-color="#fff" stop-opacity=".07"/><stop offset="1" stop-color="#000" stop-opacity=".14"/></radialGradient>
        <clipPath id="${id}c"><path d="${g.body}"/></clipPath>
      </defs>
      ${side === "back" && product.type === "cap" ? `<path d="M76 300C120 286 280 286 324 300 320 312 80 312 76 300Z" fill="${shade(f, -20)}"/>` : ""}
      ${product.type === "hoodie" && side === "back" ? "" : ""}
      <path d="${g.body}" fill="${f}"/>
      ${g.extra ? g.extra(f) : ""}
      <g clip-path="url(#${id}c)">${art}</g>
      ${side === "front" ? g.front(f) : g.back(f)}
      <path d="${g.seams}" fill="none" stroke="${shade(f, -18)}" stroke-width="1.6" stroke-dasharray="3 3" opacity=".8"/>
      ${g.folds ? `<path d="${g.folds}" fill="none" stroke="#000" stroke-opacity=".05" stroke-width="16" stroke-linecap="round" clip-path="url(#${id}c)"/>` : ""}
      <path d="${g.body}" fill="url(#${id}l)"/>
      <path d="${g.body}" fill="url(#${id}r)"/>
    </svg>`;
  }

  /** Photo for a product/colour/side if one has been rendered (window.BC_IMG), else null. */
  function photoOf(product, color, side = "front") {
    const P = (root.BC_IMG && root.BC_IMG.product) || {};
    return P[`${product.id}:${color.id}:${side}`] || null;
  }
  /** Realistic Higgsfield render when available; otherwise the vector mockup. */
  function visual(product, color, side = "front", { eager = false } = {}) {
    const src = photoOf(product, color, side);
    if (!src) return mockupSVG(product, color, side);
    const alt = `${product.name} — ${color.name}, ${side} (AI product render)`;
    return `<img class="mk-photo" src="${esc(src)}" alt="${esc(alt)}" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async" draggable="false">`;
  }

  root.BC_MOCKUPS = { mockupSVG, artworkSVG, visual, photoOf, ART, CANVAS, QUOTE, shade, esc };
})(typeof window !== "undefined" ? window : globalThis);
