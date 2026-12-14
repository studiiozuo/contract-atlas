/* ==========================================================================
   BATHTUB CEOs — CEO Studio (brand-building lab)
   01 Vibe Check   swipe lines to train the brand voice ("Brand DNA")
   02 Slogan Machine  remixes a phrase bank weighted by that DNA
   03 Drop Designer   live garment mockup + separate print-ready artwork SVG
   04 Pitch Board     saved concepts, hype votes, founder approval + audit log

   Everything runs locally in the browser (localStorage). The slogan engine is
   a deterministic phrase-bank remixer, NOT an AI model or external API.
   Nothing is published, priced or sent anywhere: approvals are recorded in a
   local audit log and map to the approvals queue in the WordPress build.
   ========================================================================== */
(function () {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const M = window.BC_MOCKUPS, D = window.BC_DATA;
  if (!M || !D) return;
  const esc = M.esc;
  const toast = (m, i) => (window.BC_TOAST ? window.BC_TOAST(m, i) : null);
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const store = {
    get(k, d) { try { const v = localStorage.getItem("bc.studio." + k); return v ? JSON.parse(v) : d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem("bc.studio." + k, JSON.stringify(v)); } catch {} },
  };

  /* ---------------- phrase bank ---------------- */
  const TONES = {
    savage:    { label: "Savage",    color: "#FF5A1F", archetype: "The Disruptor",        line: "Sharp, funny and a little rude to the status quo.", layout: "poster" },
    wholesome: { label: "Soft-life", color: "#FFB23F", archetype: "The Soft-Life Founder", line: "Calm, kind and quietly unstoppable.",                 layout: "badge" },
    techy:     { label: "Techy",     color: "#2E5BFF", archetype: "The Operator",          line: "Terminal-native. Ships at 2am. Talks in commands.",  layout: "terminal" },
    luxe:      { label: "Luxe",      color: "#0C0D10", archetype: "The Quiet Mogul",       line: "Understated flex. Bath salts and balance sheets.",  layout: "minimal" },
    absurd:    { label: "Absurd",    color: "#2BBFD1", archetype: "The Chaos Captain",     line: "Pure meme energy. Rubber duck on the cap table.",   layout: "poster" },
  };
  /* 65 complete, proofread lines (US spelling), 13 per tone. No blanks to fill. */
  const BANK = {
    savage: [
      "Fired my boss. Hired 100 agents.", "My commute is a hallway.", "Your 9-to-5 is my side quest.", "Cubicles are a choice.",
      "Out-shipped your whole department.", "I don't do meetings. I do launches.", "Corner office? I have a corner tub.", "Clocked out of clocking in.",
      "Your boss called. I'm the boss.", "Retired from the open-plan office.", "No dress code. No commute. No ceiling.",
      "Performance review: excellent. Reviewer: me.", "Two weeks' notice was my best launch.",
    ],
    wholesome: [
      "Soft life. Hard KPIs.", "Bubbles first. Board meeting second.", "Rest is a growth strategy.", "Slow mornings. Big empires.",
      "Kind founder, loud results.", "Hydrated, focused, funded.", "Building it in my pajamas.", "Bath bombs and business plans.",
      "Self-care is on the roadmap.", "Logged off at five. Still scaling.", "Warm water, clear head.", "Gentle hustle. Serious growth.",
      "Protect your peace. Ship anyway.",
    ],
    techy: [
      "> sudo run --empire", "Prompted, not managed.", "Ship. Sleep. Repeat.", "1 human // 100 agents", "while (true) { build(); }",
      "Deployed from the deep end.", "My team runs on tokens.", "git commit -m \"empire\"", "Zero bugs. Some bubbles.",
      "Automate the boring. Own the rest.", "Shipped it from my phone.", "My org chart is an API.", "Latency: low. Ambition: high.",
    ],
    luxe: [
      "Board meetings, bath salts.", "Quiet money. Loud bubbles.", "The penthouse is a state of mind.", "Private office. Public tub.",
      "Leverage looks good on me.", "Old money energy, new money tools.", "Marble tub. Margin focus.", "Exclusively remote.",
      "Robe by day. Equity by night.", "Taste is the moat.", "Owned, not rented.", "Silk robe, sharp numbers.", "Fine print, finer bubbles.",
    ],
    absurd: [
      "CEO of the deep end.", "Rubber duck, chief of staff.", "I take calls from the tub.", "Splash damage: intentional.",
      "Wet ink. Dry humor.", "My duck has a seat on the board.", "Pruney fingers, strong quarter.", "Foam is a business model.",
      "Board of directors: three ducks.", "I raised a round. Of bubbles.", "Shampoo, rinse, IPO.", "Tub first. Questions later.",
      "Bubbles are my love language.",
    ],
  };
  /* Keyword lines, used only when you type a keyword in the Studio (it fills {X}). */
  const KW_BANK = {
    savage: ["{X}: automated. Excuses: deprecated.", "I don't do meetings. I do {X}."],
    wholesome: ["Building {X} in my pajamas.", "Soft life. Serious {X}."],
    techy: ["> deploy {X} --prod", "{X}, now running on agents."],
    luxe: ["{X} House. Est. anywhere.", "Quiet money. Loud {X}."],
    absurd: ["{X}, bubble-backed.", "CEO of {X} and the deep end."],
  };
  const TOTAL = Object.values(BANK).reduce((n, l) => n + l.length, 0);

  let dna = store.get("dna", { savage: 1, wholesome: 1, techy: 1, luxe: 1, absurd: 1 });
  let swipes = store.get("swipes", 0);
  let board = store.get("board", []);
  let audit = store.get("audit", []);
  const saveAll = () => { store.set("dna", dna); store.set("swipes", swipes); store.set("board", board); store.set("audit", audit); };

  const pickWeighted = (w) => { const tot = Object.values(w).reduce((a, b) => a + b, 0); let r = Math.random() * tot; for (const [k, v] of Object.entries(w)) { if ((r -= v) <= 0) return k; } return "techy"; };
  /* No repeats: every line is shown once before any comes back (remembered on this device). */
  let seen = new Set(store.get("seen", []));
  const markSeen = (t) => { seen.add(t); if (seen.size >= TOTAL) seen = new Set([t]); store.set("seen", [...seen]); };
  function draw() {
    const fresh = (tone) => BANK[tone].filter((t) => !seen.has(t));
    let tone = pickWeighted(dna);
    if (!fresh(tone).length) tone = Object.keys(BANK).find((k) => fresh(k).length) || tone;
    const pool = fresh(tone).length ? fresh(tone) : BANK[tone];
    const text = pool[Math.floor(Math.random() * pool.length)];
    markSeen(text);
    return { tone, text };
  }
  function generate(n = 6, kw = "") {
    const out = [], word = kw.trim().replace(/\s+/g, " ").slice(0, 24);
    if (word) {
      const lines = Object.entries(KW_BANK).flatMap(([tone, l]) => l.map((t) => ({ tone, text: t.replace(/\{X\}/g, word) })));
      for (let i = 0; i < Math.min(2, n); i++) out.push(lines.splice(Math.floor(Math.random() * lines.length), 1)[0]);
    }
    while (out.length < n) { const s = draw(); if (!out.some((o) => o.text === s.text)) out.push(s); }
    return out;
  }
  const topTones = () => Object.entries(dna).sort((a, b) => b[1] - a[1]).map(([k]) => k);
  window.BC_STUDIO = { generate, TONES, TOTAL, BANK };
  const agentSay = (id, text) => window.BC_AGENT_SAY && window.BC_AGENT_SAY(id, text);

  /* Word reel: the old line rolls up and out, the new one rolls in word by word.
     Every frame shows real words (no random letters), and a newer spin cancels an older one. */
  function reveal(el, text) {
    if (!el) return;
    if (el.tagName === "INPUT" || el.tagName === "TEXTAREA") { el.value = text; return; }
    const token = (el._reel = (el._reel || 0) + 1);
    el.setAttribute("aria-label", text);
    const build = () => {
      if (token !== el._reel) return;
      el.classList.remove("is-out");
      el.innerHTML = text.split(" ").map((w, i) => `<span class="reel-w" aria-hidden="true"><span style="--i:${i}">${esc(w)}</span></span>`).join(" ");
      el.classList.remove("is-in"); void el.offsetWidth; el.classList.add("is-in");
    };
    if (reduced || !el.querySelector(".reel-w")) return build();
    el.classList.add("is-out");
    setTimeout(build, 200);
  }

  /* ---------------- slogan cards: home teaser + CEO Tools tab ---------------- */
  $$("[data-spin-slogan]").forEach((btn) => {
    const out = $(btn.dataset.spinSlogan);
    const card = btn.closest("[data-slogan-card]") || btn.parentElement;
    const tag = $("[data-spin-tone]", card), count = $("[data-spin-count]", card), copy = $("[data-spin-copy]", card);
    let current = out.textContent.trim();
    const paint = (s) => {
      if (tag) tag.textContent = TONES[s.tone].label;
      card.style.setProperty("--tone", TONES[s.tone].color);
      if (count) count.textContent = `${seen.size} of ${TOTAL} lines seen`;
    };
    const burst = () => {
      if (reduced) return;
      const r = btn.getBoundingClientRect(), cr = card.getBoundingClientRect();
      for (let i = 0; i < 9; i++) {
        const bub = document.createElement("i"); bub.className = "spin-bubble"; bub.setAttribute("aria-hidden", "true");
        const sz = 6 + Math.random() * 14;
        bub.style.cssText = `left:${r.left - cr.left + r.width * (0.15 + Math.random() * 0.7)}px;top:${r.top - cr.top}px;width:${sz}px;height:${sz}px;--dx:${(Math.random() - 0.5) * 80}px;--dy:${-(60 + Math.random() * 120)}px;animation-delay:${i * 30}ms`;
        card.append(bub);
        bub.addEventListener("animationend", () => bub.parentNode && bub.parentNode.removeChild(bub));
      }
    };
    btn.addEventListener("click", () => {
      const [s] = generate(1); current = s.text;
      reveal(out, s.text); paint(s); burst();
      agentSay("copywriter", `Wrote “${s.text}” · ${TONES[s.tone].label} · ${seen.size} of ${TOTAL} lines seen`);
      btn.classList.remove("is-spun"); void btn.offsetWidth; btn.classList.add("is-spun");
    });
    if (copy) copy.addEventListener("click", () => {
      (navigator.clipboard ? navigator.clipboard.writeText(current) : Promise.reject()).then(() => toast("Slogan copied", "i-check"), () => toast("Copy isn't available here. Select the text instead.", "i-close"));
    });
    if (BANK && Object.values(BANK).some((l) => l.includes(current))) markSeen(current);
    if (count) count.textContent = `${seen.size} of ${TOTAL} lines seen`;
  });

  if (document.body.dataset.page !== "studio") return;

  /* ================= 01 · VIBE CHECK ================= */
  const deckEl = $("[data-deck]");
  const deckLines = [];
  Object.entries(BANK).forEach(([tone, list]) => list.slice(0, 3).forEach((text) => deckLines.push({ tone, text })));
  deckLines.sort(() => Math.random() - 0.5);
  let deckIdx = 0;

  function renderDNA() {
    const max = Math.max(...Object.values(dna));
    $("[data-dna]").innerHTML = Object.entries(TONES).map(([k, t]) => `
      <div class="dna-row"><span class="mono">${t.label}</span><span class="dna-bar"><span style="width:${Math.round((dna[k] / max) * 100)}%;background:${t.color}"></span></span><span class="mono text-muted">${Math.round((dna[k] / Object.values(dna).reduce((a, b) => a + b, 0)) * 100)}%</span></div>`).join("");
    const [a, b] = topTones();
    $("[data-archetype]").textContent = swipes < 3 ? "Swipe a few lines to find out" : TONES[a].archetype;
    $("[data-archetype-line]").textContent = swipes < 3 ? "Your brand archetype appears after 3 swipes." : `${TONES[a].line} With a ${TONES[b].label.toLowerCase()} streak.`;
    $("[data-swipes]").textContent = swipes;
  }
  function renderDeck() {
    const rest = deckLines.slice(deckIdx, deckIdx + 3);
    if (!rest.length) { deckEl.innerHTML = `<div class="swipe-card is-done"><p class="display text-3xl">Deck cleared.</p><p class="text-muted mt-2">Your Brand DNA is trained. Head to the Slogan Machine.</p><button class="btn btn-ghost btn-sm mt-5" data-deck-reset>Reshuffle</button></div>`; return; }
    deckEl.innerHTML = rest.map((l, i) => `
      <article class="swipe-card" style="--i:${i}" ${i === 0 ? 'data-top tabindex="0" aria-label="Slogan card: ' + esc(l.text) + '. Press right arrow to ship it, left arrow to pass."' : 'aria-hidden="true"'}>
        <span class="stamp stamp-yes">Ship it</span><span class="stamp stamp-no">Nah</span>
        <span class="tag">${String(deckIdx + i + 1).padStart(2, "0")} / ${deckLines.length}</span>
        <p class="swipe-text">${esc(l.text)}</p>
        <span class="mono text-muted">Would you wear it?</span>
      </article>`).reverse().join("");
    bindTop();
  }
  function vote(yes) {
    const l = deckLines[deckIdx]; if (!l) return;
    dna[l.tone] = Math.max(0.3, dna[l.tone] + (yes ? 1 : -0.4)); swipes++; deckIdx++;
    saveAll(); renderDNA();
    const top = $("[data-top]", deckEl);
    if (top && !reduced) { top.style.transition = "transform .45s cubic-bezier(.16,1,.3,1), opacity .45s"; top.style.transform = `translate(${yes ? 140 : -140}%, -6%) rotate(${yes ? 22 : -22}deg)`; top.style.opacity = "0"; setTimeout(renderDeck, 300); }
    else renderDeck();
  }
  function bindTop() {
    const card = $("[data-top]", deckEl); if (!card) return;
    let x0 = 0, dx = 0, drag = false;
    card.addEventListener("pointerdown", (e) => { drag = true; x0 = e.clientX; card.setPointerCapture(e.pointerId); card.style.transition = "none"; });
    card.addEventListener("pointermove", (e) => { if (!drag) return; dx = e.clientX - x0; card.style.transform = `translateX(${dx}px) rotate(${dx / 14}deg)`; card.style.setProperty("--yes", Math.max(0, Math.min(1, dx / 120))); card.style.setProperty("--no", Math.max(0, Math.min(1, -dx / 120))); });
    const end = () => { if (!drag) return; drag = false; if (Math.abs(dx) > 90) vote(dx > 0); else { card.style.transition = "transform .4s cubic-bezier(.16,1,.3,1)"; card.style.transform = ""; card.style.setProperty("--yes", 0); card.style.setProperty("--no", 0); } dx = 0; };
    card.addEventListener("pointerup", end); card.addEventListener("pointercancel", end);
    card.addEventListener("keydown", (e) => { if (e.key === "ArrowRight") vote(true); if (e.key === "ArrowLeft") vote(false); });
  }
  document.addEventListener("click", (e) => {
    if (e.target.closest("[data-vote-yes]")) vote(true);
    if (e.target.closest("[data-vote-no]")) vote(false);
    if (e.target.closest("[data-deck-reset]")) { deckIdx = 0; deckLines.sort(() => Math.random() - 0.5); renderDeck(); }
    if (e.target.closest("[data-dna-reset]")) { dna = { savage: 1, wholesome: 1, techy: 1, luxe: 1, absurd: 1 }; swipes = 0; deckIdx = 0; saveAll(); renderDNA(); renderDeck(); toast("Brand DNA reset", "i-close"); }
  });

  /* ================= 02 · SLOGAN MACHINE ================= */
  const slotList = $("[data-slogans]");
  function runMachine() {
    const kw = $("[data-keyword]").value;
    const res = generate(6, kw);
    slotList.innerHTML = res.map((s, i) => `
      <li class="slogan-card" style="--d:${i * 70}ms">
        <span class="tone-dot" style="background:${TONES[s.tone].color}"></span><span class="mono text-muted">${TONES[s.tone].label}</span>
        <p class="slogan-text" data-text="${esc(s.text)}"></p>
        <div class="flex gap-2 mt-auto"><button class="btn btn-lime btn-sm" data-design="${esc(s.text)}" data-tone="${s.tone}">Design it <span class="arrow">→</span></button><button class="btn btn-ghost btn-sm" data-quick-pin="${esc(s.text)}" data-tone="${s.tone}">Pin</button></div>
      </li>`).join("");
    $$(".slogan-text", slotList).forEach((p, i) => setTimeout(() => reveal(p, p.dataset.text), i * 90));
    agentSay("copywriter", `Wrote ${res.length} lines${kw.trim() ? ` around “${kw.trim().slice(0, 24)}”` : ""} for the Studio machine`);
    const lever = $("[data-lever]"); lever.classList.remove("is-pulled"); void lever.offsetWidth; lever.classList.add("is-pulled");
  }
  $("[data-machine]").addEventListener("submit", (e) => { e.preventDefault(); runMachine(); });

  /* ================= 03 · DROP DESIGNER ================= */
  const GLYPH = `<path fill-rule="evenodd" d="M0.97 42.99 L1.48 45.20 L2.33 46.90 L3.50 48.32 L4.98 49.54 L6.76 50.59 L8.81 51.51 L11.12 52.30 L13.66 52.97 L13.74 52.99 L11.46 58.73 L11.41 58.87 L11.38 59.02 L11.36 59.17 L11.35 59.32 L11.36 59.48 L11.38 59.63 L11.42 59.77 L11.48 59.91 L11.54 60.05 L11.62 60.18 L11.72 60.30 L11.82 60.41 L11.93 60.51 L12.06 60.60 L12.19 60.68 L12.33 60.74 L12.47 60.79 L12.62 60.82 L12.77 60.84 L12.92 60.85 L13.08 60.84 L13.23 60.82 L13.37 60.78 L13.51 60.72 L13.65 60.66 L13.78 60.58 L13.90 60.48 L14.01 60.38 L14.11 60.27 L14.20 60.14 L14.28 60.01 L14.34 59.87 L16.64 54.07 L16.69 53.93 L16.72 53.78 L16.74 53.63 L16.75 53.59 L19.31 53.99 L22.36 54.35 L25.51 54.60 L28.74 54.75 L32.00 54.80 L35.26 54.75 L38.49 54.60 L41.64 54.35 L44.69 53.99 L47.25 53.59 L47.26 53.63 L47.28 53.78 L47.31 53.93 L47.36 54.07 L49.66 59.87 L49.72 60.01 L49.80 60.14 L49.89 60.27 L49.99 60.38 L50.10 60.48 L50.22 60.58 L50.35 60.66 L50.49 60.72 L50.63 60.78 L50.77 60.82 L50.92 60.84 L51.08 60.85 L51.23 60.84 L51.38 60.82 L51.53 60.79 L51.67 60.74 L51.81 60.68 L51.94 60.60 L52.07 60.51 L52.18 60.41 L52.28 60.30 L52.38 60.18 L52.46 60.05 L52.52 59.91 L52.58 59.77 L52.62 59.63 L52.64 59.48 L52.65 59.32 L52.64 59.17 L52.62 59.02 L52.59 58.87 L52.54 58.73 L50.26 52.99 L50.34 52.97 L52.88 52.30 L55.19 51.51 L57.24 50.59 L59.02 49.54 L60.50 48.32 L61.67 46.90 L62.52 45.20 L63.03 42.99 L63.20 38.20 L63.13 37.40 L62.92 36.63 L62.58 35.90 L62.12 35.24 L61.56 34.68 L60.90 34.22 L60.17 33.88 L59.40 33.67 L58.60 33.60 L5.40 33.60 L4.60 33.67 L3.83 33.88 L3.10 34.22 L2.44 34.68 L1.88 35.24 L1.42 35.90 L1.08 36.63 L0.87 37.40 L0.80 38.20 L0.80 38.20ZM6.06 39.61 L6.25 39.20 L6.51 38.83 L6.83 38.51 L7.20 38.25 L7.61 38.06 L8.05 37.94 L8.50 37.90 L55.50 37.90 L55.95 37.94 L56.39 38.06 L56.80 38.25 L57.17 38.51 L57.49 38.83 L57.75 39.20 L57.94 39.61 L58.06 40.05 L58.10 40.50 L57.96 43.42 L57.53 44.76 L56.82 45.79 L55.84 46.66 L54.60 47.40 L53.12 48.04 L51.40 48.60 L49.46 49.08 L47.34 49.49 L45.05 49.83 L42.62 50.11 L40.07 50.33 L37.43 50.48 L34.73 50.57 L32.00 50.60 L29.27 50.57 L26.57 50.48 L23.93 50.33 L21.38 50.11 L18.95 49.83 L16.66 49.49 L14.54 49.08 L12.60 48.60 L10.88 48.04 L9.40 47.40 L8.16 46.66 L7.18 45.79 L6.47 44.76 L6.04 43.42 L5.90 40.50 L5.90 40.50 L5.94 40.05Z"/><path d="M43.81 6.05 L43.60 5.60 L43.34 5.17 L43.04 4.76 L42.71 4.39 L42.34 4.06 L41.93 3.76 L41.50 3.50 L41.05 3.29 L40.58 3.12 L40.09 3.00 L39.60 2.92 L39.10 2.90 L38.60 2.92 L38.11 3.00 L37.62 3.12 L37.15 3.29 L36.70 3.50 L36.27 3.76 L35.86 4.06 L35.49 4.39 L35.16 4.76 L34.86 5.17 L34.60 5.60 L34.39 6.05 L34.22 6.52 L34.10 7.01 L34.02 7.50 L34.00 8.00 L34.02 8.50 L34.10 8.99 L34.22 9.48 L34.39 9.95 L34.60 10.40 L34.86 10.83 L35.16 11.24 L35.49 11.61 L35.86 11.94 L36.27 12.24 L36.70 12.50 L37.15 12.71 L37.62 12.88 L37.85 12.94 L37.85 19.85 L28.60 19.85 L28.48 19.86 L28.36 19.87 L28.24 19.90 L28.12 19.95 L28.01 20.00 L27.91 20.06 L27.81 20.13 L27.72 20.22 L27.63 20.31 L27.56 20.41 L27.50 20.51 L27.45 20.62 L27.40 20.74 L27.37 20.86 L27.36 20.98 L27.35 21.10 L27.35 29.15 L22.10 29.15 L21.98 29.16 L21.86 29.17 L21.74 29.20 L21.62 29.25 L21.51 29.30 L21.41 29.36 L21.31 29.43 L21.22 29.52 L21.13 29.61 L21.06 29.71 L21.00 29.81 L20.95 29.92 L20.90 30.04 L20.87 30.16 L20.86 30.28 L20.85 30.40 L20.85 33.60 L23.35 33.60 L23.35 31.65 L28.60 31.65 L28.72 31.64 L28.84 31.63 L28.96 31.60 L29.08 31.55 L29.19 31.50 L29.29 31.44 L29.39 31.37 L29.48 31.28 L29.57 31.19 L29.64 31.09 L29.70 30.99 L29.75 30.88 L29.80 30.76 L29.83 30.64 L29.84 30.52 L29.85 30.40 L29.85 22.35 L39.10 22.35 L39.22 22.34 L39.34 22.33 L39.46 22.30 L39.58 22.25 L39.69 22.20 L39.79 22.14 L39.89 22.07 L39.98 21.98 L40.07 21.89 L40.14 21.79 L40.20 21.69 L40.25 21.58 L40.30 21.46 L40.33 21.34 L40.34 21.22 L40.35 21.10 L40.35 12.94 L40.58 12.88 L41.05 12.71 L41.50 12.50 L41.93 12.24 L42.34 11.94 L42.71 11.61 L43.04 11.24 L43.34 10.83 L43.60 10.40 L43.81 9.95 L43.98 9.48 L44.10 8.99 L44.18 8.50 L44.20 8.00 L44.18 7.50 L44.10 7.01 L43.98 6.52ZM48.79 23.13 L48.67 22.88 L48.53 22.64 L48.36 22.42 L48.18 22.22 L47.98 22.04 L47.76 21.87 L47.52 21.73 L47.27 21.61 L47.01 21.52 L46.75 21.45 L46.47 21.41 L46.20 21.40 L45.93 21.41 L45.65 21.45 L45.39 21.52 L45.13 21.61 L44.88 21.73 L44.64 21.87 L44.42 22.04 L44.22 22.22 L44.04 22.42 L43.87 22.64 L43.73 22.88 L43.61 23.13 L43.52 23.39 L43.45 23.65 L43.41 23.93 L43.40 24.20 L43.41 24.47 L43.45 24.75 L43.52 25.01 L43.61 25.27 L43.73 25.52 L43.87 25.76 L44.02 25.95 L38.40 25.95 L38.28 25.96 L38.16 25.97 L38.04 26.00 L37.92 26.05 L37.81 26.10 L37.71 26.16 L37.61 26.23 L37.52 26.32 L37.43 26.41 L37.36 26.51 L37.30 26.61 L37.25 26.72 L37.20 26.84 L37.17 26.96 L37.16 27.08 L37.15 27.20 L37.15 33.60 L39.65 33.60 L39.65 28.45 L44.60 28.45 L44.60 26.50 L44.64 26.53 L44.88 26.67 L45.13 26.79 L45.39 26.88 L45.65 26.95 L45.93 26.99 L46.20 27.00 L46.47 26.99 L46.75 26.95 L47.01 26.88 L47.27 26.79 L47.52 26.67 L47.76 26.53 L47.98 26.36 L48.18 26.18 L48.36 25.98 L48.53 25.76 L48.67 25.52 L48.79 25.27 L48.88 25.01 L48.95 24.75 L48.99 24.47 L49.00 24.20 L48.99 23.93 L48.95 23.65 L48.88 23.39Z"/><path d="M29.56 12.97 L29.51 12.76 L29.43 12.56 L29.34 12.36 L29.23 12.18 L29.10 12.00 L28.96 11.84 L28.80 11.70 L28.62 11.57 L28.44 11.46 L28.24 11.37 L28.04 11.29 L27.83 11.24 L27.62 11.21 L27.40 11.20 L27.18 11.21 L26.97 11.24 L26.76 11.29 L26.56 11.37 L26.36 11.46 L26.18 11.57 L26.00 11.70 L25.84 11.84 L25.70 12.00 L25.57 12.18 L25.46 12.36 L25.37 12.56 L25.29 12.76 L25.24 12.97 L25.21 13.18 L25.20 13.40 L25.21 13.62 L25.24 13.83 L25.29 14.04 L25.37 14.24 L25.46 14.44 L25.57 14.62 L25.70 14.80 L25.84 14.96 L26.00 15.10 L26.18 15.23 L26.36 15.34 L26.56 15.43 L26.76 15.51 L26.97 15.56 L27.18 15.59 L27.40 15.60 L27.62 15.59 L27.83 15.56 L28.04 15.51 L28.24 15.43 L28.44 15.34 L28.62 15.23 L28.80 15.10 L28.96 14.96 L29.10 14.80 L29.23 14.62 L29.34 14.44 L29.43 14.24 L29.51 14.04 L29.56 13.83 L29.59 13.62 L29.60 13.40 L29.59 13.18ZM52.94 14.71 L52.87 14.43 L52.77 14.15 L52.65 13.89 L52.49 13.63 L52.32 13.40 L52.12 13.18 L51.90 12.98 L51.67 12.81 L51.41 12.65 L51.15 12.53 L50.87 12.43 L50.59 12.36 L50.29 12.31 L50.00 12.30 L49.71 12.31 L49.41 12.36 L49.13 12.43 L48.85 12.53 L48.59 12.65 L48.33 12.81 L48.10 12.98 L47.88 13.18 L47.68 13.40 L47.51 13.63 L47.35 13.89 L47.23 14.15 L47.13 14.43 L47.06 14.71 L47.01 15.01 L47.00 15.30 L47.01 15.59 L47.06 15.89 L47.13 16.17 L47.23 16.45 L47.35 16.71 L47.51 16.97 L47.68 17.20 L47.88 17.42 L48.10 17.62 L48.33 17.79 L48.59 17.95 L48.85 18.07 L49.13 18.17 L49.41 18.24 L49.71 18.29 L50.00 18.30 L50.29 18.29 L50.59 18.24 L50.87 18.17 L51.15 18.07 L51.41 17.95 L51.67 17.79 L51.90 17.62 L52.12 17.42 L52.32 17.20 L52.49 16.97 L52.65 16.71 L52.77 16.45 L52.87 16.17 L52.94 15.89 L52.99 15.59 L53.00 15.30 L52.99 15.01ZM23.43 20.66 L23.34 20.30 L23.21 19.95 L23.05 19.61 L22.86 19.29 L22.64 18.99 L22.39 18.71 L22.11 18.46 L21.81 18.24 L21.49 18.05 L21.15 17.89 L20.80 17.76 L20.44 17.67 L20.07 17.62 L19.70 17.60 L19.33 17.62 L18.96 17.67 L18.60 17.76 L18.25 17.89 L17.91 18.05 L17.59 18.24 L17.29 18.46 L17.01 18.71 L16.76 18.99 L16.54 19.29 L16.35 19.61 L16.19 19.95 L16.06 20.30 L15.97 20.66 L15.92 21.03 L15.90 21.40 L15.92 21.77 L15.97 22.14 L16.06 22.50 L16.19 22.85 L16.35 23.19 L16.54 23.51 L16.76 23.81 L17.01 24.09 L17.29 24.34 L17.59 24.56 L17.91 24.75 L18.25 24.91 L18.60 25.04 L18.96 25.13 L19.33 25.18 L19.70 25.20 L20.07 25.18 L20.44 25.13 L20.80 25.04 L21.15 24.91 L21.49 24.75 L21.81 24.56 L22.11 24.34 L22.39 24.09 L22.64 23.81 L22.86 23.51 L23.05 23.19 L23.21 22.85 L23.34 22.50 L23.43 22.14 L23.48 21.77 L23.50 21.40 L23.48 21.03ZM55.41 26.76 L55.33 26.56 L55.24 26.36 L55.13 26.18 L55.00 26.00 L54.86 25.84 L54.70 25.70 L54.52 25.57 L54.34 25.46 L54.14 25.37 L53.94 25.29 L53.73 25.24 L53.52 25.21 L53.30 25.20 L53.08 25.21 L52.87 25.24 L52.66 25.29 L52.46 25.37 L52.26 25.46 L52.08 25.57 L51.90 25.70 L51.74 25.84 L51.60 26.00 L51.47 26.18 L51.36 26.36 L51.27 26.56 L51.19 26.76 L51.14 26.97 L51.11 27.18 L51.10 27.40 L51.11 27.62 L51.14 27.83 L51.19 28.04 L51.27 28.24 L51.36 28.44 L51.47 28.62 L51.60 28.80 L51.74 28.96 L51.90 29.10 L52.08 29.23 L52.26 29.34 L52.46 29.43 L52.66 29.51 L52.87 29.56 L53.08 29.59 L53.30 29.60 L53.52 29.59 L53.73 29.56 L53.94 29.51 L54.14 29.43 L54.34 29.34 L54.52 29.23 L54.70 29.10 L54.86 28.96 L55.00 28.80 L55.13 28.62 L55.24 28.44 L55.33 28.24 L55.41 28.04 L55.46 27.83 L55.49 27.62 L55.50 27.40 L55.49 27.18 L55.46 26.97ZM13.87 26.99 L13.82 26.83 L13.74 26.68 L13.66 26.53 L13.55 26.39 L13.44 26.26 L13.31 26.15 L13.17 26.04 L13.02 25.96 L12.87 25.88 L12.71 25.83 L12.54 25.78 L12.37 25.76 L12.20 25.75 L12.03 25.76 L11.86 25.78 L11.69 25.83 L11.53 25.88 L11.38 25.96 L11.23 26.04 L11.09 26.15 L10.96 26.26 L10.85 26.39 L10.74 26.53 L10.66 26.68 L10.58 26.83 L10.53 26.99 L10.48 27.16 L10.46 27.33 L10.45 27.50 L10.46 27.67 L10.48 27.84 L10.53 28.01 L10.58 28.17 L10.66 28.32 L10.74 28.47 L10.85 28.61 L10.96 28.74 L11.09 28.85 L11.23 28.96 L11.38 29.04 L11.53 29.12 L11.69 29.17 L11.86 29.22 L12.03 29.24 L12.20 29.25 L12.37 29.24 L12.54 29.22 L12.71 29.17 L12.87 29.12 L13.02 29.04 L13.17 28.96 L13.31 28.85 L13.44 28.74 L13.55 28.61 L13.66 28.47 L13.74 28.32 L13.82 28.17 L13.87 28.01 L13.92 27.84 L13.94 27.67 L13.95 27.50 L13.94 27.33 L13.92 27.16Z"/>`;
  const BRIC = "'Space Grotesk', sans-serif", MONO = "'JetBrains Mono', ui-monospace, monospace";
  const glyph = (x, y, s, fill) => `<g transform="translate(${x} ${y}) scale(${s})" fill="${fill}">${GLYPH}</g>`;
  // Fit a line to a target width using an estimated advance, then let textLength nudge it exactly.
  function line(t, x, y, maxW, maxSize, fill, font = BRIC, weight = 800, anchor = "start", adv = 0.56) {
    const size = Math.min(maxSize, maxW / Math.max(1, t.length * adv)); const w = Math.min(maxW, t.length * size * adv);
    return `<text x="${x}" y="${y}" font-family="${font}" font-weight="${weight}" font-size="${size.toFixed(1)}" fill="${fill}" text-anchor="${anchor}" textLength="${w.toFixed(1)}" lengthAdjust="spacingAndGlyphs">${esc(t)}</text>`;
  }
  function wrap(text, maxChars) {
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
  const GARMENTS = { tee: { name: "Heavyweight tee", noun: "heavyweight oversized cotton t-shirt", price: 35 }, hoodie: { name: "Fleece hoodie", noun: "heavyweight fleece pullover hoodie with drawstrings and kangaroo pocket", price: 65 }, cap: { name: "Structured cap", noun: "6-panel structured cotton twill baseball cap", price: 30 } };
  const st = { text: "Ship. Sleep. Repeat.", tone: "techy", garment: "tee", color: "obsidian", layout: "terminal", side: "back" };
  const colorObj = () => D.COLORS[st.color];
  const artC = () => ({ ink: colorObj().ink, accent: colorObj().accent, bg: colorObj().hex });

  // Register the studio artwork with the shared mockup engine.
  M.ART.studio = { chest: (c) => LAYOUTS[st.layout].chest(st.text, c), back: (c) => LAYOUTS[st.layout].back(st.text, c) };
  const product = () => ({ id: "studio", name: "Studio concept", type: st.garment, art: "studio" });

  function printSVG(side) { // separate, print-ready artwork (transparent background)
    const [w, h] = M.CANVAS[side]; const k = side === "back" ? "back" : "chest";
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w * 12}" height="${h * 12}"><!-- BATHTUB CEOs · CEO Studio concept · ${esc(st.text)} · ${LAYOUTS[st.layout].name} · ${colorObj().name} · convert text to outlines before sending to print --><title>${esc(st.text)}</title>${LAYOUTS[st.layout][k](st.text, artC())}</svg>`;
  }
  function render() {
    const stage = $("[data-design-stage]");
    stage.innerHTML = M.mockupSVG(product(), colorObj(), st.side);
    stage.dataset.tone = colorObj().tone;
    $("[data-print]").innerHTML = printSVG(st.side === "back" ? "back" : "chest").replace(/ width="\d+" height="\d+"/, "");
    $("[data-print-label]").textContent = `${st.side === "back" ? "Back" : "Chest"} print · ${M.CANVAS[st.side === "back" ? "back" : "chest"].join("×")} artboard`;
    $("[data-design-input]").value = st.text;
    $$("[data-garment]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.garment === st.garment));
    $$("[data-layout]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.layout === st.layout));
    $$("[data-side]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.side === st.side));
    $$("[data-scolor]").forEach((b) => b.setAttribute("aria-checked", b.dataset.scolor === st.color));
    $("[data-design-meta]").textContent = `${GARMENTS[st.garment].name} · ${colorObj().name} · ${LAYOUTS[st.layout].name}`;
    $("[data-design-price]").textContent = `$${GARMENTS[st.garment].price}`;
    if (!reduced && window.gsap) gsap.fromTo(stage.firstElementChild, { scale: 0.96, rotate: -1.5, opacity: 0.6 }, { scale: 1, rotate: 0, opacity: 1, duration: 0.6, ease: "expo.out" });
  }
  $("[data-swatches]").innerHTML = Object.values(D.COLORS).map((c) => `<button class="swatch" role="radio" aria-checked="false" aria-label="${esc(c.name)}" title="${esc(c.name)}" style="background:${c.hex}" data-scolor="${c.id}"></button>`).join("");
  $("[data-layouts]").innerHTML = Object.entries(LAYOUTS).map(([k, l]) => `<button class="chip" data-layout="${k}" aria-pressed="false">${l.name}</button>`).join("");

  function loadIntoDesigner(text, tone) {
    st.text = text; st.tone = tone || st.tone; st.layout = TONES[st.tone]?.layout || st.layout; render();
    $("#designer").scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
  }
  let typeT;
  $("[data-design-input]").addEventListener("input", (e) => { clearTimeout(typeT); typeT = setTimeout(() => { st.text = e.target.value.slice(0, 48) || "Your slogan here"; render(); }, 160); });

  function higgsPrompt() {
    const c = colorObj(), g = GARMENTS[st.garment];
    return `Photorealistic premium ecommerce product photo, ${st.side} view: a ${c.name.toLowerCase()} ${g.noun}, ghost-mannequin style, centered on a seamless warm light-grey studio background. Screen-printed graphic on the ${st.side === "back" ? "back" : "chest"} reading exactly "${st.text}" — layout: ${LAYOUTS[st.layout].desc}; ink ${c.ink}, accent ${c.accent}. Correct spelling, no other text. Real fabric texture, soft natural folds, soft diffused softbox lighting, high-end streetwear catalogue. No people, no hangers, no tags, no extra logos, no watermark.`;
  }
  function download(name, text, type) { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }
  const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "concept";

  /* ================= 04 · PITCH BOARD ================= */
  const log = (action, c) => { audit.unshift({ at: new Date().toISOString(), action, concept: c ? c.text : "", id: c ? c.id : "" }); audit = audit.slice(0, 50); };
  function pin(conceptState, quiet) {
    const c = { id: "c" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), ...conceptState, hype: 0, status: "draft", created: new Date().toISOString() };
    board.unshift(c); log("Pinned concept to pitch board", c); saveAll(); renderBoard();
    if (!quiet) toast("Pinned to your pitch board", "i-star");
    const n = $("[data-board-count]"); if (n) n.textContent = board.length;
  }
  function renderBoard() {
    const grid = $("[data-board]");
    $$("[data-board-count]").forEach((n) => (n.textContent = board.length));
    if (!board.length) { grid.innerHTML = `<li class="board-empty"><p class="grotesk font-semibold text-lg">No concepts yet.</p><p class="text-muted mt-1">Pin slogans from the machine or designs from the designer. They stay in this browser only.</p></li>`; }
    else grid.innerHTML = board.map((c) => {
      const prev = { ...st }; Object.assign(st, { text: c.text, garment: c.garment, color: c.color, layout: c.layout });
      const svg = M.mockupSVG({ id: "studio", name: "Studio concept", type: c.garment, art: "studio" }, D.COLORS[c.color], c.side || "back");
      Object.assign(st, prev);
      const approved = c.status === "approved";
      return `<li class="board-card ${approved ? "is-approved" : ""}" data-id="${c.id}">
        <div class="board-media" data-tone="${D.COLORS[c.color].tone}">${svg}</div>
        <div class="p-4 grid gap-2">
          <span class="tag ${approved ? "tag-lime" : "tag-demo"}">${approved ? "Founder-approved · sampling next" : "Draft · awaiting founder approval"}</span>
          <p class="grotesk font-semibold leading-tight">${esc(c.text)}</p>
          <p class="mono text-muted">${GARMENTS[c.garment].name} · ${esc(D.COLORS[c.color].name)} · ${LAYOUTS[c.layout].name}</p>
          <div class="flex flex-wrap gap-2 mt-1">
            <button class="btn btn-ghost btn-sm" data-hype aria-label="Hype this concept">🔥 <span>${c.hype}</span></button>
            <button class="btn btn-ghost btn-sm" data-edit>Edit</button>
            <button class="btn ${approved ? "btn-ghost" : "btn-lime"} btn-sm" data-approve>${approved ? "Revoke" : "Approve"}</button>
            <button class="icon-btn" data-remove aria-label="Remove concept"><svg width="18" height="18"><use href="#i-close"/></svg></button>
          </div>
        </div></li>`;
    }).join("");
    $("[data-audit]").innerHTML = audit.length ? audit.slice(0, 8).map((a) => `<li><span class="mono text-muted">${new Date(a.at).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}</span> ${esc(a.action)}${a.concept ? ` — <em>${esc(a.concept)}</em>` : ""}</li>`).join("") : `<li class="text-muted">No actions recorded yet.</li>`;
  }

  /* ---------------- events ---------------- */
  document.addEventListener("click", (e) => {
    const t = e.target;
    const d = t.closest("[data-design]"); if (d) return loadIntoDesigner(d.dataset.design, d.dataset.tone);
    const q = t.closest("[data-quick-pin]"); if (q) { const tone = q.dataset.tone; return pin({ text: q.dataset.quickPin, tone, garment: "tee", color: "obsidian", layout: TONES[tone].layout, side: "back" }); }
    const g = t.closest("[data-garment]"); if (g) { st.garment = g.dataset.garment; if (st.garment === "cap" && st.side === "back") st.side = "front"; return render(); }
    const l = t.closest("[data-layout]"); if (l) { st.layout = l.dataset.layout; return render(); }
    const s = t.closest("[data-side]"); if (s) { st.side = s.dataset.side; return render(); }
    const c = t.closest("[data-scolor]"); if (c) { st.color = c.dataset.scolor; return render(); }
    if (t.closest("[data-remix]")) { const [r] = generate(1, $("[data-keyword]").value); st.text = r.text; st.tone = r.tone; render(); reveal($("[data-design-input]"), r.text); agentSay("copywriter", `Remixed your design line to “${r.text}”`); return; }
    if (t.closest("[data-pin-design]")) return pin({ text: st.text, tone: st.tone, garment: st.garment, color: st.color, layout: st.layout, side: st.side });
    if (t.closest("[data-dl-print]")) { download(`bathtub-ceos-${slug(st.text)}-${st.side === "back" ? "back" : "chest"}.svg`, printSVG(st.side === "back" ? "back" : "chest"), "image/svg+xml"); log("Exported print artwork (SVG)", { text: st.text, id: "" }); saveAll(); renderBoard(); return toast("Print artwork downloaded (separate from mockup)", "i-check"); }
    if (t.closest("[data-copy-prompt]")) { const p = higgsPrompt(); (navigator.clipboard ? navigator.clipboard.writeText(p) : Promise.reject()).then(() => toast("Higgsfield mockup prompt copied", "i-check"), () => { $("[data-prompt-out]").hidden = false; $("[data-prompt-out]").value = p; }); $("[data-prompt-out]").value = p; return; }
    const card = t.closest(".board-card"); if (!card) { if (t.closest("[data-export-brief]")) exportBrief(); return; }
    const item = board.find((x) => x.id === card.dataset.id); if (!item) return;
    if (t.closest("[data-hype]")) { item.hype++; saveAll(); const sp = $("[data-hype] span", card); sp.textContent = item.hype; card.animate?.([{ transform: "scale(1)" }, { transform: "scale(1.03)" }, { transform: "scale(1)" }], { duration: 300 }); return; }
    if (t.closest("[data-edit]")) { Object.assign(st, { text: item.text, tone: item.tone, garment: item.garment, color: item.color, layout: item.layout, side: item.side || "back" }); render(); return $("#designer").scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" }); }
    if (t.closest("[data-approve]")) { item.status = item.status === "approved" ? "draft" : "approved"; log(item.status === "approved" ? "Founder approved concept for sampling" : "Founder revoked approval", item); saveAll(); renderBoard(); return toast(item.status === "approved" ? "Approved — logged in audit trail" : "Approval revoked — logged", "i-check"); }
    if (t.closest("[data-remove]")) { board = board.filter((x) => x !== item); log("Removed concept", item); saveAll(); renderBoard(); }
  });
  function exportBrief() {
    const brief = { brand: "BATHTUB CEOs", exported: new Date().toISOString(), note: "CEO Studio concepts — drafts. Nothing here is published, priced or in production. Suggested prices are estimates.",
      brandDNA: Object.fromEntries(Object.entries(dna).map(([k, v]) => [k, +v.toFixed(2)])), archetype: swipes >= 3 ? TONES[topTones()[0]].archetype : null,
      concepts: board.map((c) => ({ ...c, garmentName: GARMENTS[c.garment].name, colour: D.COLORS[c.color].name, layoutName: LAYOUTS[c.layout].name, suggestedRetailEstimate: GARMENTS[c.garment].price })), audit };
    download("bathtub-ceos-studio-brief.json", JSON.stringify(brief, null, 2), "application/json");
    log("Exported studio brief (JSON)"); saveAll(); renderBoard(); toast("Brief exported", "i-check");
  }

  renderDNA(); renderDeck(); runMachine(); render(); renderBoard();
})();
