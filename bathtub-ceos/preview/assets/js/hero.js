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
    wide:  [[41, 0], [34, 12], [31, 24], [34, 36], [41, 48]],
    phone: [[6, 103], [26, 106], [46, 107], [66, 106], [86, 103]],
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

  /* magnetic modules (mouse only) */
  if (fine && !reduce) {
    mods.forEach((m) => {
      m.addEventListener("pointermove", (e) => {
        const r = m.getBoundingClientRect();
        m.style.setProperty("--mgx", ((e.clientX - r.left - r.width / 2) * 0.18).toFixed(1) + "px");
        m.style.setProperty("--mgy", ((e.clientY - r.top - r.height / 2) * 0.3).toFixed(1) + "px");
      });
      m.addEventListener("pointerleave", () => { m.style.setProperty("--mgx", "0px"); m.style.setProperty("--mgy", "0px"); });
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
    ["✦", "Storyboard for Ep 04 rendered", "Animation studio"],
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
    studio: () => ({
      t: "AI Animation Studio", s: "Render queue for Season 1 · demo",
      b: `<div class="cx-frames">${Array.from({ length: 8 }, (_, k) => `<span class="${k < 5 ? "done" : ""}" style="--k:${k}"></span>`).join("")}</div>
          <ul class="cx-rows">
            <li>Ep 04 · storyboard<span class="cx-chip ok">Rendered</span><div class="cx-prog"><b style="--w:100%"></b></div></li>
            <li>Ep 05 · animatic<span class="cx-chip blue">Rendering</span><div class="cx-prog"><b style="--w:62%"></b></div></li>
            <li>Ep 06 · voice pass<span class="cx-chip wait">Queued</span><div class="cx-prog"><b style="--w:8%"></b></div></li>
          </ul>
          <a class="cx-cta" href="studio.html">Open the studio →</a>`,
    }),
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

  /* ---------------- living foam: WebGL thin-film shimmer over the foam (decorative) ----------------
     Foam is drawn as Voronoi cells (bubble walls meet like real foam), each cell a small dome with
     a thin-film interference colour (the physics behind soap-bubble rainbows: reflectance of a
     water film for red/green/blue wavelengths at its thickness), a glint that follows the pointer's
     light, and cells that now and then pop and re-form. Masked to the foam by hero-bath-foam.webp
     (R = foam coverage, G = how lit the foam is), which scripts/build-hero-bubble.py writes. */
  (function livingFoam() {
    const cv = $("[data-cx-foam]");
    if (!cv || reduce) return;
    const gl = cv.getContext("webgl", { premultipliedAlpha: true, alpha: true, antialias: false });
    if (!gl) return;
    const VS = "attribute vec2 p;varying vec2 v;void main(){v=vec2(p.x*.5+.5,.5-p.y*.5);gl_Position=vec4(p,0.,1.);}";
    const FS = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 v;uniform sampler2D M;uniform sampler2D N;uniform vec2 R;uniform float T;uniform vec2 L;
// randomness comes from a 64x64 noise texture: identical on every GPU, whatever its float precision
vec2 h2(vec2 p){return texture2D(N,(p+.5)/64.).xy;}
vec3 film(float d){vec3 ph=6.2832*1.33*d/vec3(650.,532.,450.);return .5-.5*cos(2.*ph);}
// nearest two feature points: x=F1, y=F2, zw = offset to the nearest cell centre; id via out
vec4 vor(vec2 p,out float id){vec2 i=floor(p),f=fract(p);float a=8.,b=8.;vec2 c=vec2(0.);id=0.;
 for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(float(x),float(y));vec2 o=h2(i+g);
  vec2 q=g+.5+.36*sin(T*.32+6.2832*o)-f;float d=length(q);
  if(d<a){b=a;a=d;c=q;id=fract(o.x*7.13+o.y*3.71);}else if(d<b)b=d;}
 return vec4(a,b,c);}
vec4 cell(vec2 p,float k,out float rim){float id;vec4 r=vor(p,id);
 float w=1.-smoothstep(0.,.07,r.y-r.x);                       // wall between bubbles
 float rad=max(.2,(r.x+r.y)*.5);float u=clamp(r.x/rad,0.,1.);   // 0 centre -> 1 edge
 vec3 n=normalize(vec3(-r.zw/rad*1.25,sqrt(max(0.,1.-u*u))+.15));
 vec3 l=normalize(vec3(L,.9));float s=pow(max(dot(reflect(-l,n),vec3(0.,0.,1.)),0.),70.);
 float ph=fract(T*.045+id*17.3);float pop=smoothstep(.965,.985,ph)*(1.-smoothstep(.985,1.,ph));   // pops, then re-forms
 float gone=smoothstep(.975,.99,ph)*(1.-smoothstep(.99,1.,ph));
 float th=260.+520.*fract(id*5.1+T*.025)+160.*u;                 // film thickness, nm
 vec3 fc=mix(vec3(1.),film(th),.55);float fr=pow(u,3.);                   // fresnel: colour lives at the rims
 rim=w;float a=(fr*.10*k+s*.85)*(1.-gone)+pop*.45*smoothstep(.6,1.,u);
 vec3 col=(fc*fr*.10*k+vec3(s*.85))*(1.-gone)+vec3(pop*.45*smoothstep(.6,1.,u));
 return vec4(col,a);}
void main(){vec4 m=texture2D(M,v);float f=m.r;if(f<.03)discard;float lit=m.g;
 vec2 asp=vec2(R.x/R.y,1.);vec2 q=v*asp;
 q+=.004*vec2(sin(T*.6+v.y*40.),cos(T*.5+v.x*36.));             // the foam breathes
 float r1,r2;vec4 a=cell(q*78.+vec2(0.,T*.01),.7,r1);vec4 b=cell(q*34.+3.7,1.,r2);
 vec3 col=a.rgb*.55+b.rgb;float al=a.a*.55+b.a;
 float wall=max(r1*.4,r2);al+=wall*.035;
 float g=.35+.65*lit;col*=g;al*=g;
 al=clamp(al,0.,.6)*f;col=min(col,vec3(1.))*f;
 gl_FragColor=vec4(col*.9,al*.9);}`;
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
    let prog;
    try { prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog); }
    catch (e) { cv.remove(); return; }
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { cv.remove(); return; }
    gl.useProgram(prog);
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, "p"); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const uR = gl.getUniformLocation(prog, "R"), uT = gl.getUniformLocation(prog, "T"), uL = gl.getUniformLocation(prog, "L");
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const tex = gl.createTexture();
    // noise texture on unit 1 (cell randomness); the foam mask goes on unit 0
    const noise = new Uint8Array(64 * 64 * 4); for (let i = 0; i < noise.length; i++) noise[i] = (Math.random() * 256) | 0;
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 64, 64, 0, gl.RGBA, gl.UNSIGNED_BYTE, noise);
    [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER].forEach((k) => gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST));
    [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach((k) => gl.texParameteri(gl.TEXTURE_2D, k, gl.REPEAT));
    gl.uniform1i(gl.getUniformLocation(prog, "N"), 1); gl.uniform1i(gl.getUniformLocation(prog, "M"), 0);
    gl.activeTexture(gl.TEXTURE0);
    let ready = false, on = false, raf = 0, last = 0, lx = -0.6, ly = 0.55, tlx = -0.6, tly = 0.55;
    const im = new Image();
    im.onload = () => {
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, im);
      [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach((k) => gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE));
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      ready = true; cv.classList.add("is-on"); run(vis);
    };
    // next to the hero image, wherever it is served from (preview or WordPress theme)
    const hi = $(".cx-person-in img");
    im.src = (hi.currentSrc || hi.src).replace(/hero-bath-\d+\.(webp|avif)/, "hero-bath-foam.webp");
    function size() {
      const r = cv.getBoundingClientRect(), d = Math.min(1.5, devicePixelRatio || 1);
      cv.width = Math.max(1, Math.round(r.width * d)); cv.height = Math.max(1, Math.round(r.height * d));
      gl.viewport(0, 0, cv.width, cv.height);
    }
    function frame(t) {
      raf = on ? requestAnimationFrame(frame) : 0;
      if (t - last < 32) return;                        // ~30 fps is plenty for foam
      last = t;
      if (!fine) {
        const mx = parseFloat(hero.style.getPropertyValue("--mx")) || 0, my = parseFloat(hero.style.getPropertyValue("--my")) || 0;
        tlx = -0.5 + Math.sin(t / 2600) * 0.9 + mx * 1.2; tly = 0.5 + Math.cos(t / 3400) * 0.5 - my * 0.8;
      }
      lx += (tlx - lx) * 0.08; ly += (tly - ly) * 0.08;
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform2f(uR, cv.width, cv.height); gl.uniform1f(uT, (t / 1000) % 600); gl.uniform2f(uL, lx, ly);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    function run(v) { v = v && ready && !document.hidden; if (v === on) return; on = v; if (on && !raf) raf = requestAnimationFrame(frame); }
    // the pointer is the light: glints slide across the foam as it moves
    stage.addEventListener("pointermove", (e) => {
      const r = cv.getBoundingClientRect();
      tlx = ((e.clientX - r.left) / r.width) * 2 - 1; tly = 1 - ((e.clientY - r.top) / r.height) * 2;
      tlx *= 1.4; tly = tly * 1.4 + 0.3;
    });
    stage.addEventListener("pointerleave", () => { tlx = -0.6; tly = 0.55; });
    let vis = true;
    size(); new ResizeObserver(size).observe(cv);
    new IntersectionObserver(([en]) => { vis = en.isIntersecting; run(vis); }).observe(cv);
    document.addEventListener("visibilitychange", () => run(vis));
    cv.addEventListener("webglcontextlost", (e) => { e.preventDefault(); run(false); cv.remove(); });
  })();

  /* ---------------- bubble bath: rising bubbles you can pop (decorative) ---------------- */
  (function fizz() {
    const cv = $("[data-cx-fizz]");
    if (!cv || reduce || !cv.getContext) return;
    const ctx = cv.getContext("2d");
    const WORDS = ["Ship it", "Scale", "Automate", "Soak", "Launch", "+1 idea", "Delegate", "CEO mode"];
    const TONES = ["", "is-blue", "is-gold"];
    const FILM = [[255, 150, 215], [120, 225, 255], [255, 228, 130], [175, 155, 255], [150, 255, 200]];
    let W = 0, H = 0, dpr = 1, bubbles = [], bits = [], on = false, t0 = 0, raf = 0, last = 0, px = -1e4, py = -1e4, wi = 0;
    // the canvas overhangs the image (left -8%, top -30%, 116% x 130%); foam crown sits ~8-30% down the image
    const imgX = (x) => (0.08 + x * 1) / 1.16, imgY = (y) => (0.30 + y * 1) / 1.30;
    function size() {
      const r = cv.getBoundingClientRect();
      dpr = Math.min(2, devicePixelRatio || 1);
      W = r.width; H = r.height;
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    function spawn(initial) {
      const big = Math.random() < 0.18;
      const r = (big ? rand(14, 26) : rand(5, 12)) * Math.max(fine ? 0.65 : 1, Math.min(1.2, W / 620));
      const fx = rand(0.06, 0.94);
      bubbles.push({
        x: imgX(fx) * W, y: initial ? rand(0.05, 0.6) * H : imgY(rand(0.1, 0.26) + Math.abs(fx - 0.5) * 0.22) * H,
        r, vy: -rand(14, 34) * (big ? 0.7 : 1), ph: rand(0, 6.28), amp: rand(6, 18), age: 0,
        life: rand(6, 11), film: FILM[(Math.random() * FILM.length) | 0], film2: FILM[(Math.random() * FILM.length) | 0], spin: rand(-1, 1),
      });
    }
    // Each bubble is a pre-rendered thin-film sprite: reflectance of a ~1.33-index water film for
    // red / green / blue at its thickness, thinner at the top as the film drains, swirled, with
    // Fresnel (colour strongest at the rim, clear in the middle) and a window reflection.
    const film = (d) => [650, 532, 450].map((l) => 0.5 - 0.5 * Math.cos(2 * 6.2832 * 1.33 * d / l));
    const SPR = Array.from({ length: 6 }, (_, k) => {
      const S = 96, c = document.createElement("canvas"); c.width = c.height = S;
      const g = c.getContext("2d"), id = g.createImageData(S, S), D = id.data;
      const sw = rand(2, 5), base = rand(120, 260), span = rand(520, 820), ph = rand(0, 6.28);
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const nx = (x + .5) / S * 2 - 1, ny = (y + .5) / S * 2 - 1, r2 = nx * nx + ny * ny;
        if (r2 > 1) continue;
        const z = Math.sqrt(1 - r2), ang = Math.atan2(ny, nx);
        const d = base + span * Math.pow((ny + 1) / 2, 0.85) + 70 * Math.sin(ang * sw + ph + r2 * 4);
        const [cr, cg, cb] = film(d).map((c) => 0.45 + 0.55 * c);   // soap film is pale, not neon
        const fr = 0.03 + 0.8 * Math.pow(1 - z, 3);
        const edge = Math.min(1, (1 - Math.sqrt(r2)) * S / 2.2);
        const win = Math.exp(-(((nx + .42) / .2) ** 2 + ((ny + .5) / .12) ** 2)) + .5 * Math.exp(-(((nx - .35) / .07) ** 2 + ((ny - .55) / .05) ** 2));
        const a = Math.min(1, fr * 0.95 + 0.05 + win) * edge, i = (y * S + x) * 4;
        D[i] = 255 * Math.min(1, cr * (1 - win) + win); D[i + 1] = 255 * Math.min(1, cg * (1 - win) + win);
        D[i + 2] = 255 * Math.min(1, cb * (1 - win) + win); D[i + 3] = 255 * a;
      }
      g.putImageData(id, 0, 0);
      return c;
    });
    function draw(b, a) {
      const s = b.spr || (b.spr = SPR[(Math.random() * SPR.length) | 0]);
      ctx.save(); ctx.globalAlpha = a; ctx.translate(b.x, b.y);
      ctx.rotate(Math.sin(b.age * .7 * b.spin + b.ph) * .5);          // the film swirls
      const w = 1 + Math.sin(b.age * 5 + b.ph) * .03;                    // and wobbles
      ctx.drawImage(s, -b.r * w, -b.r / w, b.r * 2 * w, b.r * 2 / w);
      ctx.restore();
    }
    function pop(b, word) {
      b.dead = true;
      for (let i = 0; i < 9; i++) {
        const an = (i / 9) * 6.2832 + rand(-.2, .2), sp = rand(60, 150);
        bits.push({ x: b.x + Math.cos(an) * b.r, y: b.y + Math.sin(an) * b.r, vx: Math.cos(an) * sp, vy: Math.sin(an) * sp - 30, age: 0, c: b.film });
      }
      bits.push({ ring: true, x: b.x, y: b.y, r: b.r, age: 0 });
      if (word && (b.r > 9 || b.tap)) {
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
    function frame(t) {
      const dt = Math.min(0.05, (t - (last || t)) / 1000); last = t;
      ctx.clearRect(0, 0, W, H);
      const want = W < 500 ? 16 : 26;
      if (bubbles.length < want && Math.random() < 0.08) spawn(false);
      for (const b of bubbles) {
        b.age += dt;
        b.y += b.vy * dt;
        b.x += Math.sin(b.ph + b.age * 1.6) * b.amp * dt;
        // a gentle pull toward the pointer, a firm pop on contact
        const dx = px - b.x, dy = py - b.y, d = Math.hypot(dx, dy);
        if (d < 140) { b.x += dx / d * 12 * dt; b.y += dy / d * 8 * dt; }
        if (d < b.r + 6) pop(b, true);
        if (b.y < -b.r * 2 || b.age > b.life) b.dead = true;
        const fadeIn = Math.min(1, b.age / .6), fadeOut = Math.min(1, (b.life - b.age) / 1.2), top = Math.min(1, (b.y + b.r) / (H * .18));
        if (!b.dead) draw(b, Math.max(0, Math.min(fadeIn, fadeOut, top)));
        else if (b.age > b.life - .05 && Math.random() < .5) pop(b, false);   // some pop by themselves
      }
      bubbles = bubbles.filter((b) => !b.dead);
      for (const p of bits) {
        p.age += dt;
        if (p.ring) {
          const k = p.age / .35;
          ctx.strokeStyle = `rgba(255,255,255,${(1 - k) * .9})`; ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (1 + k * .8), 0, 6.2832); ctx.stroke();
          if (k >= 1) p.dead = true;
        } else {
          p.vy += 260 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
          const a = 1 - p.age / .55;
          ctx.fillStyle = `rgba(${p.c},${Math.max(0, a)})`;
          ctx.beginPath(); ctx.arc(p.x, p.y, 1.8, 0, 6.2832); ctx.fill();
          if (a <= 0) p.dead = true;
        }
      }
      bits = bits.filter((p) => !p.dead);
      raf = on ? requestAnimationFrame(frame) : 0;
    }
    function run(v) {
      v = v && !document.hidden;
      if (v === on) return;
      on = v; last = 0;
      if (on && !raf) raf = requestAnimationFrame(frame);
    }
    const local = (e) => { const r = cv.getBoundingClientRect(); px = e.clientX - r.left; py = e.clientY - r.top; };
    stage.addEventListener("pointermove", (e) => { if (e.pointerType === "mouse") local(e); });
    stage.addEventListener("pointerleave", () => { px = py = -1e4; });
    // taps and clicks pop the bubble under the finger (and never steal clicks from modules);
    // on touch screens a tap that misses blows a few fresh bubbles from that spot instead
    stage.addEventListener("pointerdown", (e) => {
      if (e.target.closest("button, a")) return;
      const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      let best = null, bd = 1e9;
      for (const b of bubbles) { const d = Math.hypot(b.x - x, b.y - y) - b.r; if (d < bd) { bd = d; best = b; } }
      const reach = e.pointerType === "mouse" ? 28 : 48;
      if (best && bd < reach) { best.tap = true; pop(best, true); return; }
      if (e.pointerType === "mouse") return;
      bits.push({ ring: true, x, y, r: 10, age: 0 });
      for (let i = 0; i < 4; i++) {
        spawn(false);
        const b = bubbles[bubbles.length - 1];
        b.x = x + rand(-18, 18); b.y = y + rand(-10, 10); b.vy = -rand(40, 70); b.r *= rand(1, 1.3);
      }
    });
    size();
    for (let i = 0; i < 10; i++) spawn(true);
    new ResizeObserver(size).observe(cv);
    new IntersectionObserver(([en]) => { vis = en.isIntersecting; run(vis); }).observe(cv);
    let vis = true;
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
