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
    savage:    { label: "Savage",    color: "#FF5722", archetype: "The Disruptor",        line: "Sharp, funny and a little rude to the status quo.", layout: "poster" },
    wholesome: { label: "Soft-life", color: "#C8FF28", archetype: "The Soft-Life Founder", line: "Calm, kind and quietly unstoppable.",                 layout: "badge" },
    techy:     { label: "Techy",     color: "#3154FF", archetype: "The Operator",          line: "Terminal-native. Ships at 2am. Talks in commands.",  layout: "terminal" },
    luxe:      { label: "Luxe",      color: "#101114", archetype: "The Quiet Mogul",       line: "Understated flex. Bath salts and balance sheets.",  layout: "minimal" },
    absurd:    { label: "Absurd",    color: "#B8F5FF", archetype: "The Chaos Captain",     line: "Pure meme energy. Rubber duck on the cap table.",   layout: "poster" },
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
  // Print layouts live in the shared mockup engine (mockups.js) so catalogue quote tees use the same artwork.
  const { LAYOUTS } = M.QUOTE;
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
