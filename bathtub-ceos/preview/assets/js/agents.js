/* BATHTUB CEOs — Agent Floor (CEO Mode)
   The agents are this site's real engines (see scripts/agents/build_agents.py,
   which writes window.BC_AGENT_MANIFEST). An agent lights up only when its
   engine reports a real event through window.BC_AGENT_SAY. Nothing here is
   simulated: no timers invent work, and idle agents stay idle. */
(() => {
  "use strict";
  const M = window.BC_AGENT_MANIFEST;
  const floor = document.querySelector("[data-floor]");
  if (!M || !floor) return;

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const html = document.documentElement;
  const ss = { get(k, d) { try { return JSON.parse(sessionStorage.getItem("bc.floor." + k)) ?? d; } catch { return d; } }, set(k, v) { try { sessionStorage.setItem("bc.floor." + k, JSON.stringify(v)); } catch { /* private mode */ } } };
  const ls = { get(k, d) { try { return JSON.parse(localStorage.getItem("bc.floor." + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem("bc.floor." + k, JSON.stringify(v)); } catch { /* private mode */ } } };

  // Founder-only agents (Scout) show in the preview and, on WordPress, only to administrators.
  const founder = !window.BC_WP || !!window.BC_WP.founder;
  const AG = M.agents.filter((a) => !a.founder || founder);
  const byId = Object.fromEntries(AG.map((a) => [a.id, a]));
  const TAB_LABEL = { outfit: "Outfit builder", briefing: "Slogan machine", radar: "Radar", protocol: "CEO Mode" };
  const hub = $("[data-console]");
  const toolsHref = (tab) => (window.BC_WP?.urls?.tools || "tools.html") + "#" + tab;

  const ago = (iso) => {
    const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
    return s < 90 ? "just now" : s < 5400 ? `${Math.round(s / 60)} min ago` : s < 129600 ? `${Math.round(s / 3600)} h ago` : `${Math.round(s / 86400)} days ago`;
  };
  const clock = (t) => new Date(t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });

  /* ---------------- layout: agents on a ring around you ---------------- */
  const stage = $("[data-floor-stage]", floor);
  const wires = $("[data-floor-wires]", floor);
  const pos = AG.map((a, i) => {
    const ang = -Math.PI / 2 + (i / AG.length) * Math.PI * 2;
    return { x: 50 + 37 * Math.cos(ang), y: 50 + 35 * Math.sin(ang), ang };
  });
  // Curved wire from each agent to the hub; the control point swings sideways.
  const ctrl = (p) => ({ x: 50 + (p.x - 50) * 0.45 - (p.y - 50) * 0.35, y: 50 + (p.y - 50) * 0.45 + (p.x - 50) * 0.35 });
  wires.setAttribute("viewBox", "0 0 100 100");
  wires.setAttribute("preserveAspectRatio", "none");
  wires.innerHTML = AG.map((a, i) => { const p = pos[i], c = ctrl(p); return `<path d="M${p.x.toFixed(2)} ${p.y.toFixed(2)} Q${c.x.toFixed(2)} ${c.y.toFixed(2)} 50 50" class="af-wire" data-wire="${a.id}" style="--c:${a.color}" vector-effect="non-scaling-stroke"/>`; }).join("");
  stage.insertAdjacentHTML("beforeend", AG.map((a, i) => `
    <button type="button" class="af-agent${pos[i].y < 45 ? " is-top" : ""}${pos[i].x < 30 ? " is-left" : pos[i].x > 70 ? " is-right" : ""}" data-agent="${a.id}" style="--x:${pos[i].x.toFixed(2)}%;--y:${pos[i].y.toFixed(2)}%;--c:${a.color};--i:${i}" aria-label="${esc(a.name)}: ${esc(a.role)} Show details.">
      <span class="af-ring" aria-hidden="true"></span>
      <span class="af-av">${a.avatar}</span>
      <span class="af-name">${esc(a.name)}</span>
      <span class="af-state" data-state>Idle</span>
      <span class="af-jobs" data-jobs hidden></span>
      <span class="af-say" data-say aria-hidden="true"></span>
    </button>`).join(""));
  $("[data-floor-mini]", floor).innerHTML = AG.map((a) => `<span class="af-mini-av" data-mini="${a.id}" style="--c:${a.color}">${a.avatar}</span>`).join("");

  /* ---------------- state ---------------- */
  let log = ss.get("log", []).filter((e) => byId[e.id]);
  const jobs = ss.get("jobs", {});
  const standing = {}; // real, standing status lines (e.g. drafts waiting on you)
  const clerk = byId.clerk;
  if (clerk?.status) standing.clerk = `${clerk.status.drafts} drafts need you`;

  function paintAgent(id, state = "idle") {
    const el = $(`[data-agent="${id}"]`, stage); if (!el) return;
    el.dataset.status = state;
    const n = jobs[id] || 0;
    const j = $("[data-jobs]", el); j.hidden = !n; j.textContent = n;
    $("[data-state]", el).textContent = state === "working" ? "Working" : state === "done" ? "Done" : standing[id] || "Idle";
  }
  AG.forEach((a) => paintAgent(a.id));

  /* ---------------- feed ---------------- */
  const feed = $("[data-floor-log]", floor);
  const empty = $("[data-floor-empty]", floor);
  const row = (e) => { const a = byId[e.id]; return `<li class="af-row" style="--c:${a.color}"><span class="af-row-av">${a.avatar}</span><span class="af-row-t"><b>${esc(a.name)}</b> ${esc(e.text)}</span><time class="mono">${clock(e.t)}</time></li>`; };
  function renderFeed() {
    feed.innerHTML = log.slice().reverse().map(row).join("");
    empty.hidden = log.length > 0;
    $("[data-floor-count]", floor).textContent = log.length ? `${log.length} job${log.length === 1 ? "" : "s"} this visit` : "No jobs yet this visit";
  }
  renderFeed();

  /* ---------------- packets: the result travels from the agent to you ---------------- */
  function packet(i) {
    if (reduced || !floor.classList.contains("is-open") || floor.classList.contains("is-min") || compact()) return;
    const p = pos[i], c = ctrl(p), a = AG[i];
    const dot = document.createElement("i"); dot.className = "af-packet"; dot.style.setProperty("--c", a.color);
    stage.append(dot);
    const t0 = performance.now(), dur = 900;
    (function step(now) {
      const t = Math.min(1, (now - t0) / dur), e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2, u = 1 - e;
      dot.style.left = `${u * u * p.x + 2 * u * e * c.x + e * e * 50}%`;
      dot.style.top = `${u * u * p.y + 2 * u * e * c.y + e * e * 50}%`;
      if (t < 1) requestAnimationFrame(step);
      else { dot.parentNode && dot.parentNode.removeChild(dot); const h = $("[data-floor-hub]", floor); h.classList.remove("is-got"); void h.offsetWidth; h.classList.add("is-got"); }
    })(t0);
  }

  const timers = {};
  function handle(ev, { quiet = false } = {}) {
    const a = byId[ev.id]; if (!a) return;
    log.push({ id: ev.id, text: ev.text, t: ev.t });
    if (log.length > 30) log = log.slice(-30);
    jobs[ev.id] = (jobs[ev.id] || 0) + 1;
    ss.set("log", log); ss.set("jobs", jobs);
    if (ev.id === "scout") standing.scout = ev.text.includes("demo") ? "Demo scan" : "Scan loaded";
    renderFeed();
    if (quiet) { paintAgent(ev.id); return; }
    const el = $(`[data-agent="${ev.id}"]`, stage), i = AG.indexOf(a);
    const say = $("[data-say]", el); say.textContent = ev.text.length > 64 ? ev.text.slice(0, 62) + "…" : ev.text;
    paintAgent(ev.id, "working");
    el.classList.remove("is-talk"); void el.offsetWidth; el.classList.add("is-talk");
    $(`[data-wire="${ev.id}"]`, wires)?.classList.add("is-live");
    $(`[data-mini="${ev.id}"]`, floor)?.classList.add("is-live");
    clearTimeout(timers[ev.id]?.a); clearTimeout(timers[ev.id]?.b); clearTimeout(timers[ev.id]?.c);
    timers[ev.id] = {
      a: setTimeout(() => { packet(i); paintAgent(ev.id, "done"); }, reduced ? 0 : 700),
      b: setTimeout(() => { $(`[data-wire="${ev.id}"]`, wires)?.classList.remove("is-live"); $(`[data-mini="${ev.id}"]`, floor)?.classList.remove("is-live"); }, 1800),
      c: setTimeout(() => { paintAgent(ev.id); el.classList.remove("is-talk"); }, 4200),
    };
    if (openId === ev.id) renderDetail(ev.id);
  }
  // Events that fired before this script loaded (same page) are logged quietly.
  const seenT = new Set(log.map((e) => e.t + e.id));
  (window.BC_AGENT_Q || []).forEach((ev) => { if (!seenT.has(ev.t + ev.id)) handle(ev, { quiet: true }); });
  document.addEventListener("bc:agent", (e) => handle(e.detail));

  /* ---------------- detail card ---------------- */
  const detail = $("[data-floor-detail]", floor);
  let openId = null;
  function renderDetail(id) {
    const a = byId[id]; openId = id;
    const mine = log.filter((e) => e.id === id).slice(-3).reverse();
    const tab = a.tab && TAB_LABEL[a.tab];
    const s = a.status;
    detail.style.setProperty("--c", a.color);
    detail.innerHTML = `
      <div class="af-d-head"><span class="af-d-av">${a.avatar}</span><div><p class="af-d-name">${esc(a.name)}</p><p class="af-d-role">${esc(a.role)}</p></div>
        <button type="button" class="icon-btn af-btn" data-floor-close aria-label="Back to the floor"><svg width="16" height="16" aria-hidden="true"><use href="#i-close"/></svg></button></div>
      <dl class="af-d-list">
        <div><dt>Runs in</dt><dd>${esc(a.runs)}</dd></div>
        <div><dt>Wakes up when you</dt><dd>${a.events.map(esc).join(" · ")}</dd></div>
        <div><dt>Made of</dt><dd>${a.sources.map((f) => `<code>${esc(f.path.split("/").pop())}</code> ${f.lines} lines`).join("<br>")}</dd></div>
        ${a.code ? `<div><dt>Code last changed</dt><dd>${ago(a.code.at)} · <code>${esc(a.code.sha)}</code> · ${a.code.commits} commit${a.code.commits === 1 ? "" : "s"}</dd></div>` : ""}
        ${s ? `<div><dt>Waiting on you</dt><dd>${s.drafts} of ${s.products} products are drafts · supplier unconfirmed on ${s.supplier_unconfirmed} · nothing is for sale until you approve</dd></div>` : ""}
        <div><dt>This visit</dt><dd>${mine.length ? mine.map((e) => `${clock(e.t)} · ${esc(e.text)}`).join("<br>") : "No jobs yet."}</dd></div>
      </dl>
      ${tab ? `<a class="btn btn-ghost btn-sm af-d-go" href="${hub ? "#" + a.tab : toolsHref(a.tab)}" data-floor-go="${a.tab}">Open ${esc(tab)} <span class="arrow">→</span></a>` : ""}`;
    detail.hidden = false;
    $$(".af-agent", stage).forEach((b) => b.classList.toggle("is-picked", b.dataset.agent === id));
  }
  const closeDetail = () => { detail.hidden = true; openId = null; $$(".af-agent", stage).forEach((b) => b.classList.remove("is-picked")); };
  const compact = () => !floor.classList.contains("is-full") && matchMedia("(max-width: 1023px)").matches;
  stage.addEventListener("click", (e) => { const b = e.target.closest("[data-agent]"); if (!b) return; if (compact()) setFull(true); openId === b.dataset.agent ? closeDetail() : renderDetail(b.dataset.agent); });

  /* ---------------- open / minimise / expand ---------------- */
  const minBtn = $("[data-floor-min]", floor), fullBtn = $("[data-floor-expand]", floor);
  function setMin(min) {
    floor.classList.toggle("is-min", min); ls.set("min", min);
    minBtn.setAttribute("aria-expanded", String(!min));
    minBtn.setAttribute("aria-label", min ? "Open Agent Floor" : "Minimise Agent Floor");
    minBtn.querySelector("use").setAttribute("href", min ? "#i-plus" : "#i-minus");
    if (min) setFull(false);
  }
  function setFull(full) {
    floor.classList.toggle("is-full", full);
    fullBtn.setAttribute("aria-expanded", String(full));
    fullBtn.setAttribute("aria-label", full ? "Shrink Agent Floor" : "Expand Agent Floor");
    document.body.classList.toggle("floor-full", full);
  }
  function open(on, fromUser) {
    floor.classList.toggle("is-open", on);
    floor.setAttribute("aria-hidden", String(!on));
    floor.inert = !on;
    if (!on) { setFull(false); closeDetail(); return; }
    if (fromUser) { setMin(false); floor.classList.remove("is-entering"); void floor.offsetWidth; floor.classList.add("is-entering"); }
    else setMin(ls.get("min", innerWidth < 1024));
  }
  minBtn.addEventListener("click", () => setMin(!floor.classList.contains("is-min")));
  $("[data-floor-mini-open]", floor).addEventListener("click", () => setMin(false));
  fullBtn.addEventListener("click", () => setFull(!floor.classList.contains("is-full")));
  $("[data-floor-off]", floor).addEventListener("click", () => window.BC_SET_CEO && window.BC_SET_CEO(false));
  floor.addEventListener("keydown", (e) => { if (e.key === "Escape") { if (!detail.hidden) closeDetail(); else if (floor.classList.contains("is-full")) setFull(false); else setMin(true); } });
  floor.addEventListener("click", (e) => {
    if (e.target.closest("[data-floor-close]")) return closeDetail();
    const go = e.target.closest("[data-floor-go]");
    if (go && hub) { e.preventDefault(); setFull(false); const t = $(`[data-tab="${go.dataset.floorGo}"]`, hub); if (t) { t.click(); hub.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" }); } }
    const tryIt = e.target.closest("[data-floor-try]");
    if (tryIt) {
      const target = $(tryIt.dataset.floorTry);
      if (target) { e.preventDefault(); const panel = target.closest(".hub-panel"); if (panel && panel.hidden) $(`[aria-controls="${panel.id}"]`)?.click(); target.click(); }
    }
  });
  // "Try it" links: run the real tool on this page if it's here, else link to it.
  $$("[data-floor-try]", floor).forEach((a) => { if (!$(a.dataset.floorTry)) a.href = toolsHref(a.dataset.tab); });

  let was = html.classList.contains("ceo-mode");
  open(was, false);
  new MutationObserver(() => { const on = html.classList.contains("ceo-mode"); if (on !== was) { was = on; open(on, true); } }).observe(html, { attributes: true, attributeFilter: ["class"] });

  // Build stamp: what the manifest describes, and who built it.
  const b = M.built;
  $("[data-floor-built]", floor).textContent = `Agent manifest built ${ago(b.at)} by ${b.by}${b.run ? ` (run #${b.run})` : ""}${b.commit ? ` from commit ${b.commit}` : ""}.`;
  window.BC_FLOOR = { agents: AG.map((a) => a.id), log: () => log.slice() };
})();
