/* ==========================================================================
   BATHTUB CEOs — Slogan machine (CEO Tools tab)
   Remixes a proofread phrase bank across five tones. Runs locally in the
   browser (localStorage); it is a deterministic phrase-bank remixer, NOT an
   AI model or external API. Nothing is published or sent anywhere.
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
    get(k, d) { try { const v = localStorage.getItem("bc.slogan." + k); return v ? JSON.parse(v) : d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem("bc.slogan." + k, JSON.stringify(v)); } catch {} },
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
  /* Keyword lines, used when a keyword is passed to generate() (it fills {X}). */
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
  window.BC_SLOGANS = { generate, TONES, TOTAL, BANK };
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

  /* ---------------- slogan cards: CEO Tools tab ---------------- */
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
})();
