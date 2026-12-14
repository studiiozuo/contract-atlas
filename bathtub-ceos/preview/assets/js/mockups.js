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

  const CANVAS = { chest: [240, 120], back: [240, 300] };

  /** Standalone print artwork SVG (transparent background). */
  function artworkSVG(artId, side, color, { px = null } = {}) {
    const [w, h] = CANVAS[side];
    const c = { ink: color.ink, accent: color.accent, bg: color.hex };
    const body = ART[artId][side](c);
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
    const body = ART[artId][artSide]({ ink: color.ink, accent: color.accent, bg: color.hex });
    const s = w / cropW;
    return `<g transform="translate(${x - w / 2} ${y}) scale(${s}) translate(${-cropX} 0)">${body}</g>`;
  }

  /** Full garment mockup SVG. side: "front" | "back" */
  function mockupSVG(product, color, side = "front", opts = {}) {
    const g = G[product.type]; const f = color.hex; const id = "m" + (++uid);
    const art = opts.blank ? "" : placeArt(product.art, side, color, product.type);
    const label = `${product.name} — ${color.name}, ${side} (draft mockup)`;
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
    const alt = `${product.name} — ${color.name}, ${side} (AI-rendered draft mockup)`;
    return `<img class="mk-photo" src="${esc(src)}" alt="${esc(alt)}" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async" draggable="false">`;
  }

  root.BC_MOCKUPS = { mockupSVG, artworkSVG, visual, photoOf, ART, CANVAS, shade, esc };
})(typeof window !== "undefined" ? window : globalThis);
