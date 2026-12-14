/* BATHTUB CEOs · Field console (CEO Tools as tabs on home + tools pages).
   Spy-thriller mood, done with original UI: decrypting headings, an iris
   reveal from the chosen tab, a scan line and a gold tab rail.
   Pure presentation. Every tool still runs in the browser, and the HUD shows
   only true facts (local time, no uplink). Reduced motion turns effects off. */
(() => {
  const root = document.querySelector("[data-console]");
  if (!root) return;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const tabs = $$("[role=tab]", root);
  const panels = tabs.map((t) => document.getElementById(t.getAttribute("aria-controls")));
  const ink = $("[data-tab-ink]", root), screen = $("[data-console-screen]", root), scan = $("[data-console-scan]", root);
  const ids = panels.map((p) => p.id);

  /* ---------- decrypt text ---------- */
  const GLYPHS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#%&/<>";
  function decrypt(el, dur = 650) {
    const text = el.dataset.plain || (el.dataset.plain = el.textContent);
    if (reduced) { el.textContent = text; return; }
    el.setAttribute("aria-label", text);
    const start = performance.now();
    (function step(now) {
      const p = Math.min(1, (now - start) / dur), keep = Math.floor(text.length * p);
      el.textContent = text.slice(0, keep) + text.slice(keep).replace(/\S/g, () => GLYPHS[(Math.random() * GLYPHS.length) | 0]);
      if (p < 1) requestAnimationFrame(step); else { el.textContent = text; el.removeAttribute("aria-label"); }
    })(start);
  }

  /* ---------- tab rail ---------- */
  function moveInk(tab) {
    if (!ink) return;
    ink.style.width = `${tab.offsetWidth}px`;
    ink.style.transform = `translateX(${tab.offsetLeft}px)`;
  }
  let current = 0;
  function select(i, { focus = false, origin = null, animate = true } = {}) {
    i = (i + tabs.length) % tabs.length;
    const prev = current; current = i;
    tabs.forEach((t, k) => { t.setAttribute("aria-selected", String(k === i)); t.tabIndex = k === i ? 0 : -1; });
    panels.forEach((p, k) => { p.hidden = k !== i; });
    moveInk(tabs[i]);
    tabs[i].scrollIntoView({ block: "nearest", inline: "nearest", behavior: reduced ? "auto" : "smooth" });
    if (focus) tabs[i].focus();
    if (animate && !reduced && prev !== i) {
      const sr = screen.getBoundingClientRect(), tr = (origin || tabs[i]).getBoundingClientRect();
      screen.style.setProperty("--ix", `${tr.left + tr.width / 2 - sr.left}px`);
      screen.style.setProperty("--iy", `${Math.max(0, tr.bottom - sr.top)}px`);
      screen.classList.remove("is-iris"); void screen.offsetWidth; screen.classList.add("is-iris");
      scan.classList.remove("is-on"); void scan.offsetWidth; scan.classList.add("is-on");
      $$("[data-decrypt]", panels[i]).forEach((el) => decrypt(el));
    }
    root.dataset.active = ids[i];
  }
  tabs.forEach((t, i) => t.addEventListener("click", () => {
    select(i, { origin: t });
    history.replaceState(null, "", `#${ids[i]}`);
  }));
  $("[data-console-tabs]", root).addEventListener("keydown", (e) => {
    const k = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (k) { e.preventDefault(); select(current + k, { focus: true }); }
    else if (e.key === "Home") { e.preventDefault(); select(0, { focus: true }); }
    else if (e.key === "End") { e.preventDefault(); select(tabs.length - 1, { focus: true }); }
  });
  addEventListener("resize", () => moveInk(tabs[current]));
  document.fonts?.ready.then(() => moveInk(tabs[current]));

  /* ---------- deep links: #tools, #id-card, #outfit, #protocol, #briefing ---------- */
  function scrollToConsole() {
    const lenis = window.BC_MOTION?.lenis;
    if (lenis) lenis.scrollTo(root, { offset: -70 });
    else root.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
  }
  function fromHash(scroll) {
    const h = location.hash.slice(1);
    if (h !== "tools" && !ids.includes(h)) return false;
    if (ids.includes(h)) select(ids.indexOf(h), { animate: false });
    if (scroll) scrollToConsole();
    return true;
  }
  document.addEventListener("click", (e) => {
    const a = e.target.closest("a[href*='#']");
    if (!a || e.metaKey || e.ctrlKey) return;
    const url = new URL(a.href, location.href);
    if (url.pathname !== location.pathname) return;
    const h = url.hash.slice(1);
    if (h !== "tools" && !ids.includes(h)) return;
    e.preventDefault(); e.stopPropagation();
    history.replaceState(null, "", url.hash);
    if (ids.includes(h)) select(ids.indexOf(h));
    scrollToConsole();
    $("[data-menu-close]")?.click();
  }, true);
  addEventListener("hashchange", () => fromHash(true));
  select(0, { animate: false });
  if (location.hash) { fromHash(false); addEventListener("load", () => setTimeout(() => fromHash(true), document.body.dataset.page === "home" ? 300 : 0)); }

  /* ---------- first sight: decrypt the console heading ---------- */
  let booted = false;
  const io = new IntersectionObserver((es) => es.forEach((en) => {
    if (en.isIntersecting && !booted) {
      booted = true; root.classList.add("is-live");
      $$(".console-head [data-decrypt]", root).forEach((el, k) => setTimeout(() => decrypt(el, 900), k * 180));
      $$("[data-decrypt]", panels[current]).forEach((el) => decrypt(el));
    }
    clockOn = en.isIntersecting;
  }), { threshold: 0.2 });
  io.observe(root);

  /* ---------- local clock (only while visible) ---------- */
  const clock = $("[data-console-clock]", root);
  let clockOn = false;
  const tick = () => { if (clockOn && clock) clock.textContent = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }); };
  tick(); setInterval(tick, 1000);

  /* ---------- pointer spotlight (desktop) ---------- */
  if (!reduced && matchMedia("(hover: hover)").matches) {
    root.addEventListener("pointermove", (e) => {
      const r = root.getBoundingClientRect();
      root.style.setProperty("--mx", `${((e.clientX - r.left) / r.width) * 100}%`);
      root.style.setProperty("--my", `${((e.clientY - r.top) / r.height) * 100}%`);
    });
  }

  /* ---------- CEO Mode protocol readout (mirrors the real toggle) ---------- */
  const state = $("[data-protocol-state]", root), line = $("[data-protocol-line]", root);
  const html = document.documentElement;
  const sync = () => {
    const on = html.classList.contains("ceo-mode");
    if (state) state.textContent = on ? "Engaged" : "Standby";
    if (line) { const t = on ? "Mode: engaged. Interface: executive." : "Mode: standby. Interface: civilian."; line.dataset.plain = t; booted ? decrypt(line, 450) : (line.textContent = t); }
    root.classList.toggle("is-engaged", on);
  };
  new MutationObserver(sync).observe(html, { attributes: true, attributeFilter: ["class"] });
  sync();
})();
