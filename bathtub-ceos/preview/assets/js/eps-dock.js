/* ==========================================================================
   BATHTUB CEOs — the Season 1 player, docked in the hero bath
   At rest the live player (episodes.js runs it) sits propped in the foam of the
   hero tub and follows the tub as it bobs and scrolls. Pressing play, tapping the
   resting phone, or picking an episode in the Season 1 list expands it into a
   full-size player in the middle of the screen; Close, Esc or the dimmed backdrop
   sends it back into the tub.
   ========================================================================== */
(function () {
  "use strict";
  const dock = document.querySelector("[data-eps-player]");
  const at = document.querySelector("[data-cx-dock-at]");
  if (!dock || !at) return;
  const hero = dock.closest(".cx-hero") || dock.parentElement;
  const box = dock.querySelector("[data-eps-dock-in]");
  const video = dock.querySelector("[data-eps-video]");
  const section = document.querySelector("[data-eps]");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const TILT = -4;                       // resting angle in the foam, degrees
  const ANIM = 900;
  let open = false, busy = false, visible = true, raf = 0, lastFocus = null, doneT = 0;

  const poster = dock.querySelector("[data-eps-poster]");
  const REST_W = 440, REST_H = 440 * 9 / 19.5;
  function set(x, y, s, r, w = REST_W, h = REST_H) {
    box.style.setProperty("--w", w.toFixed(1) + "px");
    box.style.setProperty("--h", h.toFixed(1) + "px");
    box.style.setProperty("--x", x.toFixed(1) + "px");
    box.style.setProperty("--y", y.toFixed(1) + "px");
    box.style.setProperty("--s", s.toFixed(4));
    box.style.setProperty("--r", r + "deg");
  }
  // resting: centre on the nest in the tub image (which bobs, tilts and scales with scroll)
  function restIn(viewport) {
    const a = at.getBoundingClientRect();
    const h = viewport ? { left: 0, top: 0 } : hero.getBoundingClientRect();
    return [a.left + a.width / 2 - h.left, a.top + a.height / 2 - h.top, Math.max(0.2, a.width / REST_W), TILT];
  }
  // open: actual size. The screen takes the episode's own shape (the free clip is portrait 3:4)
  // and fills as much of the window as it can, so the whole picture shows, uncropped.
  function aspect() {
    if (video && video.videoWidth) return video.videoWidth / video.videoHeight;
    if (poster && poster.naturalWidth) return poster.naturalWidth / poster.naturalHeight;
    return 16 / 9;
  }
  function openTarget() {
    const a = aspect(), bez = 8;
    const maxW = Math.min(innerWidth - (innerWidth < 640 ? 16 : 64), 1400), maxH = innerHeight - (innerWidth < 640 ? 84 : 96);
    let w = Math.min(maxW, (maxH - bez) * a + bez), h = (w - bez) / a + bez;
    return [innerWidth / 2, innerHeight / 2 + (innerWidth < 640 ? 10 : 0), 1, 0, w, h];
  }
  function loop() {
    raf = 0;
    if (open || busy) return;
    set(...restIn(false));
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
    const start = restIn(true);
    dock.classList.add("is-open");
    document.documentElement.classList.add("eps-dock-lock");
    set(...start);
    box.getBoundingClientRect();         // commit the start frame before animating
    dock.classList.add("is-anim");
    set(...openTarget());
    box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true");
    settle(() => { busy = false; dock.classList.remove("is-anim"); });
    const pb = dock.querySelector("[data-eps-play]");
    if (pb) pb.focus({ preventScroll: true });
  }
  function closeIt() {
    if (!open) return;
    open = false; busy = true;
    if (video && !video.muted && !video.paused) video.pause();   // sound off when it goes back in the tub
    dock.classList.add("is-anim", "is-closing");
    set(...restIn(true));
    box.setAttribute("role", "group"); box.removeAttribute("aria-modal");
    settle(() => {
      dock.classList.remove("is-open", "is-anim", "is-closing");
      document.documentElement.classList.remove("eps-dock-lock");
      busy = false; kick();
      if (lastFocus && lastFocus.focus && !box.contains(lastFocus)) lastFocus.focus({ preventScroll: true });
    });
  }
  const play = () => dock.dispatchEvent(new CustomEvent("eps:play"));

  // a tap anywhere on the resting phone opens it and starts the episode
  box.addEventListener("click", (e) => {
    if (open) return;
    e.preventDefault(); e.stopPropagation();
    openIt(); play();
  }, true);
  box.addEventListener("keydown", (e) => {
    if (open) return;
    if (e.key === "Enter" || e.key === " " || e.key === "k") { e.preventDefault(); e.stopPropagation(); openIt(); play(); }
  }, true);
  // pressing play on the open player is handled by episodes.js; the dock just stays open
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
