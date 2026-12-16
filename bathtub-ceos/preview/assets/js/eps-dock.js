/* ==========================================================================
   BATHTUB CEOs — the Season 1 player, held in the hero bath
   At rest a real pair of wet hands (a cut-out of an AI-generated photo, see
   scripts/build-hero-hands.py) rises out of the hero tub's foam holding a phone
   sideways; the live player (episodes.js runs it) is laid onto that phone's
   screen, under the hands layer, so the thumbs sit over the picture.
   The hands follow the tub as it bobs and scrolls and sway toward the pointer.
   Pressing play, tapping the phone, or picking an episode in the Season 1 list
   lifts the player out of the hands to actual size in the middle of the screen;
   Close, Esc or the dimmed backdrop puts it back.
   ========================================================================== */
(function () {
  "use strict";
  const dock = document.querySelector("[data-eps-player]");
  const at = document.querySelector("[data-cx-dock-at]");
  if (!dock || !at) return;
  const hero = dock.closest(".cx-hero") || dock.parentElement;
  const box = dock.querySelector("[data-eps-dock-in]");
  const phone = dock.querySelector("[data-eps-phone]");
  const hands = dock.querySelector("[data-eps-hands]");
  const video = dock.querySelector("[data-eps-video]");
  const poster = dock.querySelector("[data-eps-poster]");
  const section = document.querySelector("[data-eps]");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const fine = matchMedia("(pointer: fine)").matches;
  const ANIM = 900;
  let open = false, busy = false, visible = true, raf = 0, lastFocus = null, doneT = 0;

  /* ---- geometry of the held phone ---- */
  const held = dock.querySelector("[data-eps-held]");
  const PW = 440;                                       // the player's width at rest, before scaling
  const meta = hands ? JSON.parse(hands.dataset.quad || "null") : null;
  const HW = 1000, HH = meta ? HW * meta.h / meta.w : 0; // the hands layer at scale 1
  const Q = meta ? meta.screen_pct.map(([x, y]) => [x / 100 * HW, y / 100 * HH]) : null;
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const QW = Q ? (dist(Q[0], Q[1]) + dist(Q[3], Q[2])) / 2 : PW;
  const QH = Q ? (dist(Q[0], Q[3]) + dist(Q[1], Q[2])) / 2 : PW * 9 / 19.5;
  const QC = Q ? Q.reduce((s, p) => [s[0] + p[0] / 4, s[1] + p[1] / 4], [0, 0]) : [0, 0];
  const QA = Q ? Math.atan2(Q[1][1] - Q[0][1], Q[1][0] - Q[0][0]) * 180 / Math.PI : 0;
  const REST_W = PW, REST_H = PW * QH / QW;             // the phone takes the photo's screen shape
  if (meta && held) {
    dock.classList.add("has-hands");
    held.style.setProperty("--hw", HW + "px"); held.style.setProperty("--hh", HH.toFixed(1) + "px");
    held.style.setProperty("--ox", QC[0].toFixed(1) + "px"); held.style.setProperty("--oy", QC[1].toFixed(1) + "px");
  }

  function set(x, y, s, r, w = REST_W, h = REST_H) {
    box.style.setProperty("--w", w.toFixed(1) + "px");
    box.style.setProperty("--h", h.toFixed(1) + "px");
    box.style.setProperty("--x", x.toFixed(1) + "px");
    box.style.setProperty("--y", y.toFixed(1) + "px");
    box.style.setProperty("--s", s.toFixed(4));
    box.style.setProperty("--r", r.toFixed(2) + "deg");
  }
  // the hands: their screen centre on the same spot, same angle, scaled so the screens match
  function setHeld(x, y, s, r) {
    if (!held || !meta) return;
    held.style.setProperty("--hx", x.toFixed(1) + "px");
    held.style.setProperty("--hy", y.toFixed(1) + "px");
    held.style.setProperty("--hs", (s * PW / QW).toFixed(4));
    held.style.setProperty("--r", (r - QA).toFixed(2) + "deg");
  }

  /* ---- rest: the screen sits on the nest in the tub image; the hands sway toward the pointer ---- */
  let sx = 0, sy = 0, tx = 0, ty = 0;
  function restIn(viewport) {
    const a = at.getBoundingClientRect();
    const h = viewport ? { left: 0, top: 0 } : hero.getBoundingClientRect();
    const s = Math.max(0.12, a.width / PW);
    const r = (meta ? QA : -4) + sx * 3;
    return [a.left + a.width / 2 - h.left + sx * 6, a.top + a.height / 2 - h.top + sy * 5, s, r];
  }
  const rest = (viewport) => { const v = restIn(viewport); set(...v); setHeld(...v); return v; };
  if (fine && !reduce) {
    hero.addEventListener("pointermove", (e) => {
      const r = hero.getBoundingClientRect();
      tx = ((e.clientX - r.left) / r.width - 0.5) * 2; ty = ((e.clientY - r.top) / r.height - 0.5) * 2;
      kick();
    }, { passive: true });
    hero.addEventListener("pointerleave", () => { tx = ty = 0; });
  }

  /* ---- open: actual size, in the episode's own shape (the free clip is portrait 3:4), uncropped ---- */
  function aspect() {
    if (video && video.videoWidth) return video.videoWidth / video.videoHeight;
    if (poster && poster.naturalWidth) return poster.naturalWidth / poster.naturalHeight;
    return 16 / 9;
  }
  function openTarget() {
    const a = aspect(), bez = 8;
    const maxW = Math.min(innerWidth - (innerWidth < 640 ? 16 : 64), 1400), maxH = innerHeight - (innerWidth < 640 ? 84 : 96);
    const w = Math.min(maxW, (maxH - bez) * a + bez), h = (w - bez) / a + bez;
    return [innerWidth / 2, innerHeight / 2 + (innerWidth < 640 ? 10 : 0), 1, 0, w, h];
  }

  function loop() {
    raf = 0;
    if (open || busy) return;
    sx += (tx - sx) * 0.06; sy += (ty - sy) * 0.06;
    rest(false);
    dock.classList.add("is-ready");
    if (visible) raf = requestAnimationFrame(loop);
  }
  const kick = () => { if (!raf) raf = requestAnimationFrame(loop); };

  function settle(fn) {
    clearTimeout(doneT);
    const end = () => { box.removeEventListener("transitionend", onEnd); clearTimeout(doneT); fn(); };
    const onEnd = (e) => { if (e.target === box && e.propertyName === "transform") end(); };
    if (reduce) return end();
    box.addEventListener("transitionend", onEnd);
    doneT = setTimeout(end, ANIM + 150);
  }

  function openIt() {
    if (open) return;
    open = true; busy = true;
    lastFocus = document.activeElement;
    dock.classList.add("is-open");                       // fixed to the window, still held
    document.documentElement.classList.add("eps-dock-lock");
    rest(true);
    box.getBoundingClientRect();                         // commit the start frame
    dock.classList.add("is-anim", "is-big");             // the player leaves the hands
    set(...openTarget());
    box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true");
    settle(() => { busy = false; dock.classList.remove("is-anim"); });
    const pb = dock.querySelector("[data-eps-play]");
    if (pb) pb.focus({ preventScroll: true });
  }
  function closeIt() {
    if (!open) return;
    open = false; busy = true;
    if (video && !video.muted && !video.paused) video.pause();   // sound off when it goes back
    dock.classList.add("is-anim", "is-closing");
    dock.classList.remove("is-big");
    rest(true);
    box.setAttribute("role", "group"); box.removeAttribute("aria-modal");
    settle(() => {
      dock.classList.remove("is-open", "is-anim", "is-closing");
      document.documentElement.classList.remove("eps-dock-lock");
      busy = false; kick();
      if (lastFocus && lastFocus.focus && !box.contains(lastFocus)) lastFocus.focus({ preventScroll: true });
    });
  }
  const play = () => dock.dispatchEvent(new CustomEvent("eps:play"));

  // a tap on the held phone (or the hands) opens it and starts the episode
  box.addEventListener("click", (e) => {
    if (open) return;
    e.preventDefault(); e.stopPropagation();
    openIt(); play();
  }, true);
  box.addEventListener("keydown", (e) => {
    if (open) return;
    if (e.key === "Enter" || e.key === " " || e.key === "k") { e.preventDefault(); e.stopPropagation(); openIt(); play(); }
  }, true);
  dock.querySelectorAll("[data-eps-dock-close]").forEach((b) => b.addEventListener("click", (e) => { e.stopPropagation(); closeIt(); }));
  dock.addEventListener("eps:close", closeIt);
  addEventListener("keydown", (e) => { if (open && e.key === "Escape") closeIt(); });

  // picking an episode, or "Watch the free clip", in the Season 1 section opens the player where you are
  if (section) {
    section.addEventListener("click", (e) => {
      if (e.target.closest("[data-eps-watch]")) {
        openIt();
        const first = section.querySelector('[data-eps-i="0"]');
        if (first) first.click(); else play();
      } else if (e.target.closest("[data-eps-i]")) openIt();
    });
  }

  addEventListener("resize", () => { if (open && !busy) set(...openTarget()); else kick(); }, { passive: true });
  // a new episode (or its poster) can have another shape: reshape the open player to it
  const reshape = () => { if (open) { dock.classList.add("is-anim"); set(...openTarget()); settle(() => { if (!busy) dock.classList.remove("is-anim"); }); } };
  if (video) video.addEventListener("loadedmetadata", reshape);
  if (poster) poster.addEventListener("load", () => { if (!video || !video.videoWidth) reshape(); });
  new IntersectionObserver((es) => { visible = es[0].isIntersecting; if (visible) kick(); }, { rootMargin: "120px" }).observe(hero);
  addEventListener("load", kick);
  kick();
})();
