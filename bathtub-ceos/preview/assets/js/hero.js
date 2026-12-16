/* ==========================================================================
   BATHTUB CEOs — Cinematic hero ("Build an empire. Without leaving the bathtub.")
   --------------------------------------------------------------------------
   Every number in this hero is SIMULATED for demonstration: revenue, agents
   online, tasks, chart values and notifications are generated here in the
   browser. They are labelled "Demo" on screen and are not company statistics.
   The only real figures are catalogue facts read from BC_DATA (product count,
   approval status, supplier status, Season 1 episode count).

   Motion: pointer parallax (fine pointers), drag parallax (touch), device tilt
   (where the browser allows it; iOS asks via the "Tilt to explore" button),
   GSAP ScrollTrigger scrub on the way out. prefers-reduced-motion turns all
   of it off and shows final values.
   ========================================================================== */
(function () {
  "use strict";
  const hero = document.querySelector("[data-cx]");
  if (!hero) return;

  const $ = (s, r = hero) => r.querySelector(s);
  const $$ = (s, r = hero) => Array.from(r.querySelectorAll(s));
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const fine = matchMedia("(hover: hover) and (pointer: fine)").matches;
  const narrow = matchMedia("(max-width: 1023px)");
  const phoneMq = matchMedia("(max-width: 639px)");
  const fmt = (n) => Math.round(n).toLocaleString("en-US");
  const rand = (a, b) => a + Math.random() * (b - a);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  const stage = $("[data-cx-stage]");
  const personIn = $(".cx-person-in");
  const panel = $("[data-cx-panel]");
  const PHONE = { x: 53.9, y: 5.9 }; // phone screen position inside the tub image, in % (scripts/build-hero-bubble.py prints it)

  /* ---------------- parallax: pointer, touch drag, device tilt ---------------- */
  let tx = 0, ty = 0, cx = 0, cy = 0, raf = 0;
  const set = (x, y) => { tx = Math.max(-1, Math.min(1, x)); ty = Math.max(-1, Math.min(1, y)); if (!raf) raf = requestAnimationFrame(tick); };
  function tick() {
    cx += (tx - cx) * 0.12; cy += (ty - cy) * 0.12;
    hero.style.setProperty("--mx", cx.toFixed(3));
    hero.style.setProperty("--my", cy.toFixed(3));
    raf = Math.abs(tx - cx) + Math.abs(ty - cy) > 0.002 ? requestAnimationFrame(tick) : 0;
  }
  if (!reduce) {
    if (fine) {
      hero.addEventListener("pointermove", (e) => {
        const r = hero.getBoundingClientRect();
        set(((e.clientX - r.left) / r.width) * 2 - 1, ((e.clientY - r.top) / r.height) * 2 - 1);
      });
      hero.addEventListener("pointerleave", () => set(0, 0));
    } else {
      // touch: a horizontal drag across the stage swings the scene (vertical stays scroll)
      let sx = 0, sy = 0, on = false;
      stage.addEventListener("pointerdown", (e) => { if (e.pointerType === "mouse") return; on = true; sx = e.clientX; sy = e.clientY; });
      stage.addEventListener("pointermove", (e) => { if (!on) return; set((e.clientX - sx) / 120, (e.clientY - sy) / 160); });
      const end = () => { if (!on) return; on = false; if (!tilting) set(0, 0); };
      stage.addEventListener("pointerup", end); stage.addEventListener("pointercancel", end);
    }
    // device tilt
    let tilting = false, base = null;
    const onTilt = (e) => {
      if (e.gamma == null) return;
      tilting = true;
      if (!base) base = { g: e.gamma, b: e.beta };
      set((e.gamma - base.g) / 18, (e.beta - base.b) / 24);
    };
    const btn = $("[data-cx-motion]");
    const DOE = window.DeviceOrientationEvent;
    if (DOE && !fine) {
      if (typeof DOE.requestPermission === "function") {
        btn.hidden = false;
        btn.addEventListener("click", () => {
          DOE.requestPermission().then((s) => {
            if (s === "granted") { addEventListener("deviceorientation", onTilt); btn.lastChild.textContent = "On"; setTimeout(() => (btn.hidden = true), 1200); }
            else { btn.lastChild.textContent = "Off"; setTimeout(() => (btn.hidden = true), 1500); }
          }).catch(() => (btn.hidden = true));
        });
      } else {
        addEventListener("deviceorientation", onTilt);
      }
    }
  }

  /* ---------------- modules emerge from the phone ---------------- */
  const mods = $$("[data-cx-mod]");
  // a steady accessible name, since the visible label animates
  mods.forEach((m) => m.setAttribute("aria-label", $(".cx-mod-tx", m).textContent.trim()));
  // desktop: pills fan out left of the phone (x = pill's right edge); phones: icon arc
  const LAYOUT = {
    wide:  [[39, 4], [32, 18], [32, 32], [39, 46]],
    phone: [[12, 104], [37, 107], [63, 107], [88, 104]],
  };
  // Modules start inside the phone and fly out to their slots once the hero is ready.
  let launched = false;
  function placeModules() {
    const L = phoneMq.matches ? LAYOUT.phone : LAYOUT.wide;
    mods.forEach((m, i) => {
      const [x, y] = launched || reduce ? L[i] : [PHONE.x, PHONE.y];
      m.style.setProperty("--x", x + "%");
      m.style.setProperty("--y", y + "%");
    });
  }
  function syncBeams() {} // (beams removed: the active module is marked by its own glow)

  /* name effect: each label decodes from glyphs into its name, with a light sweep */
  const GLYPHS = "ABCDEFGHJKLMNPQRSTUVWXYZ0123456789#$%&*+=/<>";
  function decode(m, delay = 0) {
    if (reduce) return;
    const els = $$(".cx-mod-tx, .cx-mod-sh", m);
    els.forEach((el) => {
      const final = el.dataset.name || (el.dataset.name = el.textContent);
      if (el._t) cancelAnimationFrame(el._t);
      const t0 = performance.now() + delay, dur = 520 + final.length * 22;
      const frame = (t) => {
        const k = Math.max(0, (t - t0) / dur);
        if (k >= 1) { el.textContent = final; m.classList.remove("is-decoding"); return; }
        const shown = Math.floor(k * final.length);
        el.textContent = final.slice(0, shown) + final.slice(shown).replace(/\S/g, () => GLYPHS[(Math.random() * GLYPHS.length) | 0]);
        el._t = requestAnimationFrame(frame);
      };
      m.classList.add("is-decoding");
      el._t = requestAnimationFrame(frame);
    });
  }
  function launch() {
    void hero.offsetWidth;                 // paint the modules inside the phone first, then let them fly
    setTimeout(() => { launched = true; placeModules(); }, 80);
    mods.forEach((m, i) => decode(m, 450 + i * 90));
  }
  mods.forEach((m) => {
    m.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") decode(m); });
    m.addEventListener("focus", () => { if (m.matches(":focus-visible")) decode(m); });
  });

  /* ---------------- module circles: spring-physics magnet, jelly squash, liquid ripple ----------------
     Techniques picked from the open-source scan in docs/ui-effects-scan.md (spring magnet buttons,
     gooey/jelly morphs, liquid-glass lenses, border beams, ripples). Re-implemented here in plain JS + CSS,
     no library added. */
  if (!reduce) {
    const K = 0.16, DAMP = 0.72;                       // spring stiffness / damping
    mods.forEach((m) => {
      const ic = $(".cx-mod-ic", m);
      const s = { x: 0, y: 0, vx: 0, vy: 0, tx: 0, ty: 0, raf: 0 };
      const tick = () => {
        s.vx = (s.vx + (s.tx - s.x) * K) * DAMP; s.vy = (s.vy + (s.ty - s.y) * K) * DAMP;
        s.x += s.vx; s.y += s.vy;
        const sp = Math.min(1, Math.hypot(s.vx, s.vy) / 6), ang = Math.atan2(s.vy, s.vx);
        m.style.setProperty("--mgx", s.x.toFixed(2) + "px"); m.style.setProperty("--mgy", s.y.toFixed(2) + "px");
        // jelly: stretch along the direction of travel, squash across it
        ic.style.setProperty("--jr", ang.toFixed(3) + "rad");
        ic.style.setProperty("--jx", (1 + sp * 0.22).toFixed(3)); ic.style.setProperty("--jy", (1 - sp * 0.16).toFixed(3));
        if (Math.abs(s.tx - s.x) + Math.abs(s.ty - s.y) + Math.abs(s.vx) + Math.abs(s.vy) > 0.05) s.raf = requestAnimationFrame(tick);
        else { s.raf = 0; ic.style.setProperty("--jx", 1); ic.style.setProperty("--jy", 1); }
      };
      const kick = () => { if (!s.raf) s.raf = requestAnimationFrame(tick); };
      if (fine) {
        m.addEventListener("pointermove", (e) => {
          if (e.pointerType !== "mouse") return;
          const r = ic.getBoundingClientRect();
          const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
          s.tx = dx * 0.32; s.ty = dy * 0.42; kick();
          // cursor-tracked specular glint on the glass
          ic.style.setProperty("--lx", (50 + (dx / r.width) * 70).toFixed(1) + "%");
          ic.style.setProperty("--ly", (50 + (dy / r.height) * 70).toFixed(1) + "%");
        });
        m.addEventListener("pointerleave", () => { s.tx = 0; s.ty = 0; kick(); ic.style.removeProperty("--lx"); ic.style.removeProperty("--ly"); });
      }
      // press: squash, then the spring flings it back; release: a liquid ripple + gooey droplets
      m.addEventListener("pointerdown", () => { s.vy += 3.2; kick(); m.classList.add("is-press"); });
      const up = () => m.classList.remove("is-press");
      m.addEventListener("pointerup", up); m.addEventListener("pointercancel", up); m.addEventListener("pointerleave", up);
      m.addEventListener("click", () => {
        const fx = document.createElement("span"); fx.className = "cx-splash"; fx.setAttribute("aria-hidden", "true");
        fx.innerHTML = '<i class="cx-ring"></i><span class="cx-goo">' + Array.from({ length: 6 }, (_, k) => {
          const a = (k / 6) * Math.PI * 2 + Math.random() * 0.6, d = 26 + Math.random() * 16;
          return `<b style="--dx:${(Math.cos(a) * d).toFixed(1)}px;--dy:${(Math.sin(a) * d).toFixed(1)}px;--s:${(0.5 + Math.random() * 0.6).toFixed(2)}"></b>`;
        }).join("") + "</span>";
        ic.append(fx);
        setTimeout(() => fx.remove(), 900);
      });
    });
  }

  /* cards tilt toward the pointer with a moving glare (mouse); a touch gives a short tilt toward the finger */
  if (!reduce) {
    $$(".cx-card").forEach((c) => {
      const tilt = (e) => {
        const r = c.getBoundingClientRect();
        const px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
        c.classList.add("cx-tilt-on");
        c.style.setProperty("--ry", ((px - 0.5) * 14).toFixed(2) + "deg");
        c.style.setProperty("--rx", ((0.5 - py) * 12).toFixed(2) + "deg");
        c.style.setProperty("--gx", (px * 100).toFixed(1) + "%");
        c.style.setProperty("--gy", (py * 100).toFixed(1) + "%");
        c.style.setProperty("--glare", "1");
      };
      const reset = () => { c.classList.remove("cx-tilt-on"); ["--rx", "--ry"].forEach((v) => c.style.setProperty(v, "0deg")); c.style.setProperty("--glare", "0"); };
      c.addEventListener("pointermove", (e) => { if (e.pointerType === "mouse") tilt(e); });
      c.addEventListener("pointerleave", reset);
      c.addEventListener("pointerdown", (e) => { if (e.pointerType !== "mouse") { tilt(e); setTimeout(reset, 450); } });
    });
  }

  /* ---------------- demo data (simulated) ---------------- */
  const D = window.BC_DATA || {};
  const products = Array.isArray(D.PRODUCTS) ? D.PRODUCTS : [];
  const approved = products.filter((p) => p.status === "approved" || p.status === "published").length;
  const unconfirmed = products.filter((p) => p.supplier !== "validated").length;
  const seed = (n, lo, hi, s) => Array.from({ length: n }, (_, i) => Math.round(lo + (hi - lo) * (0.5 + 0.35 * Math.sin(i * 0.9 + s) + 0.15 * Math.sin(i * 2.3 + s * 2))));
  const SERIES = { 7: seed(7, 3200, 9200, 1), 30: seed(30, 2400, 9800, 3) };
  const DAYS7 = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

  /* ---------------- performance chart (interactive) ---------------- */
  function drawChart(svg, tip, range) {
    const v = SERIES[range], max = Math.max(...v) * 1.08, W = 220, H = 90, n = v.length, gap = n > 10 ? 1.5 : 6;
    const bw = (W - gap * (n - 1)) / n;
    let bars = "", pts = [];
    v.forEach((val, i) => {
      const h = (val / max) * (H - 6), x = i * (bw + gap);
      bars += `<rect data-i="${i}" x="${x.toFixed(1)}" y="${(H - h).toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" rx="${Math.min(3, bw / 2).toFixed(1)}"/>`;
      pts.push(`${(x + bw / 2).toFixed(1)} ${(H - h - 4).toFixed(1)}`);
    });
    svg.innerHTML = bars + `<path d="M${pts.join(" L")}"/>`;
    const label = (i) => (range == 7 ? DAYS7[i] : `Day ${i + 1}`);
    const show = (i) => {
      $$("rect", svg).forEach((r) => r.classList.toggle("is-on", +r.dataset.i === i));
      tip.textContent = `${label(i)} · $${fmt(v[i])} (demo)`;
    };
    svg.onpointerover = svg.onclick = (e) => { const r = e.target.closest("rect"); if (r) show(+r.dataset.i); };
    tip.textContent = range == 7 ? "Tap a bar · 7-day demo series" : "Tap a bar · 30-day demo series";
  }
  function wireChart(root) {
    const svg = $("[data-cx-chart-svg]", root), tip = $("[data-cx-chart-tip]", root);
    if (!svg) return;
    $$("[data-cx-range]", root).forEach((b) => b.addEventListener("click", () => {
      $$("[data-cx-range]", root).forEach((o) => o.setAttribute("aria-pressed", String(o === b)));
      drawChart(svg, tip, b.dataset.cxRange);
    }));
    drawChart(svg, tip, 7);
  }
  wireChart($("[data-cx-chart]"));

  /* ---------------- workforce bars + counters ---------------- */
  const DEPTS = [["Design", 82], ["Content", 91], ["Support", 64], ["Ops", 73]];
  const barsEl = $("[data-cx-bars]");
  barsEl.innerHTML = DEPTS.map(([n, w]) => `<li><span>${n}</span><i><b style="--w:${reduce ? w : 0}%"></b></i><span>${w}%</span></li>`).join("");
  const onlineEl = $("[data-cx-online]"), tasksEl = $("[data-cx-tasks]"), revEl = $("[data-cx-rev]"), deltaEl = $("[data-cx-delta]");
  let rev = 48270, tasks = 1284, online = 97;

  function countUp(el, to, dur = 1800) {
    if (reduce) { el.textContent = fmt(to); return; }
    const t0 = performance.now();
    const step = (t) => { const k = Math.min(1, (t - t0) / dur); el.textContent = fmt(to * (1 - Math.pow(1 - k, 4))); if (k < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }

  /* ---------------- notifications (simulated) ---------------- */
  const NOTES = [
    ["◎", "Agent Nova drafted 12 captions", "AI workforce"],
    ["▲", "Ad set A beat B by 14%", "Command center"],
    ["✎", "3 product pages waiting for your approval", "Commerce"],
    ["♫", "Season 1 trailer cut v3 ready", "Media"],
    ["⚡", "Inbox triaged · 41 replies drafted", "AI workforce"],
  ];
  const notesEl = $("[data-cx-notes]");
  let ni = 0;
  function pushNote() {
    const [ic, t, src] = NOTES[ni++ % NOTES.length];
    const el = document.createElement("div");
    el.className = "cx-toast";
    el.innerHTML = `<i aria-hidden="true">${ic}</i><div>${esc(t)}<small><b>Demo</b> · ${esc(src)}</small></div>`;
    notesEl.prepend(el);
    const all = $$(".cx-toast", notesEl);
    all.slice(2).forEach((o) => { o.classList.add("is-out"); setTimeout(() => o.remove(), reduce ? 0 : 450); });
  }

  /* ---------------- module dashboards ---------------- */
  const kpi = (label, val, real) => `<div class="cx-kpi${real ? " is-real" : ""}"><span>${label}</span><b>${val}</b></div>`;
  const PANELS = {
    workforce: () => ({
      t: "AI Workforce", s: "100 agents, 1 human · demo status",
      b: `<div class="cx-kpis">${kpi("Online", online + "/100")}${kpi("Tasks today", fmt(tasks))}</div>
          <div class="cx-dots" aria-label="${online} of 100 agents online (demo)">${Array.from({ length: 100 }, (_, k) => `<i class="${k >= online ? "off" : ""}"></i>`).join("")}</div>
          <p class="cx-small">Agents draft, a human approves. Anything that publishes, spends or changes a price waits for the founder.</p>
          <a class="cx-cta" href="#culture">Meet the workforce →</a>`,
    }),
    commerce: () => ({
      t: "E-commerce Operations", s: "Drop 001 pipeline",
      b: `<div class="cx-pipe">
            <div><b>${products.length || 18}</b>Designed</div>
            <div><b>${approved || 18}</b>Approved</div>
            <div class="is-hold"><b>${unconfirmed || 18}</b>Supplier check</div>
            <div class="is-hold"><b>0</b>On sale</div>
          </div>
          <p class="cx-small"><span class="cx-chip ok">Real</span> Catalogue counts come from the product data. Nothing is in stock or on sale until a supplier is confirmed and payments are set up.</p>
          <div class="cx-kpis">${kpi("Waitlist conv. (demo)", "4.8%")}${kpi("Avg. basket (demo)", "$86")}</div>
          <a class="cx-cta" href="shop.html">See the drop →</a>`,
    }),
    media: () => ({
      t: "Media & Entertainment", s: "Season 1 · 11 episodes",
      b: `<div class="cx-eq" aria-hidden="true">${Array.from({ length: 24 }, (_, k) => `<i style="--k:${k}"></i>`).join("")}</div>
          <div class="cx-kpis">${kpi("Episodes", "11", true)}${kpi("Watch time (demo)", "38.2k min")}</div>
          <p class="cx-small">Episodes unlock as Drop 001 merch reaches its crowdfunding goal.</p>
          <a class="cx-cta" href="#episodes">Watch the series →</a>`,
    }),
    command: () => ({
      t: "Business Command Center", s: "One screen, whole company · demo",
      b: `<div class="cx-kpis">${kpi("Revenue today (demo)", "$" + fmt(rev))}${kpi("Margin (demo)", "61%")}</div>
          <div data-cx-chart><div class="cx-card-h"><span>Performance</span><span class="cx-seg" role="group" aria-label="Chart range"><button type="button" aria-pressed="true" data-cx-range="7">7D</button><button type="button" aria-pressed="false" data-cx-range="30">30D</button></span></div>
          <svg class="cx-chart-svg" viewBox="0 0 220 90" preserveAspectRatio="none" aria-hidden="true" data-cx-chart-svg></svg>
          <p class="cx-chart-tip mono" data-cx-chart-tip aria-live="polite"></p></div>
          <ul class="cx-rows">
            <li>Approval queue<span class="cx-chip wait">Needs a human</span><small>Publishing · prices · spend · campaigns</small></li>
          </ul>
          <a class="cx-cta" href="tools.html">Open CEO tools →</a>`,
    }),
  };

  let openId = null, lastBtn = null;
  function placePanel() {
    if (narrow.matches) { if (panel.parentElement === stage) stage.after(panel); }
    else if (panel.parentElement !== stage) stage.append(panel);
  }
  function open(id, btn) {
    if (openId === id) return close();
    const d = PANELS[id]();
    panel.innerHTML = `<div class="cx-panel-h"><div><h3 id="cx-panel-title">${d.t}</h3><p>${d.s}</p></div>
      <button type="button" class="cx-x" data-cx-close aria-label="Close ${esc(d.t)}"><svg width="14" height="14" viewBox="0 0 14 14" stroke="currentColor" stroke-width="1.6"><path d="M2 2l10 10M12 2L2 12"/></svg></button></div>
      <div class="cx-pb">${d.b}</div>`;
    panel.setAttribute("aria-labelledby", "cx-panel-title");
    panel.hidden = false;
    // restart the entrance animation on each open
    panel.style.animation = "none"; void panel.offsetWidth; panel.style.animation = "";
    mods.forEach((m) => m.setAttribute("aria-expanded", String(m === btn)));
    hero.dataset.mod = id; openId = id; lastBtn = btn;
    syncBeams();
    wireChart(panel);
    $(".cx-x", panel).addEventListener("click", close);
    if (narrow.matches) {
      const r = panel.getBoundingClientRect();
      if (r.top > innerHeight - 120 || r.top < 0) panel.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "nearest" });
    }
  }
  function close() {
    if (!openId) return;
    panel.hidden = true; panel.innerHTML = "";
    mods.forEach((m) => m.setAttribute("aria-expanded", "false"));
    delete hero.dataset.mod; openId = null;
    syncBeams();
    if (lastBtn) lastBtn.focus({ preventScroll: true });
  }
  mods.forEach((m) => m.addEventListener("click", () => open(m.dataset.cxMod, m)));
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && openId) close(); });

  placeModules(); placePanel();
  phoneMq.addEventListener("change", placeModules);
  narrow.addEventListener("change", placePanel);


  /* live ticks (demo): smooth roll between values, a gold lift, and a sparkline that keeps moving */
  function tween(el, a, b, dur = 900) {
    const t0 = performance.now();
    const step = (t) => { const k = Math.min(1, (t - t0) / dur); el.textContent = fmt(a + (b - a) * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }
  function flash(el) { el.classList.remove("is-tick"); void el.offsetWidth; el.classList.add("is-tick"); }
  const sparkPath = $("[data-cx-spark]"), sparkDot = $("[data-cx-spark-dot]");
  let spark = [26, 22, 24, 17, 19, 12, 14, 8, 10, 4, 6];
  function drawSpark() {
    if (!sparkPath) return;
    sparkPath.setAttribute("d", "M" + spark.map((y, i) => `${i * 12} ${y}`).join(" L"));
    if (sparkDot) sparkDot.style.top = (spark[spark.length - 1] / 30 * 100).toFixed(1) + "%";
  }
  function pushSpark() {
    const last = spark[spark.length - 1];
    const next = Math.max(3, Math.min(27, last + rand(-7, 5)));
    // keep a gentle upward drift so the demo line reads as growth without running off the chart
    spark = spark.slice(1).map((y) => Math.min(27, y + 0.6)).concat(Math.round(next));
    drawSpark();
  }
  drawSpark();

  /* ---------------- start: counters, live ticks ---------------- */
  function start() {
    if (hero.dataset.cxStarted) return;
    hero.dataset.cxStarted = "1";
    hero.classList.add("is-ready");
    requestAnimationFrame(launch);
    countUp(revEl, rev);
    $$("b", barsEl).forEach((b, i) => setTimeout(() => b.style.setProperty("--w", DEPTS[i][1] + "%"), reduce ? 0 : 500 + i * 120));
    pushNote();
    if (reduce) { pushNote(); return; }
    setTimeout(pushNote, 1600);
    setInterval(() => {
      if (document.hidden) return;
      const from = rev; rev += Math.round(rand(40, 380));
      tween(revEl, from, rev); flash(revEl); pushSpark();
      tasks += Math.round(rand(1, 6)); tasksEl.textContent = fmt(tasks);
      online = Math.max(94, Math.min(100, online + (Math.random() < 0.5 ? -1 : 1))); onlineEl.textContent = online;
      deltaEl.textContent = (18 + rand(0, 1.4)).toFixed(1);
    }, 2600);
    setInterval(() => { if (!document.hidden) pushNote(); }, 4200);
  }
  // wait for the tub image so modules don't land before the scene
  const img = $(".cx-person-in img");
  if (img && !img.complete) { img.addEventListener("load", start, { once: true }); img.addEventListener("error", start, { once: true }); setTimeout(start, 2500); }
  else start();

  /* ---------------- bubble bath: a living foam crown, surface bubbles, rising film bubbles ----------------
     One 2D canvas, pre-rendered sprites, ~60 fps on phones. Decorative only.
     - crown: soft foam puffs along the top of the foam that breathe and bob; their feathered edges
       dissolve the foam into the page
     - surface: little bubbles swell on the foam, shimmer, then pop
     - rising: thin-film bubbles leave the crown, drift up and dissolve (fade, swell, soften)
     - mist: a faint haze lifts off the foam
     Where the foam is comes from hero-bath-foam.webp (R = foam coverage, G = how lit it is),
     written by scripts/build-hero-bubble.py. Hover or tap pops bubbles; a tap that misses blows new ones. */
  (function bubbleBath() {
    const cv = $("[data-cx-fizz]");
    if (!cv || reduce || !cv.getContext) return;
    const ctx = cv.getContext("2d");
    const WORDS = ["Ship it", "Scale", "Automate", "Soak", "Launch", "+1 idea", "Delegate", "CEO mode"];
    const TONES = ["", "is-blue", "is-gold"];
    let W = 0, H = 0, dpr = 1, on = false, raf = 0, last = 0, px = -1e4, py = -1e4, wi = 0, T = 0;
    let crown = [], surface = [], puffs = [], micro = [], rising = [], mist = [], bits = [];
    // the canvas overhangs the image (left -8%, top -30%, 116% x 130%): image fractions -> canvas px
    const cx = (fx) => (0.08 + fx) / 1.16 * W, cy = (fy) => (0.30 + fy) / 1.30 * H;
    const iw = () => W / 1.16;                     // image width in canvas px

    /* ---- sprites ---- */
    const mk = (S, fn) => { const c = document.createElement("canvas"); c.width = c.height = S; const g = c.getContext("2d"); const id = g.createImageData(S, S); fn(id.data, S); g.putImageData(id, 0, 0); return c; };
    const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    // a foam puff: a soft, lit sphere whose rim fades out, so the foam dissolves into the page
    const PUFF = [[0, 0, 0], [6, -2, -6], [-4, 0, 6]].map(([tr, tg, tb]) => mk(128, (D, S) => {
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const nx = (x + .5) / S * 2 - 1, ny = (y + .5) / S * 2 - 1, r = Math.hypot(nx, ny);
        if (r >= 1) continue;
        const z = Math.sqrt(1 - Math.min(1, r * r)), nl = -.6 * nx - .6 * ny + .53 * z;
        const w = Math.pow(Math.max(0, (nl + .7) / 1.7), .85);
        const spec = Math.exp(-(((nx + .36) / .2) ** 2 + ((ny + .4) / .16) ** 2)) * .5;
        const i = (y * S + x) * 4, v = (c, s) => Math.min(255, s + (c - s) * w + 255 * spec);
        D[i] = v(255, 206 + tr); D[i + 1] = v(255, 214 + tg); D[i + 2] = v(255, 230 + tb);
        D[i + 3] = 255 * (1 - sstep(.62, 1, r)) * .96;
      }
    }));
    // thin-film soap bubble: reflectance of a water film (n 1.33) for 650/532/450 nm at a thickness
    // that drains toward the top, swirled; Fresnel puts the colour at the rim; a window glint
    const film = (d) => [650, 532, 450].map((l) => .45 + .55 * (.5 - .5 * Math.cos(2 * 6.2832 * 1.33 * d / l)));
    const FILM = Array.from({ length: 6 }, () => {
      const sw = rand(2, 5), base = rand(120, 260), span = rand(520, 820), ph = rand(0, 6.28);
      return mk(96, (D, S) => {
        for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
          const nx = (x + .5) / S * 2 - 1, ny = (y + .5) / S * 2 - 1, r2 = nx * nx + ny * ny;
          if (r2 > 1) continue;
          const z = Math.sqrt(1 - r2), ang = Math.atan2(ny, nx);
          const [cr, cg, cb] = film(base + span * Math.pow((ny + 1) / 2, .85) + 70 * Math.sin(ang * sw + ph + r2 * 4));
          const fr = .03 + .8 * Math.pow(1 - z, 3), edge = Math.min(1, (1 - Math.sqrt(r2)) * S / 2.2);
          const win = Math.exp(-(((nx + .42) / .2) ** 2 + ((ny + .5) / .12) ** 2)) + .5 * Math.exp(-(((nx - .35) / .07) ** 2 + ((ny - .55) / .05) ** 2));
          const i = (y * S + x) * 4;
          D[i] = 255 * Math.min(1, cr * (1 - win) + win); D[i + 1] = 255 * Math.min(1, cg * (1 - win) + win);
          D[i + 2] = 255 * Math.min(1, cb * (1 - win) + win); D[i + 3] = 255 * Math.min(1, fr + win) * edge;
        }
      });
    });
    // the same bubbles, softened (drawn tiny, scaled back up): used as a bubble dissolves
    const SOFT = FILM.map((s) => { const c = document.createElement("canvas"); c.width = c.height = 20; c.getContext("2d").drawImage(s, 0, 0, 20, 20); return c; });
    const MIST = (() => { const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d"); const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, "rgba(255,255,255,.55)"); gr.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return c; })();

    /* ---- where the foam is ---- */
    function readMask(im) {
      const c = document.createElement("canvas"); c.width = im.naturalWidth; c.height = im.naturalHeight;
      const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(im, 0, 0);
      const { data, width: mw, height: mh } = g.getImageData(0, 0, c.width, c.height);
      const R = (x, y) => data[(y * mw + x) * 4], G = (x, y) => data[(y * mw + x) * 4 + 1];
      const cols = 46;
      for (let k = 0; k <= cols; k++) {
        const x = Math.min(mw - 1, Math.round(k / cols * (mw - 1)));
        for (let y = 0; y < mh * .7; y++) if (R(x, y) > 150) { crown.push([x / mw, y / mh]); break; }
      }
      for (let n = 0; n < 4000 && surface.length < 500; n++) {
        const x = (Math.random() * mw) | 0, y = (Math.random() * mh) | 0;
        if (R(x, y) > 230 && G(x, y) > 60) surface.push([x / mw, y / mh]);
      }
    }
    function build() {
      puffs = [];
      // two staggered rows of puffs along the crown, bigger at the top; sorted back to front
      crown.forEach(([fx, fy], i) => {
        for (const row of [0, 1]) {
          const r = (row ? rand(.03, .05) : rand(.038, .062));
          puffs.push({ fx: fx + rand(-.008, .008) + (row ? .01 : 0), fy: fy + r * (row ? 1.25 : .42), r, ph: rand(0, 6.28), sp: rand(.5, .95), s: PUFF[(Math.random() * PUFF.length) | 0] });
        }
      });
      puffs.sort((a, b) => a.fy - b.fy);
    }

    /* ---- spawners ---- */
    function riseFrom(x, y, big) {
      const r = (big ? rand(10, 20) : rand(4, 10)) * Math.max(fine ? .8 : 1.05, Math.min(1.25, W / 620));
      rising.push({ x, y, r, vy: -rand(16, 34), ph: rand(0, 6.28), amp: rand(6, 16), age: 0, life: rand(5, 9), spin: rand(-1, 1), k: (Math.random() * FILM.length) | 0 });
    }
    function riseFromCrown() {
      if (!crown.length) return;
      const [fx, fy] = crown[(Math.random() * crown.length) | 0];
      riseFrom(cx(fx) + rand(-6, 6), cy(fy) + rand(0, 8), Math.random() < .22);
    }
    function microSpawn() {
      if (!surface.length) return;
      const [fx, fy] = surface[(Math.random() * surface.length) | 0];
      micro.push({ x: cx(fx), y: cy(fy), r: rand(2.5, 6.5) * Math.max(1, W / 700), age: 0, hold: rand(1.4, 3.2), k: (Math.random() * FILM.length) | 0 });
    }
    function mistSpawn() {
      if (!crown.length) return;
      const [fx, fy] = crown[(Math.random() * crown.length) | 0];
      mist.push({ x: cx(fx), y: cy(fy), r: iw() * rand(.1, .18), age: 0, life: rand(6, 10), dx: rand(-6, 6) });
    }

    function pop(b, word) {
      b.dead = true;
      for (let i = 0; i < 8; i++) {
        const an = (i / 8) * 6.2832 + rand(-.2, .2), sp = rand(50, 130);
        bits.push({ x: b.x + Math.cos(an) * b.r, y: b.y + Math.sin(an) * b.r, vx: Math.cos(an) * sp, vy: Math.sin(an) * sp - 30, age: 0 });
      }
      bits.push({ ring: true, x: b.x, y: b.y, r: b.r, age: 0 });
      if (word && (b.r > 8 || b.tap)) {
        const host = cv.parentElement, hr = host.getBoundingClientRect(), cr = cv.getBoundingClientRect();
        const el = document.createElement("span");
        el.className = "cx-pop " + TONES[wi % TONES.length];
        el.textContent = WORDS[wi++ % WORDS.length];
        el.style.left = ((cr.left - hr.left + b.x) / hr.width * 100) + "%";
        el.style.top = ((cr.top - hr.top + b.y) / hr.height * 100) + "%";
        host.appendChild(el);
        setTimeout(() => el.remove(), 1400);
      }
    }

    /* ---- frame ---- */
    function frame(t) {
      raf = on ? requestAnimationFrame(frame) : 0;
      const dt = Math.min(.05, (t - (last || t)) / 1000); last = t; T += dt;
      ctx.clearRect(0, 0, W, H);
      const unit = iw();

      // mist (behind everything)
      if (mist.length < 5 && Math.random() < dt * .8) mistSpawn();
      for (const m of mist) {
        m.age += dt; const k = m.age / m.life;
        if (k >= 1) { m.dead = true; continue; }
        const a = Math.sin(k * Math.PI) * .22, rr = m.r * (1 + k * .8);
        ctx.globalAlpha = a; ctx.drawImage(MIST, m.x + m.dx * m.age - rr, m.y - k * unit * .22 - rr, rr * 2, rr * 2);
      }
      mist = mist.filter((m) => !m.dead);

      // the breathing crown
      for (const p of puffs) {
        const b = 1 + .055 * Math.sin(T * p.sp * 1.6 + p.ph), r = p.r * unit * b;
        const x = cx(p.fx) + Math.sin(T * p.sp * .7 + p.ph) * unit * .004, y = cy(p.fy) + Math.sin(T * p.sp + p.ph * 1.3) * unit * .005;
        ctx.globalAlpha = 1; ctx.drawImage(p.s, x - r, y - r * .9, r * 2, r * 1.8);
      }

      // surface bubbles: swell, shimmer, pop
      if (micro.length < (W < 500 ? 14 : 22) && Math.random() < dt * 9) microSpawn();
      for (const m of micro) {
        m.age += dt;
        const grow = Math.min(1, m.age / .7), popping = m.age > m.hold;
        if (popping) { bits.push({ ring: true, x: m.x, y: m.y, r: m.r, age: 0 }); m.dead = true; continue; }
        const r = m.r * (grow * (2 - grow)) * (1 + .06 * Math.sin(m.age * 9));
        ctx.globalAlpha = .95; ctx.drawImage(FILM[m.k], m.x - r, m.y - r, r * 2, r * 2);
      }
      micro = micro.filter((m) => !m.dead);

      // rising bubbles leave the crown and dissolve
      if (rising.length < (W < 500 ? 14 : 22) && Math.random() < dt * 2.2) riseFromCrown();
      for (const b of rising) {
        b.age += dt; b.y += b.vy * dt; b.x += Math.sin(b.ph + b.age * 1.6) * b.amp * dt;
        const dx = px - b.x, dy = py - b.y, d = Math.hypot(dx, dy);
        if (d < 140 && d > 0) { b.x += dx / d * 12 * dt; b.y += dy / d * 8 * dt; }
        if (d < b.r + 6) { pop(b, true); continue; }
        const k = b.age / b.life;
        if (k >= 1 || b.y < -b.r * 3) { b.dead = true; continue; }
        const fadeIn = Math.min(1, b.age / .7), dis = sstep(.5, 1, k);            // dissolve over the last half
        const r = b.r * (1 + dis * .45), wob = 1 + Math.sin(b.age * 5 + b.ph) * .03;
        ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(Math.sin(b.age * .7 * b.spin + b.ph) * .5);
        ctx.globalAlpha = fadeIn * (1 - dis); ctx.drawImage(FILM[b.k], -r * wob, -r / wob, r * 2 * wob, r * 2 / wob);
        ctx.globalAlpha = fadeIn * dis * (1 - dis) * 1.6; ctx.drawImage(SOFT[b.k], -r * 1.15, -r * 1.15, r * 2.3, r * 2.3);
        ctx.restore();
      }
      rising = rising.filter((b) => !b.dead);

      // pop debris
      for (const p of bits) {
        p.age += dt;
        if (p.ring) {
          const k = p.age / .35; if (k >= 1) { p.dead = true; continue; }
          ctx.globalAlpha = 1; ctx.strokeStyle = `rgba(255,255,255,${(1 - k) * .85})`; ctx.lineWidth = 1.4;
          ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (1 + k * .8), 0, 6.2832); ctx.stroke();
        } else {
          p.vy += 260 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
          const a = 1 - p.age / .5; if (a <= 0) { p.dead = true; continue; }
          ctx.globalAlpha = a; ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(p.x, p.y, 1.6, 0, 6.2832); ctx.fill();
        }
      }
      bits = bits.filter((p) => !p.dead);
      ctx.globalAlpha = 1;
    }

    function size() {
      const r = cv.getBoundingClientRect();
      dpr = Math.min(2, devicePixelRatio || 1);
      const nw = r.width, nh = r.height;
      if (W && Math.abs(nw - W) < 1 && Math.abs(nh - H) < 1) return;
      const sx = W ? nw / W : 1, sy = H ? nh / H : 1;
      [rising, micro, bits].forEach((L) => L.forEach((b) => { b.x *= sx; b.y *= sy; }));
      W = nw; H = nh; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    function run(v) { v = v && ready && !document.hidden; if (v === on) return; on = v; last = 0; if (on && !raf) raf = requestAnimationFrame(frame); }

    const local = (e) => { const r = cv.getBoundingClientRect(); px = e.clientX - r.left; py = e.clientY - r.top; };
    stage.addEventListener("pointermove", (e) => { if (e.pointerType === "mouse") local(e); });
    stage.addEventListener("pointerleave", () => { px = py = -1e4; });
    // taps and clicks pop the bubble under the finger (never stealing clicks from modules);
    // on touch screens a tap that misses blows a few fresh bubbles from that spot
    stage.addEventListener("pointerdown", (e) => {
      if (e.target.closest("button, a")) return;
      const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      let best = null, bd = 1e9;
      for (const b of rising.concat(micro)) { const d = Math.hypot(b.x - x, b.y - y) - b.r; if (d < bd) { bd = d; best = b; } }
      const reach = e.pointerType === "mouse" ? 28 : 48;
      if (best && bd < reach) { best.tap = true; pop(best, true); return; }
      if (e.pointerType === "mouse") return;
      bits.push({ ring: true, x, y, r: 10, age: 0 });
      for (let i = 0; i < 4; i++) riseFrom(x + rand(-18, 18), y + rand(-10, 10), i === 0);
    });

    let ready = false, vis = true;
    const mask = new Image();
    mask.onload = () => {
      try { readMask(mask); } catch (e) { crown = []; surface = []; }
      size(); build();
      for (let i = 0; i < 8; i++) { riseFromCrown(); const b = rising[rising.length - 1]; if (b) { b.age = rand(0, 3); b.y -= rand(0, H * .25); } }
      ready = true; run(vis);
    };
    // next to the hero image, wherever it is served from (preview or WordPress theme)
    const hi = $(".cx-person-in img");
    mask.src = (hi.currentSrc || hi.src).replace(/hero-bath-\d+\.(webp|avif)/, "hero-bath-foam.webp");
    new ResizeObserver(size).observe(cv);
    new IntersectionObserver(([en]) => { vis = en.isIntersecting; run(vis); }).observe(cv);
    document.addEventListener("visibilitychange", () => run(vis));
  })();

  /* ---------------- scroll-driven exit (GSAP ScrollTrigger) ---------------- */
  if (!reduce && window.gsap && window.ScrollTrigger) {
    gsap.registerPlugin(ScrollTrigger);
    // copy drifts up as the hero leaves; the stage (which sits lower on phones) exits on its own timing
    gsap.to($("[data-cx-copy]"), { yPercent: -14, opacity: 0.2, ease: "none", scrollTrigger: { trigger: $("[data-cx-copy]"), start: "top top", end: "bottom top", scrub: 0.6 } });
    const sst = { trigger: stage, start: "center top", end: "bottom top", scrub: 0.6 };
    gsap.to($("[data-cx-person]"), { scale: 1.06, yPercent: 5, ease: "none", scrollTrigger: { ...sst, start: "top top" } });
    // cards keep their own transform for the pointer tilt, so the scroll lift goes through --sy
    gsap.fromTo($$(".cx-card, .cx-notes"), { "--sy": "0px", opacity: 1 }, { "--sy": (i) => (-50 - i * 24) + "px", opacity: 0, ease: "none", immediateRender: false, scrollTrigger: sst });
    gsap.to($(".cx-light"), { opacity: 0.35, ease: "none", scrollTrigger: { trigger: hero, start: "top top", end: "bottom top", scrub: true } });
  }
})();
