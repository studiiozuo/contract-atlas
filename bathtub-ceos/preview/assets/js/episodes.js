/* BATHTUB CEOs — Season 1 player. The phone rests in the hero bath ([data-eps-player],
   sized and expanded by eps-dock.js); the episode list and copy stay in the Season 1 section.
   Episodes unlock with a Season pass. On WordPress the list, the lock state
   and the video links come from the server (bc/v1/episodes): a video address
   is only ever given to a viewer allowed to watch, as a short-lived signed
   link. The static preview has no payments, so every episode stays locked
   and only the free campaign clip plays. */
(() => {
  "use strict";
  const root = document.querySelector("[data-eps]");
  if (!root) return;
  // the player itself lives in the hero tub; state classes and colours go to both places
  const host = document.querySelector("[data-eps-player]") || root;
  const $ = (s, r) => (r ? r.querySelector(s) : root.querySelector(s) || host.querySelector(s));
  const both = [root, host].filter((e, i, a) => a.indexOf(e) === i);
  const cl = {
    toggle: (c, on) => both.forEach((e) => e.classList.toggle(c, on)),
    add: (c) => both.forEach((e) => e.classList.add(c)),
    remove: (c) => both.forEach((e) => e.classList.remove(c)),
    contains: (c) => host.classList.contains(c),
  };
  const prop = (k, v) => both.forEach((e) => e.style.setProperty(k, v));
  const $$ = (s, r = root) => [...r.querySelectorAll(s)];
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const saveData = navigator.connection && navigator.connection.saveData;
  const WP = window.BC_WP;
  const A = (p) => (WP && WP.assets && p.startsWith("assets/") ? WP.assets + p.slice(7) : p);
  const POSTERS = ["office-bathtub", "office-car", "office-beach", "office-coffee", "office-bedroom", "office-hotel", "office-airport", "office-rooftop", "look-01", "look-02", "look-03"].map((n) => A(`assets/img/${n}.webp`));
  // The site palette only: cobalt, signal orange, bath-water aqua, volt. Second value = readable ink on it.
  const PALETTE = [["#E7B65E", "#1A1208"]]; // Golden Hour: the gold "Accept" accent, dark ink on it
  // Locked episodes show a blurred preview; a teaser keeps its picture sharp (still locked to play).
  const TEASERS = new Set([3]);

  const CLIP = {
    key: "clip", label: "Free clip", title: "Night shift", minutes: 0, ready: true, locked: false, free: true,
    summary: "A clip from the Drop 001 campaign shoot. Not an episode. Free to watch.",
    src: A("assets/video/campaign-night.mp4"), poster: A("assets/video/campaign-night.webp"), color: PALETTE[0][0], ink: PALETTE[0][1],
  };

  const video = $("[data-eps-video]"), poster = $("[data-eps-poster]"), lock = $("[data-eps-lock]");
  const phone = $("[data-eps-phone]"), screen = $("[data-eps-screen]"), island = $("[data-eps-island]");
  const playBtn = $("[data-eps-play]"), big = $("[data-eps-big]"), seek = $("[data-eps-seek]"), muteBtn = $("[data-eps-mute]");
  const list = $("[data-eps-list]");
  let items = [CLIP], season = null, idx = 0, wantPlay = false, userPaused = false, resume = false;

  const fmt = (s) => { s = Math.max(0, Math.floor(s || 0)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
  const words = (el, text) => {
    el.setAttribute("aria-label", text);
    el.innerHTML = text.split(" ").map((w, i) => `<span class="eps-w" aria-hidden="true"><span style="--i:${i}">${esc(w)}</span></span>`).join(" ");
  };
  const replay = (el, cls) => { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); };

  /* ---------------- data ---------------- */
  function fromSeason(d) {
    season = d;
    items = [CLIP, ...d.episodes.map((e, i) => {
      const [color, ink] = PALETTE[(i + 1) % PALETTE.length];
      return {
        key: e.n, n: e.n, label: `Episode ${e.n}`, title: e.title || `Episode ${e.n}`,
        summary: e.summary || "Title and summary to come.",
        minutes: e.minutes || 0, ready: !!e.ready, locked: !!e.locked, free: !!e.free,
        poster: e.poster || (PREVIEW_ART[e.n] || POSTERS[i % POSTERS.length]), color, ink, teaser: TEASERS.has(e.n),
        goal: e.goal || null,
      };
    })];
  }
  // Thumbnails for the static preview (the live site sends its own from the media library).
  const PREVIEW_ART = WP ? {} : { 1: A("assets/img/eps/s1-e01.webp"), 2: A("assets/img/eps/s1-e02.webp"), 3: A("assets/img/eps/s1-e03.webp") };
  const PREVIEW_EPS = {
    1: { title: "The Boardroom Call", summary: "Sunrise over the skyline. The board is waiting on a video call, and the CEO is taking it from the bathtub.", minutes: 1, free: true },
    2: { title: "Poolside Operations", summary: "One phone on a sun lounger runs the orders, the warehouse and the crew, without leaving the pool.", minutes: 2 },
    3: { title: "The Invitation", summary: "A rooftop pool, a phone full of signals and an invitation to join the BATHTUB CEOs private founders network.", minutes: 2 },
  };
  // Static preview: the season exists, nothing is uploaded or on sale, everything is locked.
  const PREVIEW = {
    season: 1, total: 11, owned: false, loggedIn: false, login: "", preview: true,
    pass: { on_sale: false, price: "", url: "" },
    // Real counts only: merch is approved but not on sale (no confirmed supplier), so nothing has sold.
    episodes: Array.from({ length: 11 }, (_, i) => ({ n: i + 1, title: "", summary: "", minutes: 0, poster: "", ready: false, free: false, locked: true, ...(PREVIEW_EPS[i + 1] ? { ...PREVIEW_EPS[i + 1], locked: !PREVIEW_EPS[i + 1].free } : {}),
      goal: { units: 0, unit_goal: 240, chipped: 0, chip_goal: 0, currency: "$", merch_linked: false, merch_url: "", chip_url: "", unlocked: false, unlocked_by: "" } })),
  };
  async function load() {
    if (WP && WP.episodes && WP.episodes.api) {
      try {
        const r = await fetch(WP.episodes.api, { credentials: "same-origin", headers: { "X-WP-Nonce": WP.episodes.nonce } });
        if (r.ok) return fromSeason(await r.json());
      } catch { /* fall through to the locked preview */ }
    }
    fromSeason(PREVIEW);
  }

  /* ---------------- pass panel ---------------- */
  function renderPass() {
    const p = season.pass, el = $("[data-eps-pass]");
    if (season.owned) {
      el.innerHTML = `<p class="eps-pass-ok"><svg width="18" height="18" aria-hidden="true"><use href="#i-check"/></svg> Season pass active · every episode unlocked</p>`;
    } else if (p.on_sale) {
      el.innerHTML = `<a class="btn btn-lime eps-unlock" href="${esc(p.url)}">Unlock Season 1 · ${esc(p.price)} <svg class="arrow" width="18" height="18" aria-hidden="true"><use href="#i-arrow"/></svg></a>
        <p class="eps-pass-note">One payment unlocks all ${season.total} episodes on this site.${season.loggedIn ? "" : ` Already have the pass? <a href="${esc(season.login)}">Log in</a>.`}</p>`;
    } else {
      el.innerHTML = `<button type="button" class="btn btn-ghost eps-unlock" disabled aria-disabled="true"><svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M7.5 11V8a4.5 4.5 0 0 1 9 0v3" fill="none" stroke="currentColor" stroke-width="2.2"/><rect x="5" y="11" width="14" height="10" rx="3" fill="currentColor"/></svg> Season pass · not on sale yet</button>
        <p class="eps-pass-note">${season.preview ? "Preview: payments aren't switched on, so every episode stays locked here. Only the free campaign clip plays." : "Payments aren't switched on yet. Episodes unlock here as soon as the Season pass goes on sale."}</p>`;
    }
    const open = items.filter((x) => x.key !== "clip" && !x.locked).length;
    $("[data-eps-count]").textContent = `Season ${season.season} · ${season.total} episodes · ${open ? `${open} unlocked` : "all locked"}`;
  }

  /* ---------------- episode rail ---------------- */
  const stateOf = (it) => it.key === "clip" ? "Free" : it.locked ? "Locked" : !it.ready ? "Coming soon" : it.free ? "Free" : it.goal && it.goal.unlocked ? "Fan unlocked" : "Unlocked";

  /* ---------------- fan unlocks: gauge bars filled from real counts ---------------- */
  let demo = false;
  const money = (g, v) => `${g.currency}${Math.round(v).toLocaleString()}`;
  const goalOf = (it) => (demo && it.demo) || it.goal;
  const routes = (g) => [g.unit_goal > 0 && `${g.unit_goal} episode merch sales`, g.chip_goal > 0 ? `${money(g, g.chip_goal)} in donations` : "donation goal reached"].filter(Boolean);
  const gauge = (kind, pct, label, value, cls = "") =>
    `<span class="eg-gauge ${cls}" data-eg-gauge="${kind}" style="--to:${Math.min(1, Math.max(0, pct)).toFixed(3)}"><span class="eg-gl mono"><span>${label}</span><b>${value}</b></span><span class="eg-bar" aria-hidden="true"><i></i></span></span>`;
  // Under the episode name, inside the card: merch sales toward the unlock.
  function merchGauge(it) {
    const g = goalOf(it);
    if (!g || it.key === "clip") return "";
    if (g.unlocked) return gauge("units", 1, "Unlocked by fans", g.unlocked_by === "chip-in" ? "donations" : "merch", "is-won");
    if (!it.locked) return "";
    const d = demo ? `<span class="eg-demo-mark">Demo · </span>` : "";
    return g.unit_goal > 0 ? gauge("units", g.units / g.unit_goal, demo ? `${d}Sold` : "Merch sold", `${g.units}/${g.unit_goal}`) : gauge("units", 0, `${d}Merch`, "off", "is-off");
  }
  // Fill each gauge from empty once it's on screen.
  const fillIO = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.style.setProperty("--f", e.target.style.getPropertyValue("--to")); fillIO.unobserve(e.target); } }), { threshold: 0.4 });
  function fillGoals() { $$("[data-eg-gauge]").forEach((t) => { if (reduced) t.style.setProperty("--f", t.style.getPropertyValue("--to")); else fillIO.observe(t); }); }
  function renderNote() {
    const el = $("[data-eg-note]"); if (!el) return;
    const g = items[1] && items[1].goal;
    if (!g) { el.innerHTML = ""; return; }
    const ico = {
      bag: '<path d="M6 8h12l-1 12H7L6 8Z"/><path d="M9 8a3 3 0 0 1 6 0"/>',
      heart: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z"/>',
      lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path class="eg-shackle" d="M8 11V8a4 4 0 0 1 8 0"/>',
    };
    const svg = (k) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ico[k]}</svg>`;
    const route = (k, big, small, cls) => `<li class="eg-r ${cls}"><span class="eg-ic">${svg(k)}</span><b>${big}</b><span>${small}</span></li>`;
    const donate = g.chip_goal > 0 ? money(g, g.chip_goal) : "Goal";
    const facts = season.preview
      ? [["", "No sales to count yet"], ["", "Merch not on sale yet"], ["", "No supplier confirmed yet"], ["", "Donations aren't tax-deductible"]]
      : [["is-real", "Counted from paid orders, minus refunds"], season.counted ? ["", `Last counted ${new Date(season.counted * 1000).toLocaleString()}`] : null, ["", "Donations aren't tax-deductible"]].filter(Boolean);
    // MilestoneCounter: merch sales only (money is a separate route), from real counts only.
    const next = items.filter((it) => it.key !== "clip" && it.locked && it.goal && it.goal.unit_goal > 0 && !it.goal.unlocked)
      .sort((x, y) => y.goal.units / y.goal.unit_goal - x.goal.units / x.goal.unit_goal)[0];
    const live = !season.preview && !!next;
    const msGoal = next ? next.goal.unit_goal : g.unit_goal;
    const msNow = live ? next.goal.units : 0;
    const milestone = `
      <div class="milestone${live ? "" : " is-unavailable"}" data-milestone style="--p:${live ? Math.min(1, msNow / msGoal).toFixed(3) : 0}">
        <p class="milestone-label"><span class="tl">Sales to unlock${live ? ` · Episode ${next.n}` : ""}</span><span class="tl text-muted">${live ? "Live count" : "Live progress unavailable"}</span></p>
        <p class="milestone-value" ${live ? `aria-label="${msNow} of ${msGoal} episode merch sales"` : `aria-label="Live progress unavailable. Goal: ${msGoal} episode merch sales"`}>${live ? `<span data-ms-now>${msNow}</span>` : `<span class="ms-na">--</span>`}<small>/${msGoal}</small></p>
        <span class="milestone-bar" aria-hidden="true"><i></i></span>
        <p class="milestone-note">${live ? "Merch sales only. Donations count toward their own goal." : "Merch is approved but not on sale yet, so there are no sales to count yet. This counter shows real orders once the shop is live."}</p>
      </div>`;
    el.innerHTML = `${milestone}
      <p class="eg-h mono">How an episode unlocks</p>
      <ol class="eg-flow" aria-label="Each episode unlocks for everyone after ${g.unit_goal} episode merch sales or when its donation goal is reached.">
        ${route("bag", g.unit_goal, "episode merch sales", "is-merch")}
        <li class="eg-or" aria-hidden="true"><span>or</span></li>
        ${route("heart", donate, "in donations", "is-don")}
        <li class="eg-to" aria-hidden="true"><i></i></li>
        ${route("lock", "Unlocked", "for everyone", "is-open")}
      </ol>
      <ul class="eg-facts">${facts.map(([c, t]) => `<li class="${c}">${t}</li>`).join("")}</ul>
      ${season.preview ? "" : '<p class="eg-thx">Thank you for your support in our story.</p>'}`;
    // Count up only when the real number changed since this visitor last saw it; otherwise show it as is.
    if (live && !reduced) {
      const key = `bc.ms.${next.n}`; let seen = null; try { seen = sessionStorage.getItem(key); } catch { /* ignore */ }
      const from = seen === null ? msNow : +seen; const out = $("[data-ms-now]", el);
      if (from !== msNow) { const t0 = performance.now(); const step = (t) => { const k = Math.min(1, (t - t0) / 1200); out.textContent = Math.round(from + (msNow - from) * (1 - (1 - k) ** 3)); if (k < 1) requestAnimationFrame(step); }; requestAnimationFrame(step); }
      try { sessionStorage.setItem(key, String(msNow)); } catch { /* ignore */ }
    }
    if (!reduced) { const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { el.classList.add("is-in"); io.disconnect(); } }), { threshold: 0.4 }); io.observe(el); }
    else el.classList.add("is-in");
    const d = $("[data-eg-demo]"); if (d) d.hidden = !season.preview;
  }
  const demoBtn = $("[data-eg-demo]");
  if (demoBtn) demoBtn.addEventListener("click", () => {
    demo = !demo;
    demoBtn.setAttribute("aria-pressed", String(demo));
    demoBtn.textContent = demo ? "Show real counts" : "Demo the fill";
    cl.toggle("is-demo", demo);
    items.forEach((it, i) => { if (it.goal && !it.demo) { const r = ((i * 37) % 97) / 97; it.demo = { ...it.goal, units: Math.round(40 + r * 190), chip_goal: 500, chipped: Math.round(60 + ((i * 53) % 89) / 89 * 400) }; } });
    renderList(); setLock(items[idx]);
  });
  const LOCK_SVG = `<svg viewBox="0 0 24 24" width="13" height="13"><path d="M7.5 11V8a4.5 4.5 0 0 1 9 0v3" fill="none" stroke="currentColor" stroke-width="2.6"/><rect x="5" y="11" width="14" height="10" rx="3" fill="currentColor"/></svg>`;
  function renderList() {
    list.innerHTML = items.map((it, i) => `
      <li style="--d:${i * 45}ms"><button type="button" class="eps-card${it.locked ? " is-locked" : ""}${it.teaser ? " is-teaser" : ""}" data-eps-i="${i}" style="--c:${it.color};--ci:${it.ink}" aria-label="${esc(it.label)}: ${esc(it.title)} (${stateOf(it)})">
        <span class="eps-card-art"><img src="${esc(it.poster)}" alt="" loading="lazy" draggable="false">
          <b class="eps-card-n">${it.key === "clip" ? "▶" : String(it.n).padStart(2, "0")}</b>
          ${it.locked ? `<span class="eps-card-lock" aria-hidden="true">${LOCK_SVG}</span>` : ""}
          <span class="eps-card-now mono" aria-hidden="true"><span class="eps-card-eq"><i></i><i></i><i></i></span>Now playing</span></span>
        <span class="eps-card-t"><span class="mono">${esc(it.label)}${it.minutes ? ` · ${it.minutes} min` : ""}</span><b>${esc(it.title)}</b>${merchGauge(it)}<span class="eps-card-s mono">${stateOf(it)}</span></span>
      </button></li>`).join("");
    replay(list, "is-in");
    fillGoals();
    markActive();
  }
  function markActive() {
    $$("[data-eps-i]").forEach((b) => { const on = +b.dataset.epsI === idx; b.classList.toggle("is-on", on); b.setAttribute("aria-current", on ? "true" : "false"); });
    const on = $(`[data-eps-i="${idx}"]`);
    if (on) list.scrollTo({ left: on.parentElement.offsetLeft - list.clientWidth / 2 + on.offsetWidth / 2, behavior: reduced ? "auto" : "smooth" });
  }
  // Drag the rail with a mouse (touch scrolls natively). A drag never counts as a click.
  let dragX = null, dragL = 0, dragged = false;
  list.addEventListener("pointerdown", (e) => { if (e.pointerType !== "mouse" || e.button) return; dragX = e.clientX; dragL = list.scrollLeft; dragged = false; });
  addEventListener("pointermove", (e) => {
    if (dragX == null) return;
    const dx = e.clientX - dragX;
    if (!dragged && Math.abs(dx) > 6) { dragged = true; list.classList.add("is-drag"); }
    if (dragged) list.scrollLeft = dragL - dx;
  });
  addEventListener("pointerup", () => { if (dragX == null) return; dragX = null; list.classList.remove("is-drag"); setTimeout(() => { dragged = false; }, 0); });
  list.addEventListener("click", (e) => { if (dragged) return; const b = e.target.closest("[data-eps-i]"); if (b) { wantPlay = true; select(+b.dataset.epsI, { play: true }); } });
  $$("[data-eps-scroll]").forEach((b) => b.addEventListener("click", () => list.scrollBy({ left: +b.dataset.epsScroll * list.clientWidth * 0.8, behavior: reduced ? "auto" : "smooth" })));
  // Soft edge fades only on the sides that have more to scroll.
  const edges = () => { list.classList.toggle("fade-l", list.scrollLeft > 8); list.classList.toggle("fade-r", list.scrollLeft < list.scrollWidth - list.clientWidth - 8); };
  list.addEventListener("scroll", edges, { passive: true }); addEventListener("resize", edges);

  /* ---------------- ambient glow behind the phone ---------------- */
  const ambi = [$("[data-eps-ambi-a]"), $("[data-eps-ambi-b]")]; let ambiOn = 0;
  function ambient(src) {
    if (ambi[ambiOn].getAttribute("src") === src) return;
    const next = ambi[1 - ambiOn];
    next.onload = () => { next.classList.add("is-on"); ambi[ambiOn].classList.remove("is-on"); ambiOn = 1 - ambiOn; };
    next.src = src;
  }

  /* ---------------- Dynamic Island ---------------- */
  let islandT;
  function islandSet(it, flash) {
    $("[data-eps-isl-img]").src = it.poster;
    $("[data-eps-isl-txt]").textContent = it.key === "clip" ? "Free clip" : `E${String(it.n).padStart(2, "0")} · ${stateOf(it)}`;
    if (!flash) return;
    island.classList.add("is-flash");
    clearTimeout(islandT); islandT = setTimeout(() => island.classList.remove("is-flash"), 1900);
  }

  /* ---------------- player ---------------- */
  function setPlaying(on) {
    cl.toggle("is-playing", on);
    [playBtn, big].forEach((b) => b.setAttribute("aria-label", on ? "Pause" : "Play"));
    wake();
  }
  function setLock(it) {
    const locked = it.locked || !it.ready;
    lock.hidden = !locked;
    cl.toggle("is-locked", locked);
    if (!locked) return;
    $("[data-eps-lock-t]").textContent = it.locked ? "Locked" : "Coming soon";
    const g = goalOf(it), rt = g ? routes(g) : [];
    $("[data-eps-lock-s]").textContent = it.locked
      ? (season.pass.on_sale
        ? `Get the Season pass${rt.length ? `, or it unlocks for everyone per ${rt.join(" or ")}` : ""}.`
        : rt.length ? `Unlocks for everyone per ${rt.join(" or ")}. The Season pass isn't on sale yet.` : "Unlocks with the Season pass, which isn't on sale yet.")
      : "This episode hasn't been uploaded yet.";
    const lg = $("[data-eps-lock-goal]");
    lg.hidden = !(it.locked && g && g.unit_goal > 0);
    if (!lg.hidden) {
      const p = Math.min(100, (g.units / g.unit_goal) * 100);
      lg.innerHTML = `<span class="mono">${demo ? "Demo · " : ""}${g.units} of ${g.unit_goal} sold</span><i style="--w:${p.toFixed(1)}%"></i>`;
    }
  }
  async function sourceFor(it) {
    if (it.src) return it.src;
    if (!WP || !WP.episodes || it.locked || !it.ready) return "";
    try {
      const r = await fetch(`${WP.episodes.api}/${it.n}/play`, { credentials: "same-origin", headers: { "X-WP-Nonce": WP.episodes.nonce } });
      if (!r.ok) return "";
      return (it.src = (await r.json()).src || "");
    } catch { return ""; }
  }

  let swapToken = 0;
  async function select(i, { play = false, dir = 0 } = {}) {
    i = (i + items.length) % items.length;
    const d = dir || (i > idx ? 1 : i < idx ? -1 : 0);
    idx = i; const it = items[i], token = ++swapToken;
    video.pause(); setPlaying(false);
    prop("--ep", it.color); prop("--ep-ink", it.ink);
    $("[data-eps-ep]").textContent = it.key === "clip" ? "S1 · Free clip" : `S1 · E${String(it.n).padStart(2, "0")}${it.minutes ? ` · ${it.minutes} min` : ""}`;
    words($("[data-eps-name]"), it.title);
    $("[data-eps-sum]").textContent = it.summary;
    $("[data-eps-badge]").textContent = stateOf(it);
    poster.src = it.poster;
    ambient(it.poster);
    islandSet(it, !!d);
    seek.value = 0; prop("--p", "0%");
    $("[data-eps-cur]").textContent = "0:00";
    $("[data-eps-dur]").textContent = it.minutes ? fmt(it.minutes * 60) : "0:00";
    setLock(it);
    cl.toggle("is-teaser", !!it.teaser);
    markActive();
    if (!reduced) { screen.style.setProperty("--dir", d || 1); replay(screen, "is-swap"); }
    cl.remove("has-video");
    video.removeAttribute("src"); video.load();
    if (it.locked || !it.ready) { if (play) nudge(); return; }
    const src = await sourceFor(it);
    if (token !== swapToken) return;
    if (!src) { setLock({ ...it, ready: false }); return; }
    video.src = src; video.poster = it.poster;
    if (play || wantPlay) start();
  }
  function start() { const p = video.play(); if (p && p.catch) p.catch(() => { /* autoplay refused: wait for a tap */ }); }
  function toggle() {
    const it = items[idx];
    if (it.locked || !it.ready) return nudge();
    if (!video.src) return select(idx, { play: true });
    if (video.paused) { userPaused = false; start(); } else { userPaused = true; video.pause(); }
  }
  function nudge() {
    replay(lock, "is-nudge");
    const u = $("[data-eps-pass] .eps-unlock");
    if (u) replay(u, "is-glow");
  }

  // Once you're watching (you pressed play or picked an episode), the controls step aside after a few
  // seconds; any touch, move or key brings them back. The muted preview keeps them in view.
  let idleT;
  function wake() {
    cl.remove("is-idle"); clearTimeout(idleT);
    if (wantPlay && cl.contains("is-playing")) idleT = setTimeout(() => cl.add("is-idle"), 3200);
  }
  ["pointermove", "pointerdown", "focusin", "keydown"].forEach((t) => phone.addEventListener(t, wake, { passive: true }));

  video.addEventListener("play", () => { setPlaying(true); cl.add("has-video"); });
  video.addEventListener("pause", () => setPlaying(false));
  video.addEventListener("loadedmetadata", () => { $("[data-eps-dur]").textContent = fmt(video.duration); });
  let seeking = false;
  video.addEventListener("timeupdate", () => {
    if (!video.duration || seeking) return;
    const p = video.currentTime / video.duration;
    seek.value = Math.round(p * 1000);
    prop("--p", `${(p * 100).toFixed(2)}%`);
    $("[data-eps-cur]").textContent = fmt(video.currentTime);
  });
  video.addEventListener("ended", () => { if (items[idx].key === "clip") { video.currentTime = 0; start(); } else select(idx + 1, { play: true }); });
  seek.addEventListener("input", () => {
    seeking = true; cl.add("is-seeking");
    prop("--p", `${seek.value / 10}%`);
    if (video.duration) $("[data-eps-cur]").textContent = fmt(video.duration * seek.value / 1000);
  });
  seek.addEventListener("change", () => { seeking = false; cl.remove("is-seeking"); if (video.duration) video.currentTime = video.duration * seek.value / 1000; });

  playBtn.addEventListener("click", () => { wantPlay = true; toggle(); });
  host.addEventListener("eps:play", () => { wantPlay = true; userPaused = false; if (video.paused) toggle(); });
  big.addEventListener("click", () => { wantPlay = true; toggle(); });
  $("[data-eps-prev]").addEventListener("click", () => select(idx - 1, { play: wantPlay }));
  $("[data-eps-next]").addEventListener("click", () => select(idx + 1, { play: wantPlay }));
  $("[data-eps-list-btn]").addEventListener("click", (e) => { e.preventDefault(); host.dispatchEvent(new CustomEvent("eps:close")); $("#eps-list").scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "center" }); });
  muteBtn.addEventListener("click", () => {
    video.muted = !video.muted;
    muteBtn.setAttribute("aria-pressed", String(!video.muted));
    muteBtn.setAttribute("aria-label", video.muted ? "Turn sound on" : "Mute");
    cl.toggle("is-sound", !video.muted);
  });
  video.muted = true;
  phone.addEventListener("keydown", (e) => {
    if (e.target.closest("input")) return;
    if (e.key === " " || e.key === "k") { e.preventDefault(); wantPlay = true; toggle(); }
    if (e.key === "ArrowRight") select(idx + 1, { play: wantPlay });
    if (e.key === "ArrowLeft") select(idx - 1, { play: wantPlay });
  });
  // Tap the picture while playing to show or hide the controls.
  $("[data-eps-media]").addEventListener("click", () => {
    if (!cl.contains("is-playing")) return;
    if (cl.contains("is-idle")) wake(); else { clearTimeout(idleT); cl.add("is-idle"); }
  });

  // Swipe the screen to change episode; the picture follows your finger a little.
  let sx = 0, sy = 0, swiping = false;
  screen.addEventListener("touchstart", (e) => { if (e.target.closest(".eps-bar")) return; sx = e.touches[0].clientX; sy = e.touches[0].clientY; swiping = true; }, { passive: true });
  screen.addEventListener("touchmove", (e) => {
    if (!swiping || reduced) return;
    const dx = e.touches[0].clientX - sx;
    if (Math.abs(dx) > Math.abs(e.touches[0].clientY - sy)) screen.style.setProperty("--drag", `${Math.round(dx * 0.25)}px`);
  }, { passive: true });
  screen.addEventListener("touchend", (e) => {
    if (!swiping) return; swiping = false; screen.style.setProperty("--drag", "0px");
    const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) select(idx + (dx < 0 ? 1 : -1), { play: wantPlay, dir: dx < 0 ? 1 : -1 });
  }, { passive: true });

  // Real clock in the status bar.
  const tick = () => { $("[data-eps-clock]").textContent = new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }).replace(/\s?[AP]M/i, ""); };
  tick(); setInterval(tick, 30000);

  // The free clip plays muted while the player is on screen (not with reduced motion or data saver,
  // and never again after you pause it yourself). Off screen it pauses, and resumes on return.
  const ratio = () => { const r = phone.getBoundingClientRect(); return Math.max(0, Math.min(r.bottom, innerHeight) - Math.max(r.top, 0)) / r.height; };
  function autoplay() {
    if (!video.src || !video.paused || ratio() < 0.3) return;
    if (resume || (items[idx].key === "clip" && !userPaused && !reduced && !saveData)) { resume = false; start(); }
  }
  new IntersectionObserver((es) => root.classList.toggle("is-inview", es[0].isIntersecting), { rootMargin: "100px" }).observe(root);
  new IntersectionObserver((es) => host.classList.toggle("is-inview", es[0].isIntersecting), { rootMargin: "100px" }).observe(host);
  new IntersectionObserver(() => {
    if (ratio() < 0.15) { if (!video.paused) { resume = true; video.pause(); } return; }
    autoplay();
  }, { threshold: [0, 0.15, 0.3, 0.6] }).observe(phone);
  document.addEventListener("bc:intro-done", () => setTimeout(autoplay, 400));

  // Intro copy: lines rise in and the stat numbers count up the first time they're on screen.
  const say = $("[data-eps-say]");
  const counts = $$("[data-count]");
  const countUp = (el) => {
    const to = +el.dataset.count, t0 = performance.now(), dur = 900 + to * 2;
    const step = (t) => { const k = Math.min(1, (t - t0) / dur); el.textContent = Math.round(to * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  };
  if (reduced) { if (say) say.classList.add("is-in"); }
  else {
    const io = new IntersectionObserver((es) => es.forEach((e) => {
      if (!e.isIntersecting) return;
      io.unobserve(e.target);
      if (e.target === say) say.classList.add("is-in"); else countUp(e.target);
    }), { threshold: 0.5 });
    if (say) io.observe(say);
    counts.forEach((c) => io.observe(c));
  }

  load().then(async () => {
    renderPass(); renderNote(); renderList(); edges();
    await select(0);
    autoplay();
    cl.add("is-ready");
  });
})();
