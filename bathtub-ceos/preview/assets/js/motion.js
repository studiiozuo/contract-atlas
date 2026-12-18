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
    // Executive Nexus intro (brief §06): ~3.2 s, once per session, skippable, never shown with
    // reduced motion or on the LITE render tier. The page is already rendered underneath.
    const lite = root.dataset.tier === "lite";
    if (reduced || lite || ss.get("bc.intro") === "1") intro.remove();
    else {
      ss.set("bc.intro", "1"); root.classList.add("is-intro");
      const label = $("[data-intro-num]", intro);
      const beats = ["Crimson protocol", "Electric protocol", "Executive Nexus"]; let b = 0;
      const tick = setInterval(() => { if (label && b < beats.length) label.textContent = beats[b++]; }, 900);
      let gone = false;
      const done = () => {
        if (gone) return; gone = true; clearInterval(tick); clearTimeout(timer);
        intro.classList.add("is-done"); root.classList.remove("is-intro");
        document.removeEventListener("keydown", onKey);
        setTimeout(() => intro.remove(), 900); document.dispatchEvent(new Event("bc:intro-done"));
      };
      const onKey = (e) => { if (e.key === "Escape" || e.key === "Enter" || e.key === " ") done(); };
      const timer = setTimeout(done, 3200);
      intro.addEventListener("click", done);
      document.addEventListener("keydown", onKey);
      requestAnimationFrame(() => intro.classList.add("is-live"));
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
      const a = anim(); if (a) a.playbackRate = 1 + Math.min(1.5, Math.abs(vel) * 0.04); // KineticMarquee: slow, scroll nudges it gently
      if (bar) bar.style.transform = `scaleX(${y / Math.max(1, document.documentElement.scrollHeight - innerHeight)})`;
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);

    /* ---------------- kinetic split headlines ---------------- */
    function split(el) {
      if (el.dataset.splitDone) return; el.dataset.splitDone = "1";
      // multi-word inline spans (e.g. the accent phrase) become one span per word, so lines can still break between them
      [...el.children].forEach((c) => {
        if (c.tagName === "BR" || c.children.length || !/\S\s+\S/.test(c.textContent)) return;
        const frag = document.createDocumentFragment();
        c.textContent.trim().split(/\s+/).forEach((word, i) => { if (i) frag.append(" "); const k = c.cloneNode(false); k.textContent = word; frag.append(k); });
        c.replaceWith(frag);
      });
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
      if (!window.gsap) { $$(".ul-draw, h2.display, #hero-title").forEach((e) => e.classList.add("is-in")); return; }
      $$("h2.display:not(.no-split), [data-split]").forEach((h) => {
        split(h);
        // AnimatedWordReveal: each word rises out of its own mask
        gsap.fromTo($$(".wi", h), { yPercent: 110 }, { yPercent: 0, duration: 1.15, stagger: 0.07, ease: "expo.out", scrollTrigger: window.ScrollTrigger ? { trigger: h, start: "top 88%", once: true } : undefined, onComplete: () => h.classList.add("is-in") });
      });
      // Hero headline: 3D letter drop after intro
      const h1 = $("#hero-title");
      if (h1) { [...h1.children].forEach(split); gsap.fromTo($$(".wi", h1), { yPercent: 112 }, { yPercent: 0, duration: 1.3, stagger: 0.11, ease: "expo.out", delay: $("[data-intro]") ? 1.5 : 0.1, onComplete: () => h1.classList.add("is-in") }); }
      // Hero depth: the campaign frame eases back and the photo drifts as you scroll away
      const art = $("[data-hero-art]");
      if (art && window.ScrollTrigger) {
        gsap.to(art, { scale: 0.92, yPercent: 5, borderRadius: 44, ease: "none", scrollTrigger: { trigger: art, start: "top 20%", end: "bottom top", scrub: true } });
        gsap.to($$("img, video", art), { yPercent: 8, scale: 1.08, ease: "none", scrollTrigger: { trigger: art, start: "top 20%", end: "bottom top", scrub: true } });
      }
      // Parallax depth on [data-depth] elements
      if (window.ScrollTrigger) $$("[data-depth]").forEach((el) => gsap.to(el, { yPercent: -(+el.dataset.depth || 10), ease: "none", scrollTrigger: { trigger: el, start: "top bottom", end: "bottom top", scrub: true } }));
    };
    /* ---------------- Tub Type: kinetic variable weight ----------------
       Headlines are set in Tub Display (a variable font, 300–800). Each letter's
       weight follows the pointer (desktop) or the finger (phones) like a lens,
       a weight wave sweeps through each headline as it arrives, and the hero
       headline thins out as you scroll past it. Serif accents are left still. */
    function splitChars(el) {
      if (el.dataset.chars) return; el.dataset.chars = "1";
      if (!el.hasAttribute("aria-label")) el.setAttribute("aria-label", el.textContent.replace(/\s+/g, " ").trim());
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); const nodes = [];
      while (walker.nextNode()) nodes.push(walker.currentNode);
      nodes.forEach((n) => {
        if (!n.textContent.trim() || n.parentElement.closest(".outline-text, .accent-ceo, .serif")) return;
        const frag = document.createDocumentFragment();
        for (const c of n.textContent) { if (/\s/.test(c)) frag.append(c); else { const sp = document.createElement("span"); sp.className = "ch"; sp.setAttribute("aria-hidden", "true"); sp.textContent = c; frag.append(sp); } }
        n.replaceWith(frag);
      });
    }
    function kinetic() {
      const heads = $$("[data-kinetic]");
      if (!heads.length) return;
      const state = new Map();
      heads.forEach((h) => { splitChars(h); state.set(h, { base: 700, px: -1e4, py: -1e4, chars: $$(".ch", h), on: false }); });
      const MAX = 800, MIN = 400;
      // Fit: words are unbreakable once split, so shrink a headline until its longest word fits (with room for the lens to swell it)
      const fit = () => heads.forEach((h) => {
        h.style.fontSize = ""; const avail = h.clientWidth; if (!avail) return;
        const widest = Math.max(0, ...$$(".w", h).map((w) => w.getBoundingClientRect().width));
        if (widest * 1.16 > avail) h.style.fontSize = `${(parseFloat(getComputedStyle(h).fontSize) * avail) / (widest * 1.16)}px`;
      });
      fit(); addEventListener("resize", fit, { passive: true }); document.fonts?.ready.then(fit);
      const paint = (h) => {
        const st = state.get(h); const rad = Math.max(80, h.getBoundingClientRect().height * 0.5);
        const rects = st.chars.map((c) => c.getBoundingClientRect()); // read all, then write
        st.chars.forEach((c, i) => {
          const r = rects[i]; const d = Math.hypot(r.left + r.width / 2 - st.px, r.top + r.height / 2 - st.py);
          const k = Math.max(0, 1 - d / rad); const w = st.base + (MAX - st.base) * k * k * (3 - 2 * k);
          c.style.setProperty("--wght", Math.round(Math.max(MIN, Math.min(MAX, w))));
        });
      };
      let queued = new Set(), rafId = 0;
      const schedule = (h) => { queued.add(h); if (!rafId) rafId = requestAnimationFrame(() => { rafId = 0; queued.forEach(paint); queued = new Set(); }); };
      const visible = new Set();
      const io = new IntersectionObserver((ens) => ens.forEach((en) => { if (en.isIntersecting) { visible.add(en.target); sweep(en.target); } else visible.delete(en.target); }), { threshold: 0.6 });
      heads.forEach((h) => io.observe(h));
      // pointer / finger lens
      const follow = (x, y) => visible.forEach((h) => { const st = state.get(h); st.px = x; st.py = y; st.chars.forEach((c) => c.classList.add("is-live")); schedule(h); });
      if (fine) addEventListener("pointermove", (e) => follow(e.clientX, e.clientY), { passive: true });
      else {
        addEventListener("touchmove", (e) => { const t = e.touches[0]; if (t) follow(t.clientX, t.clientY); }, { passive: true });
        addEventListener("touchend", () => visible.forEach((h) => { const st = state.get(h); st.px = st.py = -1e4; st.chars.forEach((c) => c.classList.remove("is-live")); schedule(h); }), { passive: true });
      }
      // arrival sweep: a virtual finger glides across the headline once each time it enters
      function sweep(h) {
        const st = state.get(h); if (st.sweeping) return; st.sweeping = true;
        const r = h.getBoundingClientRect(); const t0 = performance.now(); const dur = 1400;
        st.chars.forEach((c) => c.classList.add("is-live"));
        const step = (now) => {
          const p = Math.min(1, (now - t0) / dur); const e = p < 0.5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2;
          const rr = h.getBoundingClientRect();
          st.px = rr.left - 60 + (rr.width + 120) * e; st.py = rr.top + rr.height * (0.25 + 0.5 * e);
          paint(h);
          if (p < 1) requestAnimationFrame(step);
          else { st.px = st.py = -1e4; st.chars.forEach((c) => c.classList.remove("is-live")); paint(h); setTimeout(() => (st.sweeping = false), 4000); }
        };
        setTimeout(() => requestAnimationFrame(step), h.id === "hero-title" && $("[data-intro]") ? 2300 : 500);
        void r;
      }
      // hero: thin out on scroll
      const h1 = $("#hero-title[data-kinetic]");
      if (h1 && window.ScrollTrigger) ScrollTrigger.create({ trigger: h1, start: "top 15%", end: "bottom top", scrub: true, onUpdate: (self) => { state.get(h1).base = 700 - 300 * self.progress; schedule(h1); } });
    }
    // pop hint on the 3D emblem disappears after the first pop
    document.addEventListener("bc:pop", (e) => e.target.closest?.(".hero-emblem")?.classList.add("is-popped"));
    // Wordmark letters: rise in on load (CSS), roll on hover, and roll once more every few seconds while idle
    $$(".wordmark").forEach((wm) => {
      let i = 0; const walker = document.createTreeWalker(wm, NodeFilter.SHOW_TEXT); const nodes = [];
      while (walker.nextNode()) nodes.push(walker.currentNode);
      nodes.forEach((n) => { const frag = document.createDocumentFragment(); for (const c of n.textContent) { const sp = document.createElement("span"); sp.className = "wl"; sp.style.setProperty("--i", i++); const inner = document.createElement("i"); inner.textContent = c; sp.append(inner); frag.append(sp); } n.replaceWith(frag); });
    });
    const roller = $(".site-header .wordmark, header .wordmark");
    if (roller && !reduced) setInterval(() => {
      if (document.hidden || roller.closest(".brand")?.matches(":hover")) return;
      roller.classList.remove("is-roll"); void roller.offsetWidth; roller.classList.add("is-roll");
      setTimeout(() => roller.classList.remove("is-roll"), 1400);
    }, 7000);
    // Clip-path reveals for big imagery
    const clipIO = new IntersectionObserver((ens) => ens.forEach((en) => { if (en.isIntersecting) { en.target.classList.add("is-in"); clipIO.unobserve(en.target); } }), { threshold: 0.15 });
    $$("[data-clip]").forEach((el) => clipIO.observe(el));
    // ScrollRevealText: opening-credits lines and selective underlines reveal once
    const credIO = new IntersectionObserver((ens) => ens.forEach((en) => { if (en.isIntersecting) { en.target.classList.add("is-in"); credIO.unobserve(en.target); } }), { threshold: 0.35 });
    $$("[data-credits], .ul-draw:not(#hero-title .ul-draw)").forEach((el) => credIO.observe(el));
    const boot = () => { go(); kinetic(); };
    if (document.readyState === "complete") boot(); else addEventListener("load", boot);

    if (fine) {
      /* ---------------- liquid bubble cursor ----------------
         A difference-blended bubble that stretches with speed, wraps itself
         around buttons, icon buttons and nav links, shows a label over cards,
         rails and the 3D tub, leaves a light bubble trail and bursts on click. */
      const ring = document.createElement("div"); ring.className = "cursor-ring"; ring.innerHTML = '<div class="cursor-blob"><span></span></div>';
      const dot = document.createElement("div"); dot.className = "cursor-dot";
      document.body.append(ring, dot); root.classList.add("has-cursor");
      const blob = ring.firstChild, label = blob.querySelector("span");
      let mx = innerWidth / 2, my = innerHeight / 2, rx = mx, ry = my, stick = null, tx0 = mx, ty0 = my, mode = "";
      const spawn = (x, y, r, burst = false) => {
        if (document.querySelectorAll(".cursor-bub").length > 16) return;
        const b = document.createElement("i"); b.className = "cursor-bub"; b.style.width = b.style.height = `${r * 2}px`;
        document.body.append(b);
        const dx = burst ? (Math.random() - 0.5) * 120 : (Math.random() - 0.5) * 30, dy = burst ? -40 - Math.random() * 90 : -50 - Math.random() * 50;
        b.animate([{ transform: `translate(${x - r}px,${y - r}px) scale(.3)`, opacity: 0.95 }, { transform: `translate(${x - r + dx}px,${y - r + dy}px) scale(1)`, opacity: 0 }],
          { duration: 800 + Math.random() * 600, easing: "cubic-bezier(.16,1,.3,1)" }).onfinish = () => b.remove();
      };
      addEventListener("pointermove", (e) => {
        mx = e.clientX; my = e.clientY; dot.style.transform = `translate(${mx}px,${my}px)`;
        if (!stick && Math.hypot(mx - tx0, my - ty0) > 110) { tx0 = mx; ty0 = my; spawn(mx, my, 3 + Math.random() * 5); }
      }, { passive: true });
      const tick = () => {
        let tx = mx, ty = my;
        if (stick) {
          const r = stick.getBoundingClientRect();
          if (mx < r.left - 16 || mx > r.right + 16 || my < r.top - 16 || my > r.bottom + 16) { clearStick(); ring.className = "cursor-ring"; } // scrolled out from under the pointer
          else { const cx = r.left + r.width / 2, cy = r.top + r.height / 2; tx = cx + (mx - cx) * 0.12; ty = cy + (my - cy) * 0.12; }
        }
        const nx = rx + (tx - rx) * 0.2, ny = ry + (ty - ry) * 0.2, vx = nx - rx, vy = ny - ry; rx = nx; ry = ny;
        ring.style.transform = `translate(${rx}px,${ry}px)`;
        if (stick || mode === "label" || mode === "text") blob.style.transform = "";
        else { const sp = Math.min(1, Math.hypot(vx, vy) / 36); blob.style.transform = `rotate(${Math.atan2(vy, vx)}rad) scale(${1 + sp * 0.5},${1 - sp * 0.32})`; }
        requestAnimationFrame(tick);
      };
      tick();
      const STICK = ".brand, .btn, .icon-btn, .nav-link, .chip, .size, .ceo-switch, .flip, .seg button, .swatch, [data-stick]";
      const clearStick = () => { stick = null; ["--cw", "--ch", "--cr"].forEach((k) => ring.style.removeProperty(k)); };
      document.addEventListener("pointerover", (e) => {
        const t = e.target;
        const text = t.closest('input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=color]), textarea, [contenteditable="true"]');
        const media = t.closest(".pcard-media, a.fit-piece, .prod-thumb"), rail = t.closest("[data-rail]"), tub = t.closest(".hero-emblem");
        const sticky = t.closest(STICK), act = t.closest("a, button, select, label, summary, [role=tab]");
        ring.className = "cursor-ring"; label.textContent = ""; mode = ""; clearStick();
        if (text) { ring.classList.add("is-text"); mode = "text"; }
        else if (tub) { ring.classList.add("is-label"); label.textContent = "Pop"; mode = "label"; }
        else if (media && !t.closest("button")) { ring.classList.add("is-label"); label.textContent = "View"; mode = "label"; }
        else if (rail && !act) { ring.classList.add("is-label"); label.textContent = "Drag"; mode = "label"; }
        else if (sticky) {
          stick = sticky; const r = sticky.getBoundingClientRect(), br = parseFloat(getComputedStyle(sticky).borderTopLeftRadius) || 10;
          ring.classList.add("is-stick"); if (sticky.matches(".btn, .brand")) ring.classList.add("is-btn");
          ring.style.setProperty("--cw", `${r.width + 12}px`); ring.style.setProperty("--ch", `${r.height + 10}px`); ring.style.setProperty("--cr", `${Math.min(br + 5, r.height / 2 + 5)}px`);
        }
        else if (act) ring.classList.add("is-link");
      });
      document.addEventListener("pointerdown", (e) => { ring.classList.add("is-down"); if (!e.target.closest("input, textarea")) for (let i = 0; i < 6; i++) spawn(e.clientX, e.clientY, 3 + Math.random() * 7, true); });
      document.addEventListener("pointerup", () => ring.classList.remove("is-down"));
      document.documentElement.addEventListener("pointerleave", () => ring.classList.add("is-hidden"));
      document.documentElement.addEventListener("pointerenter", () => ring.classList.remove("is-hidden"));

      /* ---------------- buttons: fill floods from the cursor; spotlight ---------------- */
      const spot = document.createElement("div"); spot.className = "spotlight"; spot.setAttribute("aria-hidden", "true"); document.body.append(spot);
      document.addEventListener("pointermove", (e) => {
        spot.style.setProperty("--sx", `${e.clientX}px`); spot.style.setProperty("--sy", `${e.clientY}px`);
        const b = e.target.closest?.(".btn"); if (b) { const r = b.getBoundingClientRect(); b.style.setProperty("--bx", `${e.clientX - r.left}px`); b.style.setProperty("--by", `${e.clientY - r.top}px`); }
        const ink = e.target.closest?.(".section-ink"); if (ink) { const r = ink.getBoundingClientRect(); ink.style.setProperty("--sx", `${e.clientX - r.left}px`); ink.style.setProperty("--sy", `${e.clientY - r.top}px`); }
      }, { passive: true });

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
