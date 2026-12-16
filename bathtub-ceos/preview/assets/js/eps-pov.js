/* ==========================================================================
   BATHTUB CEOs — Season 1 player, over-the-shoulder POV
   The section shows an AI-generated photo taken from behind a CEO in a bubble
   bath, holding a phone sideways. The live player (all its buttons work) is
   warped onto that phone's screen with a CSS matrix3d homography, using the
   screen corners scripts/build-pov-player.py found in the photo.
   ========================================================================== */
(function () {
  "use strict";
  const stage = document.querySelector("[data-eps-pov-stage]");
  if (!stage) return;
  const pov = stage.querySelector("[data-eps-pov]");
  const img = stage.querySelector("[data-eps-pov-img]");
  const phone = stage.querySelector("[data-eps-phone]");
  const meta = JSON.parse(pov.dataset.quad || "null");
  if (!meta || !phone || !img) return;
  const W = meta.w, H = meta.h;
  const Q = meta.corners_pct.map(([x, y]) => [x / 100 * W, y / 100 * H]);   // photo px: tl, tr, br, bl
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const qw = (dist(Q[0], Q[1]) + dist(Q[3], Q[2])) / 2;
  const qc = Q.reduce((s, p) => [s[0] + p[0] / 4, s[1] + p[1] / 4], [0, 0]);

  // unit square -> quad (Heckbert), then pre-scaled to the element's w x h
  function matrix(w, h, d) {
    const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = d;
    const dx1 = x1 - x2, dx2 = x3 - x2, sx = x0 - x1 + x2 - x3;
    const dy1 = y1 - y2, dy2 = y3 - y2, sy = y0 - y1 + y2 - y3;
    const den = dx1 * dy2 - dx2 * dy1;
    const g = (sx * dy2 - dx2 * sy) / den, k = (dx1 * sy - sx * dy1) / den;
    const a = x1 - x0 + g * x1, b = x3 - x0 + k * x3, c = x0;
    const e = y1 - y0 + g * y1, f = y3 - y0 + k * y3, t = y0;
    const m = [a / w, e / w, 0, g / w, b / h, f / h, 0, k / h, 0, 0, 1, 0, c, t, 0, 1];
    return `matrix3d(${m.map((v) => +v.toFixed(8)).join(",")})`;
  }

  /* z = 0: wide over-the-shoulder shot; z = 1: the camera dollies in on the phone while an episode plays */
  let z = 0, zFrom = 0, zTo = 0, t0 = 0, raf = 0;
  const DUR = 950, ease = (t) => 1 - Math.pow(1 - t, 4);
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const lerp = (a, b, t) => a + (b - a) * t;

  function layout() {
    const cw = pov.clientWidth, ch = pov.clientHeight;
    if (!cw || !ch) return;
    const wide = cw >= 900;
    const S0 = wide ? Math.min(400, cw * 0.33) : Math.min(360, cw * 0.7);          // at rest
    const S1 = Math.min(wide ? cw * 0.62 : cw * 0.94, ch * 0.82 * (qw / (dist(Q[0], Q[3]) + dist(Q[1], Q[2])) * 2)); // playing
    const S = lerp(S0, Math.max(S0, S1), z);   // on-screen width of the phone's screen
    const k = S / qw;
    const Wd = W * k, Hd = H * k;
    let left = cw * lerp(wide ? 0.66 : 0.56, 0.5, z) - qc[0] * k;
    let top = ch * 0.5 - qc[1] * k;
    left = Math.min(0, Math.max(cw - Wd, left));
    top = Math.min(0, Math.max(ch - Hd, top));
    Object.assign(img.style, { width: Wd + "px", height: Hd + "px", left: left + "px", top: top + "px" });
    if (z === 0) img.sizes = Math.round(Wd) + "px";
    const pw = phone.offsetWidth, ph = phone.offsetHeight;
    const dst = Q.map(([x, y]) => [x * k + left, y * k + top]);
    phone.style.setProperty("--pov-m", matrix(pw, ph, dst));
    stage.classList.add("is-pov-ready");
  }
  function zoomTo(target) {
    if (target === zTo) return;
    zFrom = z; zTo = target; t0 = performance.now();
    stage.classList.toggle("is-pov-zoom", target === 1);
    if (reduce) { z = target; return layout(); }
    cancelAnimationFrame(raf);
    const step = (t) => {
      const p = Math.min(1, (t - t0) / DUR);
      z = lerp(zFrom, zTo, ease(p));
      layout();
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
  }
  // follow the player's real state: zoom in while an episode plays, ease back out when it stops
  const section = stage.closest(".eps");
  let outTimer = 0;
  if (section) {
    // only a play the visitor starts zooms in; the muted autoplay preview keeps the wide shot
    let asked = false;
    section.addEventListener("click", (e) => { if (e.target.closest("[data-eps-play], [data-eps-big], [data-eps-i], [data-eps-next], [data-eps-prev]")) { asked = true; setTimeout(sync, 60); } }, true);
    section.addEventListener("keydown", (e) => { if (e.key === " " || e.key === "k") { asked = true; setTimeout(sync, 60); } }, true);
    var sync = () => {
      clearTimeout(outTimer);
      if (asked && section.classList.contains("is-playing")) zoomTo(1);
      else outTimer = setTimeout(() => zoomTo(0), 700);   // a quick pause/skip does not bounce the camera
    };
    new MutationObserver(sync).observe(section, { attributes: true, attributeFilter: ["class"] });
    sync();
  }
  new ResizeObserver(layout).observe(pov);
  addEventListener("resize", layout, { passive: true });
  layout();
})();
