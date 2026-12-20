/* BATHTUB CEOs — Executive Nexus runtime (classic script, deferred, no dependencies)
   · Render tiers (§17): ULTRA / BALANCED / LITE. Auto-picked in the <head> script from
     device hints; a manual choice is stored locally (bc.tier). ULTRA needs WebGL2.
   · Z / J chamber loops (§07): muted, inline, only while on screen, never on LITE.
   · "Enter the Nexus": turns CEO Mode on (the immersive view, §10), then follows its link.
   · Intro particles (§06): red and blue motes converge on the emblem. The intro itself
     (timing, skip, once per session) lives in motion.js.
   Nothing here talks to a server. */
(() => {
  "use strict";
  const root = document.documentElement;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const TIERS = ["auto", "ultra", "balanced", "lite"];
  const store = {
    get() { try { return localStorage.getItem("bc.tier") || "auto"; } catch { return "auto"; } },
    set(v) { try { localStorage.setItem("bc.tier", v); } catch { /* storage unavailable */ } },
  };

  const hasWebGL2 = (() => { try { return !!document.createElement("canvas").getContext("webgl2"); } catch { return false; } })();
  if (root.dataset.tier === "ultra" && !hasWebGL2) root.dataset.tier = "balanced";

  function autoTier() {
    const n = navigator, m = n.deviceMemory || 4, c = n.hardwareConcurrency || 4, s = n.connection && n.connection.saveData;
    if (reduced || s || m <= 2 || c <= 2) return "lite";
    if (hasWebGL2 && m >= 8 && c >= 8 && matchMedia("(min-width:1024px) and (pointer:fine)").matches) return "ultra";
    return "balanced";
  }
  function applyTier(choice) {
    const t = choice === "auto" ? autoTier() : choice === "ultra" && !hasWebGL2 ? "balanced" : choice;
    root.dataset.tier = t;
    document.querySelectorAll("[data-nx-tier]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.nxTier === choice)));
    document.querySelectorAll("[data-nx-tier-now]").forEach((el) => { el.textContent = t.toUpperCase() + (choice === "auto" ? " · auto" : ""); });
    document.dispatchEvent(new CustomEvent("bc:tier", { detail: { tier: t, choice } }));
    syncLoops();
  }
  window.BC_NEXUS = { tier: () => root.dataset.tier, setTier: (v) => { if (TIERS.includes(v)) { store.set(v); applyTier(v); } } };

  /* ---- chamber loops ---- */
  const loops = [...document.querySelectorAll("[data-nx-loop]")];
  const visible = new WeakMap();
  function playOK() { return !reduced && root.dataset.tier !== "lite" && !document.hidden; }
  function sync(v) {
    if (playOK() && visible.get(v)) {
      if (v.preload === "none") v.preload = "auto";
      const p = v.play(); if (p && p.catch) p.catch(() => { /* autoplay refused: the poster image stays */ });
    } else if (!v.paused) v.pause();
  }
  function syncLoops() { loops.forEach(sync); }
  loops.forEach((v) => {
    v.addEventListener("playing", () => v.classList.add("is-playing"));
    v.addEventListener("error", () => v.classList.remove("is-playing"), true);
  });
  if (loops.length && "IntersectionObserver" in window) {
    const io = new IntersectionObserver((es) => es.forEach((e) => { visible.set(e.target, e.isIntersecting); sync(e.target); }), { rootMargin: "120px" });
    // start after the page has painted so the loops never compete with the LCP image
    const start = () => loops.forEach((v) => io.observe(v));
    if (document.readyState === "complete") setTimeout(start, 600); else addEventListener("load", () => setTimeout(start, 600), { once: true });
    document.addEventListener("visibilitychange", syncLoops);
  }

  /* ---- render-tier control ---- */
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-nx-tier]"); if (!b) return;
    store.set(b.dataset.nxTier); applyTier(b.dataset.nxTier);
  });

  /* ---- Enter the Nexus ---- */
  document.addEventListener("click", (e) => {
    const a = e.target.closest("[data-nexus-enter]"); if (!a) return;
    // Off → on: CEO Mode opens the Agent Floor (the Nexus view), so stay there instead of scrolling behind it.
    // Already on: just follow the link to the workforce section.
    if (!root.classList.contains("ceo-mode")) { const t = document.querySelector("[data-ceo-toggle]"); if (t) { e.preventDefault(); t.click(); } }
  });

  /* ---- intro particles ---- */
  const fx = document.querySelector("[data-nx-intro-fx]");
  if (fx && !reduced && root.dataset.tier !== "lite") {
    const ctx = fx.getContext("2d");
    const dpr = Math.min(2, devicePixelRatio || 1);
    let W = 0, H = 0;
    const size = () => { W = fx.clientWidth; H = fx.clientHeight; fx.width = W * dpr; fx.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); };
    size(); addEventListener("resize", size);
    const N = root.dataset.tier === "ultra" ? 900 : 420;
    const P = Array.from({ length: N }, (_, i) => {
      const left = i % 2 === 0, a = Math.random() * Math.PI * 2, r = .55 + Math.random() * .6;
      return { left, a, r, s: .6 + Math.random() * 1.8, d: Math.random() * .35, tw: Math.random() * 6 };
    });
    const t0 = performance.now(); let raf = 0;
    const ease = (x) => 1 - Math.pow(1 - x, 3);
    const frame = (now) => {
      if (!fx.isConnected) return cancelAnimationFrame(raf);
      const t = (now - t0) / 1000; ctx.clearRect(0, 0, W, H);
      const cx = W / 2, cy = H * .44, R = Math.hypot(W, H) * .5;
      ctx.globalCompositeOperation = "lighter";
      for (const p of P) {
        const k = ease(Math.min(1, Math.max(0, (t - p.d) / 1.9)));          // converge over ~1.9 s
        const sx = cx + Math.cos(p.a) * R * p.r + (p.left ? -W * .25 : W * .25);
        const sy = cy + Math.sin(p.a) * R * p.r * .6;
        const ex = cx + Math.cos(p.a * 3) * 26 * (1 - k * .6), ey = cy + Math.sin(p.a * 3) * 26 * (1 - k * .6);
        const x = sx + (ex - sx) * k, y = sy + (ey - sy) * k;
        const fade = t > 2.3 ? Math.max(0, 1 - (t - 2.3) / .7) : 1;            // dissolve into the emblem
        const al = (.25 + .6 * Math.abs(Math.sin(t * 2 + p.tw))) * fade;
        ctx.fillStyle = p.left ? `rgba(255, 122, 69,${al})` : `rgba(231, 182, 94,${al})`;
        ctx.fillRect(x, y, p.s, p.s);
        if (p.s > 2) { ctx.fillStyle = `rgba(79, 224, 189,${al * .35})`; ctx.fillRect(x + .5, y + .5, 1, 1); }
      }
      ctx.globalCompositeOperation = "source-over";
      if (t < 3.4) raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
  }

  /* initial UI state */
  const init = () => applyTier(store.get());
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true }); else init();
})();
