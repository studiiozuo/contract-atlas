/* ==========================================================================
   BATHTUB CEOs — Editorial scene illustrations (vector placeholders)
   --------------------------------------------------------------------------
   These SVG scenes stand in for campaign photography until real imagery is
   produced (Higgsfield campaign shoot = Phase Five, needs founder approval
   because it spends credits). Drop a file at assets/campaign/<id>.webp and
   the page will prefer it automatically (see app.js → campaignImage()).
   Safety note: the bathtub scene is smartphone-only — no cables, chargers
   or plugged-in devices near water.
   ========================================================================== */
(function (root) {
  "use strict";
  const L = "#C4FF00", P = "#F4F4F0", C = "#929292", O = "#090909";
  const svg = (vb, body, label, extra = "") => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" preserveAspectRatio="xMidYMid slice" role="img" aria-label="${label}" ${extra}>${body}</svg>`;

  /* ------------------------------ HERO ---------------------------------- */
  function hero() {
    let lights = "";
    const rnd = (i) => ((Math.sin(i * 91.7) * 43758.5453) % 1 + 1) % 1;
    const towers = [[560, 360, 46], [612, 300, 38], [656, 400, 30], [690, 250, 52], [748, 330, 40], [792, 280, 34], [830, 380, 44], [878, 320, 40]];
    let sky = "";
    towers.forEach(([x, y, w], t) => {
      sky += `<rect x="${x}" y="${y}" width="${w}" height="${640 - y}" fill="#141414"/>`;
      for (let r = y + 14; r < 620; r += 16) for (let c = x + 6; c < x + w - 6; c += 10) {
        const k = rnd(t * 1000 + r * 7 + c); if (k > 0.78) lights += `<rect x="${c}" y="${r}" width="4" height="6" fill="${k > 0.95 ? L : "#d9d4b8"}" opacity="${k > 0.95 ? 0.9 : 0.35}"/>`;
      }
    });
    let bubbles = "";
    for (let i = 0; i < 70; i++) {
      const x = 170 + rnd(i) * 720, y = 556 - rnd(i + 99) * 16 + (x > 540 && x < 700 ? -10 : 0), r = 8 + rnd(i + 7) * 16;
      bubbles += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}" fill="url(#hbub)"/>`;
    }
    for (let i = 0; i < 14; i++) { const x = 200 + rnd(i + 300) * 660, y = 470 + rnd(i + 400) * 60; bubbles += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(3 + rnd(i) * 6).toFixed(1)}" fill="none" stroke="${P}" stroke-opacity=".5" stroke-width="1.2"/>`; }

    const body = `
    <defs>
      <linearGradient id="hbg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0c0c0c"/><stop offset="1" stop-color="#050505"/></linearGradient>
      <linearGradient id="hsky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0a0b08"/><stop offset=".7" stop-color="#1a2008"/><stop offset="1" stop-color="#2b3a06"/></linearGradient>
      <linearGradient id="htub" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f7f7f3"/><stop offset=".55" stop-color="#d6d6d0"/><stop offset="1" stop-color="#8d8d88"/></linearGradient>
      <linearGradient id="hrim" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".5" stop-color="#bdbdb8"/><stop offset="1" stop-color="#6f6f6b"/></linearGradient>
      <linearGradient id="hchrome" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#5c5c5c"/><stop offset=".35" stop-color="#f2f2f2"/><stop offset=".6" stop-color="#8a8a8a"/><stop offset="1" stop-color="#d9d9d9"/></linearGradient>
      <radialGradient id="hbub" cx=".35" cy=".3" r=".75"><stop offset="0" stop-color="#ffffff"/><stop offset=".6" stop-color="#e9e9e4"/><stop offset="1" stop-color="#b9b9b3"/></radialGradient>
      <radialGradient id="hglow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="${L}" stop-opacity=".55"/><stop offset=".35" stop-color="${L}" stop-opacity=".16"/><stop offset="1" stop-color="${L}" stop-opacity="0"/></radialGradient>
      <linearGradient id="hscreen" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#eaff9a"/><stop offset="1" stop-color="${L}"/></linearGradient>
      <linearGradient id="hfloor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#121212"/><stop offset="1" stop-color="#070707"/></linearGradient>
      <clipPath id="hwin"><path d="M520 640V250a210 210 0 0 1 420 0v390z"/></clipPath>
    </defs>
    <rect width="1000" height="1000" fill="url(#hbg)"/>
    <!-- wall panelling -->
    <g stroke="#1a1a1a" stroke-width="2">${Array.from({ length: 12 }, (_, i) => `<path d="M${i * 90} 0v760"/>`).join("")}</g>
    <!-- arched window with night skyline -->
    <g clip-path="url(#hwin)"><rect x="500" y="20" width="460" height="640" fill="url(#hsky)"/><circle cx="860" cy="150" r="34" fill="#e9f5c4" opacity=".85"/>${sky}${lights}</g>
    <path d="M520 640V250a210 210 0 0 1 420 0v390" fill="none" stroke="url(#hchrome)" stroke-width="10"/>
    <path d="M730 40v600M520 420h420" stroke="#2b2b2b" stroke-width="6"/>
    <!-- floor -->
    <rect y="760" width="1000" height="240" fill="url(#hfloor)"/>
    <g stroke="#1c1c1c" stroke-width="2">${Array.from({ length: 9 }, (_, i) => `<path d="M500 760L${-500 + i * 250} 1000"/>`).join("")}<path d="M0 820h1000M0 900h1000"/></g>
    <ellipse cx="530" cy="800" rx="420" ry="26" fill="#000" opacity=".7"/>
    <!-- phone glow on scene -->
    <circle cx="500" cy="330" r="340" fill="url(#hglow)"/>
    <!-- FIGURE (behind the tub's front wall) -->
    <!-- left arm resting on the rim (outside the scaled upper body) -->
    <path d="M236 450C206 480 186 520 176 548" stroke="#141414" stroke-width="42" stroke-linecap="round" fill="none"/>
    <circle cx="172" cy="552" r="17" fill="#232323"/>
    <g transform="translate(-40 -130) scale(1.15)">
      <path d="M214 640C214 520 236 478 292 468H340C394 478 412 520 412 640Z" fill="#141414"/>
      <path d="M252 474C246 440 268 424 300 424S352 440 346 474C330 490 270 490 252 474Z" fill="#1c1c1c"/>
      ${"" /* chest print on hoodie */}
      <text x="276" y="530" font-family="Anton, Impact, sans-serif" font-size="26" fill="${L}" letter-spacing="1">CEO MODE</text>
      <rect x="282" y="538" width="40" height="5" rx="2.5" fill="${L}" opacity=".8"/>
      <!-- neck + head (profile facing the phone) -->
      <path d="M286 470L292 440H322L326 470Z" fill="#232323"/>
      <path d="M272 414C262 372 282 342 316 340C346 338 362 360 362 384L372 402 362 407C364 416 362 424 355 428C356 437 349 444 338 444L322 448C310 456 292 452 284 444Z" fill="#232323"/>
      <path d="M362 384L372 402 362 407C364 416 362 424 355 428C356 437 349 444 338 444" fill="none" stroke="${L}" stroke-width="3" stroke-linecap="round" opacity=".9"/>
      <!-- beanie -->
      <path d="M266 394C258 348 288 322 320 324C352 326 368 350 364 380C330 366 296 372 266 394Z" fill="#0e0e0e"/>
      <path d="M268 388C300 366 334 362 364 374" stroke="#262626" stroke-width="10" fill="none"/>
      <rect x="292" y="366" width="18" height="12" rx="2" fill="${L}" transform="rotate(-12 301 372)"/>
      <!-- right arm holding the phone -->
      <path d="M392 500L440 556" stroke="#141414" stroke-width="40" stroke-linecap="round"/>
      <path d="M440 556L466 452" stroke="#141414" stroke-width="34" stroke-linecap="round"/>
      <path d="M452 548L474 458" stroke="${L}" stroke-width="2.5" opacity=".55" stroke-linecap="round"/>
      <circle cx="468" cy="444" r="16" fill="#232323"/>
      <!-- phone -->
      <g transform="rotate(-14 470 404)">
        <rect x="446" y="356" width="50" height="94" rx="10" fill="#0a0a0a" stroke="url(#hchrome)" stroke-width="3"/>
        <rect x="451" y="364" width="40" height="78" rx="6" fill="url(#hscreen)"/>
        <rect x="456" y="372" width="30" height="7" rx="2" fill="${O}" opacity=".85"/>
        <rect x="456" y="384" width="22" height="4" rx="2" fill="${O}" opacity=".5"/>
        <rect x="456" y="394" width="30" height="16" rx="3" fill="${O}" opacity=".2"/>
        <rect x="456" y="414" width="30" height="16" rx="3" fill="${O}" opacity=".2"/>
      </g>
    </g>
    <g>
      <!-- legs: knees out of the water, sneakers up on the rim -->
      <path d="M520 560C540 500 600 470 640 486C676 500 690 530 700 556" fill="#141414"/>
      <path d="M640 490L850 528" stroke="#141414" stroke-width="44" stroke-linecap="round"/>
      <path d="M626 478L840 514" stroke="${L}" stroke-width="3" opacity=".7"/>
    </g>
    <!-- foam -->
    ${bubbles}
    <!-- TUB -->
    <path d="M168 574H898C898 690 846 758 726 758H340C222 758 168 690 168 574Z" fill="url(#htub)"/>
    <path d="M168 574H898C894 600 880 620 860 634H206C186 620 172 600 168 574Z" fill="#000" opacity=".08"/>
    <rect x="150" y="556" width="766" height="26" rx="13" fill="url(#hrim)"/>
    <text x="533" y="690" text-anchor="middle" font-family="Anton, Impact, sans-serif" font-size="30" letter-spacing="6" fill="#8d8d88" opacity=".55">BATHTUB CEOs</text>
    <!-- claw feet -->
    <path d="M262 740C252 770 236 786 226 800H262L286 752ZM804 740C814 770 830 786 840 800H804L780 752Z" fill="url(#hchrome)"/>
    <!-- sneakers on rim -->
    <g transform="translate(840 488) rotate(-8)">
      <path d="M0 40C0 14 18 0 40 2C62 4 76 18 94 26C108 32 112 44 110 54H0Z" fill="${P}"/>
      <path d="M0 50H110V58C110 62 106 64 100 64H6C2 64 0 62 0 58Z" fill="${L}"/>
      <path d="M30 16L52 34M42 10L62 28" stroke="#bdbdb8" stroke-width="3"/>
    </g>
    <!-- steam -->
    <g fill="none" stroke="${P}" stroke-width="3" stroke-linecap="round" opacity=".35">
      <path class="steam s1" d="M560 520c-14-24 14-38 0-62s14-38 0-62"/>
      <path class="steam s2" d="M760 520c-14-24 14-38 0-62s14-38 0-62"/>
      <path class="steam s3" d="M680 500c-12-20 12-32 0-52s12-32 0-52"/>
    </g>
    <!-- chrome freestanding tap (no electrics anywhere near water) -->
    <path d="M928 760V470c0-30-22-44-46-44s-40 16-40 38" fill="none" stroke="url(#hchrome)" stroke-width="12" stroke-linecap="round"/>
    <rect x="910" y="752" width="36" height="12" rx="4" fill="url(#hchrome)"/>`;
    return svg("0 0 1000 1000", body, "Illustration: a young founder in streetwear relaxing in a clawfoot bathtub, sneakers up on the rim, running their business from a smartphone");
  }

  /* ---------------------------- OFFICES ---------------------------------- */
  const sceneDefs = `<defs><radialGradient id="sg" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="${L}" stop-opacity=".45"/><stop offset="1" stop-color="${L}" stop-opacity="0"/></radialGradient>
    <linearGradient id="sch" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#4d4d4d"/><stop offset=".4" stop-color="#eaeaea"/><stop offset=".7" stop-color="#7d7d7d"/><stop offset="1" stop-color="#cfcfcf"/></linearGradient></defs>`;
  const bg = (a, b) => `<defs><linearGradient id="bg-${a.slice(1)}${b.slice(1)}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="1200" height="800" fill="url(#bg-${a.slice(1)}${b.slice(1)})"/>`;
  const skyline = (y, fill, seed = 1) => { let d = `M0 800V${y}`; let x = 0; let i = seed; while (x < 1200) { const w = 40 + ((i * 37) % 70), h = 40 + ((i * 53) % 180); d += `H${x}V${y - h}H${x + w}`; x += w + 6; i++; } return `<path d="${d}V800Z" fill="${fill}"/>`; };
  const windows = (x0, y0, x1, y1, seed) => { let o = ""; for (let x = x0; x < x1; x += 22) for (let y = y0; y < y1; y += 26) { const k = Math.abs(Math.sin(x * 12.9 + y * 78.2 + seed)) ; if (k > 0.86) o += `<rect x="${x}" y="${y}" width="8" height="10" fill="${k > 0.97 ? L : "#e8e2c4"}" opacity="${k > 0.97 ? 0.9 : 0.4}"/>`; } return o; };

  const OFFICE_ART = {
    bathtub: () => bg("#101010", "#060606") + `<g stroke="#1b1b1b" stroke-width="2">${Array.from({ length: 16 }, (_, i) => `<path d="M${i * 80} 0v800M0 ${i * 80}h1200"/>`).join("")}</g>
      <circle cx="860" cy="420" r="380" fill="url(#sg)" opacity=".5"/>
      <path d="M560 520H1140C1140 640 1090 700 980 700H720C610 700 560 640 560 520Z" fill="${P}" opacity=".92"/><rect x="540" y="500" width="620" height="28" rx="14" fill="url(#sch)"/>
      <path d="M640 700l-14 40h26l14-30M1080 700l14 40h-26l-14-30" fill="url(#sch)"/>
      ${Array.from({ length: 26 }, (_, i) => `<circle cx="${580 + ((i * 97) % 560)}" cy="${500 - ((i * 31) % 34)}" r="${12 + ((i * 7) % 18)}" fill="${P}"/>`).join("")}
      <g fill="none" stroke="${P}" stroke-width="4" opacity=".25"><path d="M760 470c-18-30 18-50 0-80s18-50 0-80"/><path d="M940 470c-18-30 18-50 0-80s18-50 0-80"/></g>`,
    car: () => bg("#0d0f14", "#050505") + `${Array.from({ length: 22 }, (_, i) => `<circle cx="${(i * 173) % 1200}" cy="${180 + ((i * 61) % 260)}" r="${14 + ((i * 13) % 40)}" fill="${i % 5 === 0 ? L : i % 3 === 0 ? "#ffb070" : P}" opacity="${0.06 + ((i * 7) % 10) / 70}"/>`).join("")}
      <path d="M0 520C300 470 900 470 1200 520V800H0Z" fill="#0b0b0b"/><path d="M0 520C300 470 900 470 1200 520" stroke="url(#sch)" stroke-width="4" fill="none"/>
      <path d="M0 40C400 0 800 0 1200 40" stroke="#1d1d1d" stroke-width="60" fill="none"/>
      <circle cx="330" cy="640" r="190" fill="none" stroke="#1d1d1d" stroke-width="34"/><circle cx="330" cy="640" r="190" fill="none" stroke="url(#sch)" stroke-width="3" opacity=".6"/><circle cx="330" cy="640" r="44" fill="#151515"/>
      <rect x="760" y="560" width="250" height="140" rx="18" fill="#121212" stroke="#2a2a2a" stroke-width="3"/><rect x="780" y="580" width="210" height="100" rx="10" fill="${L}" opacity=".14"/>
      <text x="800" y="625" font-family="JetBrains Mono, monospace" font-size="22" fill="${L}">PARKED ✓</text><text x="800" y="660" font-family="JetBrains Mono, monospace" font-size="16" fill="${C}">ENGINE OFF</text>`,
    rooftop: () => bg("#0c0d09", "#1d2409") + `<circle cx="900" cy="300" r="120" fill="${L}" opacity=".85"/><circle cx="900" cy="300" r="300" fill="url(#sg)"/>
      ${skyline(620, "#121410", 3)}${windows(0, 440, 1200, 640, 2)}
      <path d="M0 640H1200V800H0Z" fill="#0a0a0a"/><g stroke="url(#sch)" stroke-width="4"><path d="M0 600H1200"/>${Array.from({ length: 25 }, (_, i) => `<path d="M${i * 50} 600v40"/>`).join("")}</g>
      <g fill="#0b0b0b"><rect x="160" y="250" width="110" height="140" rx="8"/><path d="M150 250h130l-65-60z"/><path d="M175 390l-15 210h10l25-210zM255 390l15 210h-10l-25-210z"/></g>`,
    beach: () => bg("#0b0f0e", "#141407") + `<circle cx="600" cy="460" r="160" fill="${L}"/><circle cx="600" cy="460" r="420" fill="url(#sg)"/>
      <rect y="460" width="1200" height="340" fill="#0a0b09"/>${Array.from({ length: 9 }, (_, i) => `<path d="M${-40 + (i % 2) * 40} ${490 + i * 32}q50-12 100 0t100 0t100 0t100 0t100 0t100 0t100 0t100 0t100 0t100 0t100 0t100 0t100 0" fill="none" stroke="${i < 3 ? L : P}" stroke-opacity="${0.5 - i * 0.045}" stroke-width="3"/>`).join("")}
      <g fill="#060606"><path d="M180 800C200 640 230 480 270 330l14 4C250 480 226 640 214 800Z"/><path d="M276 332c-60-40-140-40-190 0 60-8 120 0 190 0zM276 332c40-60 120-80 190-60-70 10-130 30-190 60zM276 332c-20-70-80-110-150-110 60 30 110 70 150 110zM276 332c70-20 150 0 190 50-60-30-120-40-190-50z"/></g>`,
    coffee: () => bg("#140f0b", "#080706") + `<g stroke="#2a221b" stroke-width="10"><rect x="80" y="60" width="1040" height="440" fill="#0d0c0b"/><path d="M426 60v440M773 60v440M80 280h1040"/></g>
      ${skyline(500, "#16130f", 7)}<g stroke="${P}" stroke-opacity=".18" stroke-width="2">${Array.from({ length: 50 }, (_, i) => `<path d="M${100 + ((i * 97) % 1000)} ${80 + ((i * 53) % 380)}l-8 26"/>`).join("")}</g>
      <rect y="560" width="1200" height="240" fill="#2a1f16"/><rect y="560" width="1200" height="10" fill="#3b2c1f"/>
      <g transform="translate(760 420)"><path d="M0 40h150l-16 110c-2 12-12 20-24 20H40c-12 0-22-8-24-20Z" fill="${P}"/><path d="M150 64c40 0 40 60 0 60" fill="none" stroke="${P}" stroke-width="12"/><rect x="0" y="30" width="150" height="16" rx="4" fill="#e6e4dc"/><text x="75" y="116" text-anchor="middle" font-family="Anton, Impact" font-size="30" fill="${O}">CEO</text><ellipse cx="80" cy="176" rx="110" ry="12" fill="#000" opacity=".4"/></g>
      <g fill="none" stroke="${P}" stroke-width="4" opacity=".35"><path d="M800 400c-12-20 12-34 0-54s12-34 0-54"/><path d="M860 400c-12-20 12-34 0-54s12-34 0-54"/></g>`,
    airport: () => bg("#0b0d10", "#060606") + `<rect x="0" y="40" width="1200" height="500" fill="#0e1116"/><g stroke="#1e232b" stroke-width="8">${Array.from({ length: 7 }, (_, i) => `<path d="M${i * 200} 40v500"/>`).join("")}<path d="M0 40h1200M0 540h1200"/></g>
      <path d="M0 470H1200V540H0Z" fill="#101318"/><g transform="translate(330 300) rotate(-8)"><path d="M0 40C0 30 20 20 60 20H520C560 20 590 34 600 40C590 46 560 60 520 60H60C20 60 0 50 0 40Z" fill="#cfd3d8"/><path d="M240 40L380-80H420L340 40ZM240 40L380 160H420L340 40ZM20 30L-20-30H10L80 30Z" fill="#9aa0a8"/><path d="M80 34h400" stroke="#6d737b" stroke-width="4" stroke-dasharray="14 10"/></g>
      <rect x="140" y="580" width="920" height="170" rx="14" fill="#090909" stroke="#2a2a2a" stroke-width="4"/>
      ${["GATE  DEST        STATUS", "B12   ANYWHERE    ON TIME", "B14   BOARDROOM   BOARDING"].map((r, i) => `<text x="180" y="${630 + i * 42}" font-family="JetBrains Mono, monospace" font-size="28" fill="${i === 0 ? C : i === 1 ? L : P}" xml:space="preserve">${r}</text>`).join("")}`,
    bedroom: () => bg("#0b0b12", "#060608") + `<rect x="700" y="80" width="380" height="420" fill="#0d1020" stroke="#22263a" stroke-width="12"/><path d="M890 80v420M700 290h380" stroke="#22263a" stroke-width="8"/><circle cx="980" cy="180" r="46" fill="#eef5d6"/>${Array.from({ length: 30 }, (_, i) => `<circle cx="${710 + ((i * 89) % 360)}" cy="${90 + ((i * 47) % 400)}" r="1.6" fill="${P}" opacity=".6"/>`).join("")}
      <circle cx="600" cy="560" r="420" fill="url(#sg)" opacity=".35"/>
      <rect x="80" y="430" width="160" height="200" rx="18" fill="#15151c"/><rect x="200" y="500" width="840" height="150" rx="24" fill="#1a1a22"/><rect x="200" y="470" width="840" height="60" rx="24" fill="${P}" opacity=".9"/>
      <rect x="240" y="440" width="190" height="70" rx="30" fill="#e2e1da"/><path d="M200 650h840v40H200z" fill="#101015"/>
      <rect x="560" y="430" width="44" height="80" rx="9" fill="#0a0a0a" transform="rotate(20 582 470)"/><rect x="565" y="437" width="34" height="66" rx="6" fill="${L}" transform="rotate(20 582 470)"/>`,
    hotel: () => bg("#0f0d0a", "#070605") + `<rect x="140" y="40" width="920" height="560" fill="#0b0c10"/>${skyline(600, "#14161c", 11)}${windows(140, 260, 1060, 600, 5)}
      <path d="M140 40h920v560H140z" fill="none" stroke="url(#sch)" stroke-width="6"/><path d="M446 40v560M753 40v560" stroke="#22252c" stroke-width="6"/>
      <path d="M40 0C120 200 90 500 140 640H0V0ZM1160 0C1080 200 1110 500 1060 640H1200V0Z" fill="#2b2117"/>
      <rect y="640" width="1200" height="160" fill="#120f0c"/><g transform="translate(470 560)"><rect x="0" y="40" width="260" height="20" rx="6" fill="url(#sch)"/><path d="M30 40a100 70 0 0 1 200 0Z" fill="url(#sch)"/><circle cx="130" cy="-36" r="8" fill="url(#sch)"/><text x="130" y="110" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="18" fill="${C}">ROOM SERVICE · 2401</text></g>`,
  };
  function office(id) { return svg("0 0 1200 800", sceneDefs + OFFICE_ART[id](), `Illustrated ${id} office scene`).replace("xMidYMid slice", "xMidYMax slice"); }

  /* ---------------------------- FEED COVERS ------------------------------ */
  const COVERS = {
    grid: () => { let g = ""; for (let i = 0; i < 100; i++) g += `<rect x="${40 + (i % 20) * 16}" y="${70 + Math.floor(i / 20) * 16}" width="12" height="12" rx="2" fill="${i === 0 ? P : L}" opacity="${i === 0 ? 1 : 0.25 + ((i * 37) % 10) / 13}"/>`; return g + `<text x="40" y="250" font-family="Anton, Impact" font-size="40" fill="${P}">1 : 100</text>`; },
    phone: () => `<rect x="150" y="30" width="100" height="200" rx="22" fill="none" stroke="${P}" stroke-width="6"/><rect x="164" y="60" width="72" height="30" rx="8" fill="${L}"/><rect x="164" y="100" width="72" height="30" rx="8" fill="${P}" opacity=".25"/><rect x="164" y="140" width="72" height="30" rx="8" fill="${P}" opacity=".15"/><text x="200" y="270" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="16" fill="${C}">6.1" HQ</text>`,
    tub: () => `<circle cx="200" cy="150" r="120" fill="url(#cg)"/><path d="M70 150h260c0 60-40 90-100 90h-60c-60 0-100-30-100-90z" fill="${P}"/><rect x="60" y="138" width="280" height="18" rx="9" fill="${C}"/>${Array.from({ length: 10 }, (_, i) => `<circle cx="${90 + i * 24}" cy="${132 - (i % 3) * 6}" r="${10 + (i % 3) * 4}" fill="${P}"/>`).join("")}`,
    flow: () => ["DRAFT", "APPROVE", "SHIP"].map((s, i) => `<rect x="${30 + i * 120}" y="120" width="100" height="56" rx="12" fill="${i === 1 ? L : "none"}" stroke="${i === 1 ? L : P}" stroke-width="3"/><text x="${80 + i * 120}" y="154" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="14" fill="${i === 1 ? O : P}">${s}</text>${i < 2 ? `<path d="M${132 + i * 120} 148h16" stroke="${C}" stroke-width="3"/>` : ""}`).join("") + `<text x="200" y="230" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="12" fill="${C}">HUMAN IN THE LOOP</text>`,
    signal: () => Array.from({ length: 5 }, (_, i) => `<circle cx="200" cy="170" r="${30 + i * 34}" fill="none" stroke="${i === 0 ? L : P}" stroke-opacity="${1 - i * 0.18}" stroke-width="3"/>`).join("") + `<circle cx="200" cy="170" r="12" fill="${L}"/>`,
    cubes: () => { let g = ""; for (let r = 0; r < 3; r++) for (let k = 0; k < 4; k++) g += `<rect x="${70 + k * 66}" y="${60 + r * 60}" width="54" height="48" fill="none" stroke="${P}" stroke-opacity=".4" stroke-width="3"/>`; return g + `<path d="M50 40L350 260M350 40L50 260" stroke="${L}" stroke-width="10"/>`; },
    print: () => `<rect x="110" y="40" width="180" height="220" fill="none" stroke="${P}" stroke-width="2" stroke-dasharray="6 6"/><text x="200" y="130" text-anchor="middle" font-family="Anton, Impact" font-size="54" fill="${P}">DROP</text><text x="200" y="196" text-anchor="middle" font-family="Anton, Impact" font-size="70" fill="${L}">001</text><text x="200" y="240" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="11" fill="${C}">300 DPI · CMYK SAFE</text><path d="M100 30h20M100 30v20M300 30h-20M300 30v20M100 270h20M100 270v-20M300 270h-20M300 270v-20" stroke="${L}" stroke-width="3"/>`,
  };
  function cover(art, label) {
    return svg("0 0 400 300", `<defs><radialGradient id="cg" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="${L}" stop-opacity=".35"/><stop offset="1" stop-color="${L}" stop-opacity="0"/></radialGradient></defs><rect width="400" height="300" fill="#121212"/><g stroke="#1c1c1c">${Array.from({ length: 10 }, (_, i) => `<path d="M${i * 40} 0v300"/>`).join("")}</g>` + COVERS[art](), label);
  }

  root.BC_SCENES = { hero, office, cover };
})(typeof window !== "undefined" ? window : globalThis);
