/* BATHTUB CEOs — Season 1 player (home page, below the menu).
   Episodes unlock with a Season pass. On WordPress the list, the lock state
   and the video links come from the server (bc/v1/episodes): a video address
   is only ever given to a viewer allowed to watch, as a short-lived signed
   link. The static preview has no payments, so every episode stays locked
   and only the free campaign clip plays. */
(() => {
  "use strict";
  const root = document.querySelector("[data-eps]");
  if (!root) return;
  const $ = (s, r = root) => r.querySelector(s);
  const $$ = (s, r = root) => [...r.querySelectorAll(s)];
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const saveData = navigator.connection && navigator.connection.saveData;
  const WP = window.BC_WP;
  const A = (p) => (WP && WP.assets && p.startsWith("assets/") ? WP.assets + p.slice(7) : p);
  const POSTERS = ["office-bathtub", "office-car", "office-beach", "office-coffee", "office-bedroom", "office-hotel", "office-airport", "office-rooftop", "look-01", "look-02", "look-03"].map((n) => A(`assets/img/${n}.webp`));
  const HUES = ["#2E5BFF", "#FF5A1F", "#12A150", "#7C4DFF", "#E8A100", "#0FA3B1", "#FF5FA8", "#2E5BFF", "#FF5A1F", "#12A150", "#7C4DFF"];

  const CLIP = {
    key: "clip", label: "Free clip", title: "Night shift", minutes: 0, ready: true, locked: false, free: true,
    summary: "A clip from the Drop 001 campaign shoot. Not an episode. Free to watch.",
    src: A("assets/video/campaign-night.mp4"), poster: A("assets/video/campaign-night.webp"), color: "#2E5BFF",
  };

  const video = $("[data-eps-video]"), poster = $("[data-eps-poster]"), lock = $("[data-eps-lock]");
  const phone = $("[data-eps-phone]"), screen = $("[data-eps-screen]");
  const playBtn = $("[data-eps-play]"), big = $("[data-eps-big]"), seek = $("[data-eps-seek]"), muteBtn = $("[data-eps-mute]");
  const list = $("[data-eps-list]");
  let items = [CLIP], season = null, idx = 0, wantPlay = false, userPaused = false, resume = false;

  const fmt = (s) => { s = Math.max(0, Math.floor(s || 0)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };

  /* ---------------- data ---------------- */
  function fromSeason(d) {
    season = d;
    items = [CLIP, ...d.episodes.map((e, i) => ({
      key: e.n, n: e.n, label: `Episode ${e.n}`,
      title: e.title || `Episode ${e.n}`, titled: !!e.title,
      summary: e.summary || "Title and summary to come.",
      minutes: e.minutes || 0, ready: !!e.ready, locked: !!e.locked, free: !!e.free,
      poster: e.poster || POSTERS[i % POSTERS.length], color: HUES[i % HUES.length],
    }))];
  }
  // Static preview: the season exists, nothing is uploaded or on sale, everything is locked.
  const PREVIEW = {
    season: 1, total: 11, owned: false, loggedIn: false, login: "", preview: true,
    pass: { on_sale: false, price: "", url: "" },
    episodes: Array.from({ length: 11 }, (_, i) => ({ n: i + 1, title: "", summary: "", minutes: 0, poster: "", ready: false, free: false, locked: true })),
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
      el.innerHTML = `<button type="button" class="btn btn-light eps-unlock" disabled aria-disabled="true">Season pass · not on sale yet</button>
        <p class="eps-pass-note">${season.preview ? "Preview: payments aren't switched on, so every episode stays locked here. Only the free campaign clip plays." : "Payments aren't switched on yet. Episodes unlock here as soon as the Season pass goes on sale."}</p>`;
    }
    const open = items.filter((x) => x.key !== "clip" && !x.locked).length;
    $("[data-eps-count]").textContent = `Season ${season.season} · ${season.total} episodes · ${open ? `${open} unlocked` : "all locked"}`;
  }

  /* ---------------- episode list ---------------- */
  const stateOf = (it) => it.key === "clip" ? "Free" : it.locked ? "Locked" : !it.ready ? "Coming soon" : it.free ? "Free" : "Unlocked";
  function renderList() {
    list.innerHTML = items.map((it, i) => `
      <li><button type="button" class="eps-card" data-eps-i="${i}" style="--c:${it.color}" aria-label="${esc(it.label)}: ${esc(it.title)} (${stateOf(it)})">
        <span class="eps-card-art"><img src="${esc(it.poster)}" alt="" loading="lazy" draggable="false"><b class="eps-card-n">${it.key === "clip" ? "▶" : String(it.n).padStart(2, "0")}</b>
          ${it.locked ? `<span class="eps-card-lock" aria-hidden="true"><svg viewBox="0 0 24 24" width="14" height="14"><path d="M7 11V8a5 5 0 0 1 10 0v3" fill="none" stroke="currentColor" stroke-width="2.4"/><rect x="5" y="11" width="14" height="10" rx="3" fill="currentColor"/></svg></span>` : ""}
          <span class="eps-card-eq" aria-hidden="true"><i></i><i></i><i></i></span></span>
        <span class="eps-card-t"><span class="mono">${esc(it.label)}${it.minutes ? ` · ${it.minutes} min` : ""}</span><b>${esc(it.title)}</b><span class="eps-card-s mono">${stateOf(it)}</span></span>
      </button></li>`).join("");
    markActive();
  }
  function markActive() {
    $$("[data-eps-i]").forEach((b) => { const on = +b.dataset.epsI === idx; b.classList.toggle("is-on", on); b.setAttribute("aria-current", on ? "true" : "false"); });
    const on = $(`[data-eps-i="${idx}"]`);
    if (on) list.scrollTo({ left: on.offsetLeft - list.clientWidth / 2 + on.offsetWidth / 2, behavior: reduced ? "auto" : "smooth" });
  }
  list.addEventListener("click", (e) => { const b = e.target.closest("[data-eps-i]"); if (b) select(+b.dataset.epsI, { play: true }); });
  $$("[data-eps-scroll]").forEach((b) => b.addEventListener("click", () => list.scrollBy({ left: +b.dataset.epsScroll * list.clientWidth * 0.8, behavior: reduced ? "auto" : "smooth" })));

  /* ---------------- player ---------------- */
  function setPlaying(on) {
    root.classList.toggle("is-playing", on);
    [playBtn, big].forEach((b) => b.setAttribute("aria-label", on ? "Pause" : "Play"));
  }
  function setLock(it) {
    const locked = it.locked || !it.ready;
    lock.hidden = !locked;
    root.classList.toggle("is-locked", locked);
    if (!locked) return;
    $("[data-eps-lock-t]").textContent = it.locked ? "Locked" : "Coming soon";
    $("[data-eps-lock-s]").textContent = it.locked
      ? (season.pass.on_sale ? `Unlock Season 1 to watch ${it.label.toLowerCase()}.` : "Unlocks with the Season pass, which isn't on sale yet.")
      : "This episode hasn't been uploaded yet.";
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
    root.style.setProperty("--ep", it.color);
    $("[data-eps-ep]").textContent = it.key === "clip" ? "S1 · Free clip" : `S1 · E${String(it.n).padStart(2, "0")}${it.minutes ? ` · ${it.minutes} min` : ""}`;
    $("[data-eps-name]").textContent = it.title;
    $("[data-eps-sum]").textContent = it.summary;
    $("[data-eps-badge]").textContent = stateOf(it);
    poster.src = it.poster; poster.alt = "";
    seek.value = 0; seek.style.setProperty("--p", "0%");
    $("[data-eps-cur]").textContent = "0:00";
    $("[data-eps-dur]").textContent = it.minutes ? fmt(it.minutes * 60) : "0:00";
    setLock(it);
    markActive();
    if (!reduced && d) { screen.style.setProperty("--dir", d); screen.classList.remove("is-swap"); void screen.offsetWidth; screen.classList.add("is-swap"); }
    root.classList.remove("has-video");
    video.removeAttribute("src"); video.load();
    if (it.locked || !it.ready) { if (play) nudge(); return; }
    const src = await sourceFor(it);
    if (token !== swapToken || !src) { if (!src) setLock({ ...it, ready: false }); return; }
    video.src = src; video.poster = it.poster;
    if (play || wantPlay) start();
  }
  function start() {
    const p = video.play();
    if (p && p.catch) p.catch(() => { /* autoplay refused: wait for a tap */ });
  }
  function toggle() {
    const it = items[idx];
    if (it.locked || !it.ready) return nudge();
    if (!video.src) return select(idx, { play: true });
    if (video.paused) { userPaused = false; start(); } else { userPaused = true; video.pause(); }
  }
  function nudge() {
    lock.classList.remove("is-nudge"); void lock.offsetWidth; lock.classList.add("is-nudge");
    $("[data-eps-pass] .eps-unlock")?.classList.add("is-glow");
    setTimeout(() => $("[data-eps-pass] .eps-unlock")?.classList.remove("is-glow"), 1400);
  }

  video.addEventListener("play", () => { setPlaying(true); root.classList.add("has-video"); });
  video.addEventListener("pause", () => setPlaying(false));
  video.addEventListener("loadedmetadata", () => { $("[data-eps-dur]").textContent = fmt(video.duration); });
  video.addEventListener("timeupdate", () => {
    if (!video.duration) return;
    const p = video.currentTime / video.duration;
    if (!seeking) seek.value = Math.round(p * 1000);
    seek.style.setProperty("--p", `${p * 100}%`);
    $("[data-eps-cur]").textContent = fmt(video.currentTime);
  });
  video.addEventListener("ended", () => { if (items[idx].key === "clip") { video.currentTime = 0; start(); } else select(idx + 1, { play: true }); });
  let seeking = false;
  seek.addEventListener("input", () => { seeking = true; seek.style.setProperty("--p", `${seek.value / 10}%`); if (video.duration) $("[data-eps-cur]").textContent = fmt(video.duration * seek.value / 1000); });
  seek.addEventListener("change", () => { seeking = false; if (video.duration) video.currentTime = video.duration * seek.value / 1000; });

  playBtn.addEventListener("click", () => { wantPlay = true; toggle(); });
  big.addEventListener("click", () => { wantPlay = true; toggle(); });
  $("[data-eps-prev]").addEventListener("click", () => select(idx - 1, { play: wantPlay }));
  $("[data-eps-next]").addEventListener("click", () => select(idx + 1, { play: wantPlay }));
  muteBtn.addEventListener("click", () => {
    video.muted = !video.muted;
    muteBtn.setAttribute("aria-pressed", String(!video.muted));
    muteBtn.setAttribute("aria-label", video.muted ? "Turn sound on" : "Mute");
    root.classList.toggle("is-sound", !video.muted);
  });
  video.muted = true;
  phone.addEventListener("keydown", (e) => {
    if (e.target.closest("input")) return;
    if (e.key === " " || e.key === "k") { e.preventDefault(); wantPlay = true; toggle(); }
    if (e.key === "ArrowRight") select(idx + 1, { play: wantPlay });
    if (e.key === "ArrowLeft") select(idx - 1, { play: wantPlay });
  });

  // Swipe the phone screen to change episode.
  let sx = 0, sy = 0;
  screen.addEventListener("touchstart", (e) => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
  screen.addEventListener("touchend", (e) => {
    if (e.target.closest(".eps-bar")) return;
    const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) select(idx + (dx < 0 ? 1 : -1), { play: wantPlay, dir: dx < 0 ? 1 : -1 });
  }, { passive: true });

  // Tilt toward the pointer (desktop), gently.
  if (!reduced && matchMedia("(pointer: fine)").matches) {
    const stage = $(".eps-stage");
    stage.addEventListener("pointermove", (e) => {
      const r = stage.getBoundingClientRect();
      phone.style.setProperty("--rx", `${((e.clientY - r.top) / r.height - 0.5) * -8}deg`);
      phone.style.setProperty("--ry", `${((e.clientX - r.left) / r.width - 0.5) * 10}deg`);
    });
    stage.addEventListener("pointerleave", () => { phone.style.setProperty("--rx", "0deg"); phone.style.setProperty("--ry", "0deg"); });
  }

  // Real clock in the status bar.
  const tick = () => { $("[data-eps-clock]").textContent = new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }).replace(/\s?[AP]M/i, ""); };
  tick(); setInterval(tick, 30000);

  // The free clip plays muted while the player is on screen (not with reduced motion or data saver,
  // and never again after you pause it yourself). Off screen, playback pauses and resumes on return.
  const ratio = () => { const r = phone.getBoundingClientRect(); return Math.max(0, Math.min(r.bottom, innerHeight) - Math.max(r.top, 0)) / r.height; };
  function autoplay() {
    const it = items[idx];
    if (!video.src || !video.paused) return;
    if (ratio() < 0.3) return;
    if (resume || (it.key === "clip" && !userPaused && !reduced && !saveData)) { resume = false; start(); }
  }
  new IntersectionObserver(() => {
    if (ratio() < 0.15) { if (!video.paused) { resume = true; video.pause(); userPaused = false; } return; }
    autoplay();
  }, { threshold: [0, 0.15, 0.3, 0.6] }).observe(phone);
  document.addEventListener("bc:intro-done", () => setTimeout(autoplay, 400));

  load().then(async () => {
    renderPass(); renderList();
    await select(0);
    autoplay();
    root.classList.add("is-ready");
  });
})();
