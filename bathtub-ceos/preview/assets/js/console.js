/* BATHTUB CEOs · CEO Tools hub (tabs on home + tools pages).
   A sliding colour pill follows the active tab, panels slide in from the
   direction you moved, and each tab shows a live preview of what you've
   done in that tool (your name, fit total, CEO Mode state, last slogan).
   Every tool runs in the browser. Reduced motion turns movement off. */
(() => {
  const root = document.querySelector("[data-console]");
  if (!root) return;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const tabs = $$("[role=tab]", root);
  const panels = tabs.map((t) => document.getElementById(t.getAttribute("aria-controls")));
  const ids = panels.map((p) => p.id);
  const pill = $("[data-tab-ink]", root);
  const acc = (t) => t.style.getPropertyValue("--acc").trim();

  /* ---------- tabs ---------- */
  function movePill(tab) {
    if (!pill) return;
    pill.style.width = `${tab.offsetWidth}px`;
    pill.style.height = `${tab.offsetHeight}px`;
    pill.style.transform = `translate(${tab.offsetLeft}px, ${tab.offsetTop}px)`;
  }
  let current = 0;
  function select(i, { focus = false, animate = true } = {}) {
    i = (i + tabs.length) % tabs.length;
    const dir = i > current ? 1 : i < current ? -1 : 0;
    current = i;
    tabs.forEach((t, k) => { t.setAttribute("aria-selected", String(k === i)); t.tabIndex = k === i ? 0 : -1; });
    panels.forEach((p, k) => { p.hidden = k !== i; p.classList.remove("is-in"); });
    root.style.setProperty("--acc", acc(tabs[i]));
    root.dataset.active = ids[i];
    movePill(tabs[i]);
    if (focus) tabs[i].focus();
    if (animate && !reduced && dir) {
      const p = panels[i];
      p.style.setProperty("--from", `${dir * 48}px`);
      void p.offsetWidth; p.classList.add("is-in");
    }
  }
  tabs.forEach((t, i) => t.addEventListener("click", () => { select(i); history.replaceState(null, "", `#${ids[i]}`); }));
  $("[data-console-tabs]", root).addEventListener("keydown", (e) => {
    const k = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (k) { e.preventDefault(); select(current + k, { focus: true }); }
    else if (e.key === "Home") { e.preventDefault(); select(0, { focus: true }); }
    else if (e.key === "End") { e.preventDefault(); select(tabs.length - 1, { focus: true }); }
  });
  const relayout = () => movePill(tabs[current]);
  addEventListener("resize", relayout);
  document.fonts?.ready.then(relayout);
  if ("ResizeObserver" in window) new ResizeObserver(relayout).observe($("[data-console-tabs]", root));

  /* swipe between panels on touch */
  const stage = $("[data-console-screen]", root);
  let sx = null, sy = null;
  stage.addEventListener("touchstart", (e) => { if (e.target.closest("input,select,textarea,[data-id-tilt],.fit-slot")) { sx = null; return; } sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
  stage.addEventListener("touchend", (e) => {
    if (sx == null) return;
    const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy; sx = null;
    if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.6) { select(current + (dx < 0 ? 1 : -1)); history.replaceState(null, "", `#${ids[current]}`); }
  }, { passive: true });

  /* ---------- deep links: #tools, #id-card, #outfit, #protocol, #briefing ---------- */
  function scrollToHub() {
    const lenis = window.BC_MOTION?.lenis;
    if (lenis) lenis.scrollTo(root, { offset: -70 });
    else root.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
  }
  function fromHash(scroll) {
    const h = location.hash.slice(1);
    if (h !== "tools" && !ids.includes(h)) return;
    if (ids.includes(h)) select(ids.indexOf(h), { animate: false });
    if (scroll) scrollToHub();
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
    scrollToHub();
    $("[data-menu-close]")?.click();
  }, true);
  addEventListener("hashchange", () => fromHash(true));
  select(0, { animate: false });
  if (location.hash) { fromHash(false); addEventListener("load", () => setTimeout(() => fromHash(true), document.body.dataset.page === "home" ? 300 : 0)); }

  /* ---------- live previews in the tabs ---------- */
  const live = (k) => $(`[data-live="${k}"]`, root);
  const bump = (el) => { if (reduced || !el) return; el.classList.remove("is-bump"); void el.offsetWidth; el.classList.add("is-bump"); };
  const setLive = (k, text) => { const el = live(k); if (el && el.textContent !== text) { el.textContent = text; bump(el); } };

  const nameIn = $("[data-id-form] [name=name]", root);
  nameIn?.addEventListener("input", () => setLive("id", nameIn.value.trim() || "Your name"));

  const total = $("[data-fit-total]", root);
  const syncFit = () => setLive("fit", `Fit total ${total.textContent}`);
  if (total) { new MutationObserver(syncFit).observe(total, { childList: true, characterData: true, subtree: true }); syncFit(); }

  const brief = $("[data-brief-out]", root);
  let bt;
  if (brief) new MutationObserver(() => { clearTimeout(bt); bt = setTimeout(() => setLive("slogan", brief.textContent), 750); }).observe(brief, { childList: true, characterData: true, subtree: true });

  /* ---------- CEO Mode mirror ---------- */
  const html = document.documentElement;
  const grid = $("[data-mode-grid]", root);
  if (grid) grid.innerHTML = Array.from({ length: 24 }, (_, i) => `<i style="--i:${i}"></i>`).join("");
  const syncMode = () => {
    const on = html.classList.contains("ceo-mode");
    const state = $("[data-protocol-state]", root); if (state) state.textContent = on ? "On" : "Off";
    const line = $("[data-protocol-line]", root); if (line) line.textContent = on ? "Executive mode is on across the whole site." : "Flip the switch to see the site change.";
    const chip = $("[data-mode-chip]", root); if (chip) chip.textContent = on ? "executive" : "civilian";
    setLive("mode", on ? "On" : "Off");
    root.classList.toggle("is-engaged", on);
  };
  new MutationObserver(syncMode).observe(html, { attributes: true, attributeFilter: ["class"] });
  syncMode();
})();
