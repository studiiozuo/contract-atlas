/* ==========================================================================
   BATHTUB CEOs — Motion & interaction layer (progressive enhancement)
   Lenis smooth scroll · custom cursor · magnetic CTAs · 3D tilt + glare ·
   kinetic split headlines · scroll-velocity ticker · hero depth parallax ·
   page-transition curtain · one-time 3D intro.
   Everything is skipped under prefers-reduced-motion, and pointer-only
   effects are skipped on touch screens.
   ========================================================================== */
{
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const fine = matchMedia("(hover: hover) and (pointer: fine)").matches;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const root = document.documentElement;
  const ss = { get: (k) => { try { return sessionStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { sessionStorage.setItem(k, v); } catch { /* ignore */ } } };

  /* ---------------- page-transition curtain ---------------- */
  const curtain = $("[data-curtain]");
  if (curtain) {
    if (!reduced && ss.get("bc.nav") === "1") {
      curtain.classList.add("is-covering");
      requestAnimationFrame(() => requestAnimationFrame(() => curtain.classList.replace("is-covering", "is-leaving")));
      setTimeout(() => curtain.classList.remove("is-leaving"), 900);
    }
    ss.set("bc.nav", "0");
    document.addEventListener("click", (e) => {
      const a = e.target.closest("a[href]");
      if (!a || reduced || e.metaKey || e.ctrlKey || e.shiftKey || a.target === "_blank" || a.hasAttribute("download")) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin || url.pathname === location.pathname || !/\.html$|\/$/.test(url.pathname)) return;
      e.preventDefault(); ss.set("bc.nav", "1");
      curtain.classList.add("is-entering");
      setTimeout(() => { location.href = a.href; }, 520);
    });
    addEventListener("pageshow", (e) => { if (e.persisted) curtain.className = "page-curtain"; });
  }

  /* ---------------- one-time 3D intro (home, once per session) ---------------- */
  const intro = $("[data-intro]");
  if (intro) {
    if (reduced || ss.get("bc.intro") === "1") intro.remove();
    else {
      ss.set("bc.intro", "1"); root.classList.add("is-intro");
      const num = $("[data-intro-num]", intro); let n = 0;
      const tick = setInterval(() => { n = Math.min(100, n + 3 + Math.round(Math.random() * 9)); num.textContent = String(n).padStart(3, "0"); if (n >= 100) clearInterval(tick); }, 45);
      const done = () => { clearInterval(tick); num.textContent = "100"; intro.classList.add("is-done"); root.classList.remove("is-intro"); setTimeout(() => intro.remove(), 900); document.dispatchEvent(new Event("bc:intro-done")); };
      const timer = setTimeout(done, 1700);
      intro.addEventListener("click", () => { clearTimeout(timer); done(); });
    }
  }

  if (reduced) { window.BC_MOTION = { lenis: null }; }
  else {
    /* ---------------- Lenis smooth scroll ---------------- */
    let lenis = null;
    if (window.Lenis) {
      lenis = new Lenis({ duration: 1.1, easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)), smoothWheel: true });
      const raf = (t) => { lenis.raf(t); requestAnimationFrame(raf); }; requestAnimationFrame(raf);
      if (window.ScrollTrigger) lenis.on("scroll", ScrollTrigger.update);
      // anchor links glide
      document.addEventListener("click", (e) => { const a = e.target.closest('a[href^="#"]'); if (!a || a.getAttribute("href").length < 2) return; const t = $(a.getAttribute("href")); if (t) { e.preventDefault(); lenis.scrollTo(t, { offset: -90 }); } });
      // stop smooth scroll while a drawer/menu is open
      new MutationObserver(() => (root.style.overflow === "hidden" ? lenis.stop() : lenis.start())).observe(root, { attributes: true, attributeFilter: ["style"] });
    }
    window.BC_MOTION = { lenis };

    /* ---------------- scroll-velocity ticker + progress bar ---------------- */
    const track = $("[data-ticker]"); const anim = () => track?.getAnimations?.()[0];
    const bar = $("[data-progress]");
    let lastY = scrollY, vel = 0;
    const loop = () => {
      const y = scrollY; vel += ((y - lastY) - vel) * 0.15; lastY = y;
      const a = anim(); if (a) a.playbackRate = 1 + Math.min(6, Math.abs(vel) * 0.12);
      if (track) track.parentElement.style.transform = `skewX(${Math.max(-12, Math.min(12, -vel * 0.25))}deg)`;
      if (bar) bar.style.transform = `scaleX(${y / Math.max(1, document.documentElement.scrollHeight - innerHeight)})`;
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);

    /* ---------------- kinetic split headlines ---------------- */
    function split(el) {
      if (el.dataset.splitDone) return; el.dataset.splitDone = "1";
      const wrap = (node) => { const w = document.createElement("span"); w.className = "w"; const i = document.createElement("span"); i.className = "wi"; w.append(i); i.append(node); return w; };
      [...el.childNodes].forEach((n) => {
        if (n.nodeType === 3) {
          const frag = document.createDocumentFragment();
          n.textContent.split(/(\s+)/).forEach((part) => { if (!part) return; frag.append(/^\s+$/.test(part) ? document.createTextNode(part) : wrap(document.createTextNode(part))); });
          n.replaceWith(frag);
        } else if (n.nodeType === 1 && n.tagName !== "BR") n.replaceWith(wrap(n.cloneNode(true)));
      });
    }
    const go = () => {
      if (!window.gsap) return;
      $$("h2.display:not(.no-split), [data-split]").forEach((h) => {
        split(h);
        gsap.fromTo($$(".wi", h), { yPercent: 115, rotateX: -70, opacity: 0 }, { yPercent: 0, rotateX: 0, opacity: 1, duration: 1.1, stagger: 0.06, ease: "expo.out", scrollTrigger: window.ScrollTrigger ? { trigger: h, start: "top 88%", once: true } : undefined });
      });
      // Hero headline: 3D letter drop after intro
      const h1 = $("#hero-title");
      if (h1) { [...h1.children].forEach(split); gsap.fromTo($$(".wi", h1), { yPercent: 120, rotateX: -90, opacity: 0 }, { yPercent: 0, rotateX: 0, opacity: 1, duration: 1.3, stagger: 0.08, ease: "expo.out", delay: $("[data-intro]") ? 1.5 : 0.1 }); }
      // Parallax depth on [data-depth] elements
      if (window.ScrollTrigger) $$("[data-depth]").forEach((el) => gsap.to(el, { yPercent: -(+el.dataset.depth || 10), ease: "none", scrollTrigger: { trigger: el, start: "top bottom", end: "bottom top", scrub: true } }));
    };
    if (document.readyState === "complete") go(); else addEventListener("load", go);

    if (fine) {
      /* ---------------- custom cursor ---------------- */
      const dot = document.createElement("div"); dot.className = "cursor-dot";
      const ring = document.createElement("div"); ring.className = "cursor-ring"; ring.innerHTML = "<span></span>";
      document.body.append(dot, ring); root.classList.add("has-cursor");
      let mx = innerWidth / 2, my = innerHeight / 2, rx = mx, ry = my;
      addEventListener("pointermove", (e) => { mx = e.clientX; my = e.clientY; dot.style.transform = `translate(${mx}px,${my}px)`; }, { passive: true });
      const follow = () => { rx += (mx - rx) * 0.18; ry += (my - ry) * 0.18; ring.style.transform = `translate(${rx}px,${ry}px)`; requestAnimationFrame(follow); }; follow();
      const label = ring.querySelector("span");
      document.addEventListener("pointerover", (e) => {
        const media = e.target.closest(".pcard-media"), rail = e.target.closest("[data-rail]"), act = e.target.closest("a, button, select, input, label, [role=tab]");
        ring.classList.toggle("is-act", !!act && !media); ring.classList.toggle("is-label", !!(media || (rail && !act)));
        label.textContent = media && !act ? "Flip" : rail && !act ? "Drag" : "";
      });
      document.addEventListener("pointerdown", () => ring.classList.add("is-down")); document.addEventListener("pointerup", () => ring.classList.remove("is-down"));
      document.addEventListener("pointerleave", () => { dot.style.opacity = ring.style.opacity = "0"; }); document.addEventListener("pointerenter", () => { dot.style.opacity = ring.style.opacity = ""; });

      /* ---------------- magnetic CTAs ---------------- */
      document.addEventListener("pointermove", (e) => {
        $$(".btn-lime, .ceo-switch, [data-magnetic]").forEach((b) => {
          const r = b.getBoundingClientRect(); const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
          const dx = e.clientX - cx, dy = e.clientY - cy, d = Math.hypot(dx, dy);
          if (d < Math.max(r.width, r.height) * 0.9) b.style.transform = `translate(${dx * 0.22}px, ${dy * 0.32}px)`;
          else if (b.style.transform) b.style.transform = "";
        });
      }, { passive: true });

      /* ---------------- 3D tilt + glare ---------------- */
      document.addEventListener("pointermove", (e) => {
        const el = e.target.closest("[data-tilt], .pcard-media");
        $$(".is-tilting").forEach((t) => { if (t !== el) { t.classList.remove("is-tilting"); t.style.setProperty("--rx", "0deg"); t.style.setProperty("--ry", "0deg"); } });
        if (!el) return;
        const r = el.getBoundingClientRect(); const px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
        const max = +(el.dataset.tilt || 9);
        el.classList.add("is-tilting");
        el.style.setProperty("--rx", `${(0.5 - py) * max}deg`); el.style.setProperty("--ry", `${(px - 0.5) * max}deg`);
        el.style.setProperty("--mx", `${px * 100}%`); el.style.setProperty("--my", `${py * 100}%`);
      }, { passive: true });
    }

    /* ---------------- hero depth (pointer on desktop, gyro on phones) ---------------- */
    const hero = $("[data-hero-art-wrap]");
    if (hero) {
      const set = (x, y) => { hero.style.setProperty("--hx", x.toFixed(3)); hero.style.setProperty("--hy", y.toFixed(3)); };
      if (fine) addEventListener("pointermove", (e) => set(e.clientX / innerWidth - 0.5, e.clientY / innerHeight - 0.5), { passive: true });
      else addEventListener("deviceorientation", (e) => { if (e.gamma != null) set(Math.max(-0.5, Math.min(0.5, e.gamma / 60)), Math.max(-0.5, Math.min(0.5, (e.beta - 45) / 60))); }, { passive: true });
    }
  }
}
