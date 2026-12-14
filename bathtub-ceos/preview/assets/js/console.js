/* BATHTUB CEOs · CEO Tools hub (tabs on home + tools pages).
   A sliding colour pill follows the active tab, panels slide in from the
   direction you moved, and each tab shows a live preview of what you've
   done in that tool (fit total, CEO Mode state, last slogan, radar counts).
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
  const agentSay = (id, text) => window.BC_AGENT_SAY && window.BC_AGENT_SAY(id, text);
  const tabName = (i) => tabs[i].querySelector(".ht-name")?.textContent.trim() || ids[i];
  let lastSaid = -1;
  const announce = (how) => { if (current === lastSaid) return; lastSaid = current; agentSay("dispatch", `${how} ${tabName(current)}`); };
  tabs.forEach((t, i) => t.addEventListener("click", () => { select(i); history.replaceState(null, "", `#${ids[i]}`); announce("Opened"); }));
  $("[data-console-tabs]", root).addEventListener("keydown", (e) => {
    const k = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (k) { e.preventDefault(); select(current + k, { focus: true }); announce("Opened"); }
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
  stage.addEventListener("touchstart", (e) => { if (e.target.closest("input,select,textarea,.fit-slot")) { sx = null; return; } sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
  stage.addEventListener("touchend", (e) => {
    if (sx == null) return;
    const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy; sx = null;
    if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.6) { select(current + (dx < 0 ? 1 : -1)); history.replaceState(null, "", `#${ids[current]}`); }
  }, { passive: true });

  /* ---------- deep links: #tools, #outfit, #protocol, #briefing, #radar ---------- */
  function scrollToHub() {
    const lenis = window.BC_MOTION?.lenis;
    if (lenis) lenis.scrollTo(root, { offset: -70 });
    else root.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
  }
  function fromHash(scroll) {
    const h = location.hash.slice(1);
    if (h !== "tools" && !ids.includes(h)) return;
    if (ids.includes(h)) select(ids.indexOf(h), { animate: false });
    if (scroll) { scrollToHub(); if (ids.includes(h)) announce("Followed a link to"); }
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


  const total = $("[data-fit-total]", root);
  const syncFit = () => setLive("fit", `Fit total ${total.textContent}`);
  if (total) { new MutationObserver(syncFit).observe(total, { childList: true, characterData: true, subtree: true }); syncFit(); }

  const brief = $("[data-brief-out]", root);
  let bt;
  if (brief) new MutationObserver(() => { clearTimeout(bt); bt = setTimeout(() => setLive("slogan", brief.textContent), 750); }).observe(brief, { childList: true, characterData: true, subtree: true });

  /* ---------- CEO Mode mirror ---------- */
  const html = document.documentElement;
  const grid = $("[data-mode-grid]", root);
  const crew = (window.BC_AGENT_MANIFEST?.agents || []).filter((a) => !a.founder || !window.BC_WP || window.BC_WP.founder);
  if (grid && crew.length) { grid.classList.add("mp-crew"); grid.innerHTML = crew.map((a, i) => `<span class="mp-ag" style="--i:${i};--c:${a.color}">${a.avatar}<b>${a.name}</b></span>`).join(""); }
  else if (grid) grid.innerHTML = Array.from({ length: 24 }, (_, i) => `<i style="--i:${i}"></i>`).join("");
  const syncMode = () => {
    const on = html.classList.contains("ceo-mode");
    const state = $("[data-protocol-state]", root); if (state) state.textContent = on ? "On" : "Off";
    const line = $("[data-protocol-line]", root); if (line) line.textContent = on ? "Agent Floor is open. Use any tab and watch who does the work." : "Flip the switch to open the Agent Floor.";
    const chip = $("[data-mode-chip]", root); if (chip) chip.textContent = on ? "executive" : "civilian";
    setLive("mode", on ? "On" : "Off");
    root.classList.toggle("is-engaged", on);
  };
  new MutationObserver(syncMode).observe(html, { attributes: true, attributeFilter: ["class"] });
  syncMode();
  /* ---------- Radar (founder only) ----------
     WordPress inlines an admin-only summary; the preview reads its scan files.
     Shows exactly what the last scan recorded. Demo data is labelled. */
  const rtab = $("[data-radar-tab]", root);
  if (rtab) {
    const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
    const money = (n) => n == null ? "" : n >= 1e9 ? `$${(n / 1e9).toFixed(1)}B` : n >= 1e6 ? `$${(n / 1e6).toFixed(n >= 1e7 ? 0 : 1)}M` : n >= 1e3 ? `$${Math.round(n / 1e3)}K` : `$${Math.round(n)}`;
    const ago = (iso) => { if (!iso) return ""; const d = Math.round((Date.now() - new Date(iso + "T12:00:00").getTime()) / 864e5); return d <= 0 ? "today" : d === 1 ? "yesterday" : d < 60 ? `${d}d ago` : new Date(iso + "T12:00:00").toLocaleDateString([], { month: "short", year: "numeric" }); };
    const summarise = (d) => {
      if (!d || d.schema !== 2) return null;
      const days = d.method?.fund_days || 60, base = new Date(d.generated_at.slice(0, 10) + "T12:00:00").getTime();
      const funds = d.funds.filter((f) => !f.spv);
      const row = (r) => ({ kind: r.kind === "fund" ? "fund" : "similar", name: r.name, filed: r.filed || "", usd: r.offering_usd ?? null });
      const newest = (list) => list.map(row).sort((a, b) => b.filed.localeCompare(a.filed));
      const latest = [...newest(funds).slice(0, 2), ...newest(d.similar).slice(0, 2)];
      const blips = [
        ...funds.slice(0, 16).map((f) => ({ k: "fund", c: Math.max(0, 1 - (f.filed ? (base - new Date(f.filed + "T12:00:00").getTime()) / 864e5 : days) / days), n: f.name })),
        ...d.similar.slice(0, 16).map((m) => ({ k: "sim", c: (m.similarity?.score || 0) / 100, n: m.name })),
      ];
      return { mode: d.mode, generated_at: d.generated_at, fund_days: days, funds: funds.length, funds_usd: funds.reduce((t, f) => t + (f.offering_usd || 0), 0), similar: d.similar.length, new: d.new.length, latest, blips };
    };
    const inline = $("[data-radar-summary]", rtab);
    const get = (u) => fetch(u, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    const load = inline
      ? Promise.resolve((() => { try { return JSON.parse(inline.textContent); } catch { return null; } })())
      : Promise.all([get("assets/data/radar.json"), get("assets/data/radar.demo.json")]).then(([l, dm]) => {
          const live = summarise(l);
          return live && (live.funds + live.similar) > 0 ? live : summarise(dm) || live;
        });
    load.then((r) => {
      const stamp = $("[data-rt-stamp]", rtab);
      if (!r) { stamp.textContent = "No scan yet. Run npm run radar, then import it."; setLive("radar", "No scan yet"); return; }
      const demo = r.mode === "demo";
      const tag = demo ? `<span class="rtag is-demo">Demo</span>` : `<span class="rtag is-ver">Filed</span>`;
      stamp.innerHTML = demo ? `<b>Demo sample.</b> Fictional names; no live scan has records yet.` : `Last scan ${esc(new Date(r.generated_at).toLocaleString([], { dateStyle: "medium", timeStyle: "short" }))}`;
      $("[data-rt-stats]", rtab).innerHTML = [
        [r.funds, "new VC funds", `${money(r.funds_usd)} raising · ${r.fund_days}d`],
        [r.similar, "similar brands", "raising via SEC filings"],
        [r.new, "new since last scan", r.new ? "fresh filings" : "counts from the 2nd scan"],
      ].map(([v, l, sub]) => `<div class="rt-stat"><b>${v}</b><span>${l} ${tag}</span><em>${esc(sub)}</em></div>`).join("");
      $("[data-rt-latest]", rtab).innerHTML = r.latest.map((x) => `<li><span class="rt-k is-${x.kind}">${x.kind === "fund" ? "Fund" : "Brand"}</span><span class="rt-n">${esc(x.name)}</span><span class="rt-m mono">${x.usd != null ? money(x.usd) + " · " : ""}${ago(x.filed)}</span></li>`).join("") || `<li class="text-muted">No filings in this scan.</li>`;
      const C = 100, R = 92, sect = { fund: [200, 340], sim: [20, 160] };
      const groups = { fund: r.blips.filter((b) => b.k === "fund"), sim: r.blips.filter((b) => b.k === "sim") };
      const dots = Object.entries(groups).flatMap(([k, list]) => list.map((b, i) => {
        const [a0, a1] = sect[k], t = list.length === 1 ? .5 : i / (list.length - 1);
        let h = 2166136261; for (const ch of String(b.n)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
        const jit = ((h >>> 0) / 4294967295 - .5) * .3;
        const ang = ((a0 + (a1 - a0) * t) * Math.PI) / 180, rad = R * Math.min(.95, Math.max(.22, .25 + .6 * (1 - Math.min(1, Math.max(0, b.c))) + jit));
        return `<circle class="rt-dot is-${k}" cx="${(C + rad * Math.sin(ang)).toFixed(1)}" cy="${(C - rad * Math.cos(ang)).toFixed(1)}" r="3.6" style="--d:${((a0 + (a1 - a0) * t) / 360 * 4).toFixed(2)}s"/>`;
      })).join("");
      $("[data-rt-scope]", rtab).insertAdjacentHTML("afterbegin", `<svg viewBox="0 0 200 200">${[.33, .66, 1].map((f) => `<circle class="rt-ring" cx="${C}" cy="${C}" r="${R * f}"/>`).join("")}<text x="${C + 58}" y="${C + 4}" class="rt-lab">BRANDS</text><text x="${C - 58}" y="${C + 4}" class="rt-lab" text-anchor="end">FUNDS</text>${dots}<circle cx="${C}" cy="${C}" r="3" class="rt-core"/></svg><p class="rt-legend mono"><i class="is-fund"></i>New VC funds <i class="is-sim"></i>Similar brands</p>`);
      setLive("radar", demo ? "Demo sample" : `${r.funds} funds · ${r.similar} brands`);
      agentSay("scout", demo ? "Loaded the demo sample scan (not real data)" : `Loaded the ${r.generated_at.slice(0, 10)} scan · ${r.funds} funds · ${r.similar} similar brands · ${r.new} new`);
    });
  }
})();
