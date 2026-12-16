/* ==========================================================================
   BATHTUB CEOs — site background: bath-water light + rising soap bubbles
   - CSS draws two drifting caustics layers (bath light through water) behind
     every page (see .bath-bg in styles.css; texture from scripts/build-caustics.py).
   - This canvas adds a few soap bubbles that rise through the page, wobble,
     drift away from the cursor, speed up as you scroll, and pop near the top.
   Decoration only: pointer-events none, paused when the tab is hidden, off for
   reduced motion and on Save-Data. DPR capped at 1.5.
   ========================================================================== */
(function () {
  "use strict";
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  if (navigator.connection && navigator.connection.saveData) return;
  const host = document.querySelector("[data-bath-bg]");
  if (!host) return;
  const cv = document.createElement("canvas");
  cv.className = "bath-bubbles"; cv.setAttribute("aria-hidden", "true");
  host.append(cv);
  const ctx = cv.getContext("2d");
  const small = matchMedia("(max-width: 767px)").matches;
  const COUNT = small ? 9 : 18;
  let W = 0, H = 0, dpr = 1;

  /* one pre-rendered thin-film bubble sprite per tint (rim colour shifts like soap film) */
  const TINTS = [[169, 185, 255], [49, 84, 255], [214, 190, 138], [184, 245, 255]];
  const sprite = (rgb) => {
    const s = 128, c = document.createElement("canvas"); c.width = c.height = s;
    const g = c.getContext("2d"), r = s / 2 - 2;
    let gr = g.createRadialGradient(s / 2, s / 2, r * 0.55, s / 2, s / 2, r);
    gr.addColorStop(0, "rgba(255,255,255,0)");
    gr.addColorStop(0.78, `rgba(${rgb},0.10)`);
    gr.addColorStop(0.95, `rgba(${rgb},0.55)`);
    gr.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = gr; g.beginPath(); g.arc(s / 2, s / 2, r, 0, Math.PI * 2); g.fill();
    // second film band, offset: the iridescent shift
    gr = g.createRadialGradient(s * 0.46, s * 0.54, r * 0.7, s / 2, s / 2, r);
    gr.addColorStop(0, "rgba(255,255,255,0)"); gr.addColorStop(0.9, "rgba(255,190,230,0.22)"); gr.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gr; g.beginPath(); g.arc(s / 2, s / 2, r, 0, Math.PI * 2); g.fill();
    // window highlight
    g.fillStyle = "rgba(255,255,255,.85)";
    g.beginPath(); g.ellipse(s * 0.36, s * 0.32, r * 0.18, r * 0.09, -0.7, 0, Math.PI * 2); g.fill();
    g.fillStyle = "rgba(255,255,255,.5)";
    g.beginPath(); g.arc(s * 0.66, s * 0.7, r * 0.05, 0, Math.PI * 2); g.fill();
    return c;
  };
  const SPR = TINTS.map((t) => sprite(t.join(",")));

  const rand = (a, b) => a + Math.random() * (b - a);
  const make = (fresh) => ({
    x: rand(0, W), y: fresh ? rand(0, H) : H + rand(20, 160),
    r: rand(small ? 7 : 8, small ? 22 : 34), vy: rand(0.18, 0.5), ph: rand(0, 6.28), wob: rand(0.4, 1.2),
    s: (Math.random() * SPR.length) | 0, dx: 0, popAt: rand(0.04, 0.3), life: 0,
  });
  let B = [], rings = [];
  const resize = () => {
    dpr = Math.min(1.5, devicePixelRatio || 1);
    W = innerWidth; H = innerHeight;
    cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + "px"; cv.style.height = H + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (!B.length) B = Array.from({ length: COUNT }, () => make(true));
  };
  addEventListener("resize", resize, { passive: true });
  resize();

  let mx = -999, my = -999, lastY = scrollY, boost = 0;
  addEventListener("pointermove", (e) => { mx = e.clientX; my = e.clientY; }, { passive: true });
  addEventListener("scroll", () => { const d = scrollY - lastY; lastY = scrollY; boost = Math.max(-6, Math.min(6, boost + d * 0.04)); }, { passive: true });

  let raf = 0, t0 = performance.now();
  const frame = (t) => {
    const dt = Math.min(2.5, (t - t0) / 16.7); t0 = t;
    ctx.clearRect(0, 0, W, H);
    boost *= 0.92;
    for (let i = 0; i < B.length; i++) {
      const b = B[i];
      b.life += dt;
      b.ph += 0.02 * dt;
      // rise (scrolling down pushes them up faster, as if the water moved)
      b.y -= (b.vy + Math.max(0, boost) * 0.35) * dt;
      b.y += Math.max(0, -boost) * 0.2 * dt;
      // cursor: a soft push sideways
      const ddx = b.x - mx, ddy = b.y - my, d2 = ddx * ddx + ddy * ddy, R = 120;
      if (d2 < R * R) { const d = Math.sqrt(d2) || 1; b.dx += (ddx / d) * (1 - d / R) * 0.6; }
      b.dx *= 0.94;
      b.x += (Math.sin(b.ph) * b.wob * 0.35 + b.dx) * dt;
      const sq = 1 + Math.sin(b.ph * 1.7) * 0.05;   // the film breathes
      const fade = Math.min(1, b.life / 60);
      ctx.globalAlpha = 0.75 * fade;
      ctx.drawImage(SPR[b.s], b.x - b.r * sq, b.y - b.r / sq, b.r * 2 * sq, b.r * 2 / sq);
      if (b.y < H * b.popAt || b.x < -60 || b.x > W + 60) {
        if (b.y < H * b.popAt) rings.push({ x: b.x, y: b.y, r: b.r, k: 0 });
        B[i] = make(false);
      }
    }
    ctx.globalAlpha = 1;
    rings = rings.filter((g) => (g.k += 0.05 * dt) < 1);
    for (const g of rings) {
      ctx.strokeStyle = `rgba(49,84,255,${0.35 * (1 - g.k)})`; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(g.x, g.y, g.r * (1 + g.k * 0.9), 0, Math.PI * 2); ctx.stroke();
      for (let k = 0; k < 5; k++) {
        const a = k * 1.256 + g.r, d = g.r * (1 + g.k * 1.6);
        ctx.fillStyle = `rgba(169,185,255,${0.6 * (1 - g.k)})`;
        ctx.beginPath(); ctx.arc(g.x + Math.cos(a) * d, g.y + Math.sin(a) * d, 1.6, 0, Math.PI * 2); ctx.fill();
      }
    }
    raf = requestAnimationFrame(frame);
  };
  const start = () => { if (!raf) { t0 = performance.now(); raf = requestAnimationFrame(frame); } };
  const stop = () => { cancelAnimationFrame(raf); raf = 0; };
  document.addEventListener("visibilitychange", () => (document.hidden ? stop() : start()));
  start();
})();
