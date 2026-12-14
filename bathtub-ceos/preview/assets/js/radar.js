/* Bathtub Radar dashboard.
   Reads assets/data/radar.json (last real scan) and assets/data/radar.demo.json (labelled demo).
   Renders exactly what the scan wrote: no client-side "activity", no invented numbers.
   Pipeline stages are kept in localStorage on this device only. */
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const safeUrl = (u) => (typeof u === "string" && /^https:\/\//i.test(u) ? u : null);
  const money = (n) => n == null ? "—" : n >= 1e6 ? `$${(n / 1e6).toFixed(n % 1e6 ? 1 : 0)}M` : n >= 1e3 ? `$${Math.round(n / 1e3)}K` : `$${(+n).toFixed(n % 1 ? 2 : 0)}`;
  const days = (iso) => iso ? Math.max(0, Math.round((Date.now() - new Date(iso + (iso.length === 10 ? "T12:00:00" : "")).getTime()) / 864e5)) : null;
  const when = (iso) => { const d = days(iso); return d == null ? "—" : d === 0 ? "today" : d === 1 ? "yesterday" : `${d} days ago`; };
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const KIND = { "angel-group": "Angel group", vc: "VC", accelerator: "Accelerator", crowdfunding: "Crowdfunding", grant: "Grant", strategic: "Strategic", other: "Other" };
  const STAGES = ["Not started", "Researching", "Shortlisted", "Approved to contact", "Passed"];
  const STATUS = { ok: "Live", empty: "No rows yet", blocked: "Blocked", needs_config: "Needs setup", robots: "Disallowed", error: "Error", demo: "Demo" };
  const PL_KEY = "bc.radar.pipeline";
  const pipeline = (() => { try { return JSON.parse(localStorage.getItem(PL_KEY) || "{}"); } catch { return {}; } })();
  const savePl = () => { try { localStorage.setItem(PL_KEY, JSON.stringify(pipeline)); } catch {} };

  let sets = {}, mode = "live", layer = "all", kind = "all";
  const has = (d) => d && (d.investors.length + d.signals.length + d.competitors.length) > 0;
  const D = () => sets[mode];

  const load = (u) => fetch(u, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  Promise.all([load("assets/data/radar.json"), load("assets/data/radar.demo.json")]).then(([live, demo]) => {
    sets = { live, demo };
    mode = has(live) || !demo ? "live" : "demo";
    render();
  });

  $$("[data-radar-mode]").forEach((b) => b.addEventListener("click", () => { mode = b.dataset.radarMode; render(); }));
  $$("[data-radar-layer]").forEach((b) => b.addEventListener("click", () => {
    layer = b.dataset.radarLayer;
    $$("[data-radar-layer]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    $(".radar-scope").dataset.layer = layer;
  }));

  function render() {
    $$("[data-radar-mode]").forEach((b) => { b.setAttribute("aria-pressed", String(b.dataset.radarMode === mode)); b.disabled = !sets[b.dataset.radarMode]; });
    const d = D();
    const banner = $("[data-radar-banner]");
    if (!d) { $("[data-radar-stamp]").textContent = "No scan file yet. Run npm run radar."; return; }
    $("[data-radar-stamp]").textContent = `${mode === "demo" ? "Demo generated" : "Last scan"} ${new Date(d.generated_at).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}`;
    banner.hidden = false;
    if (mode === "demo") {
      banner.className = "radar-banner is-demo";
      banner.innerHTML = `<b>Demonstration data.</b> Every organisation, filing and price in this view is fictional (names end in “(demo)”, domains use .example). It shows how the radar reads once real sources are on. ${has(sets.live) ? "" : "Your live scan has no records yet: see <a href=\"#sources\">Sources</a>."}`;
    } else if (!has(d)) {
      banner.className = "radar-banner is-empty";
      banner.innerHTML = `<b>No live records yet.</b> The last scan ran, but no source returned data: ${d.run.filter((r) => r.status !== "ok").map((r) => `${esc(r.label)} (${esc(STATUS[r.status] || r.status)})`).join(", ")}. See <a href="#sources">Sources</a> for how to switch each on, or view the <button type="button" class="link" data-go-demo>demo sample</button>.`;
      $("[data-go-demo]", banner)?.addEventListener("click", () => { mode = "demo"; render(); });
    } else banner.hidden = true;
    scope(d); kpis(d); changes(d); investors(d); signals(d); bands(d); brandCards(d); runLog(d); method(d);
  }

  const tagFor = (rec, est) => rec?.demo ? `<span class="rtag is-demo">Demo</span>` : est ? `<span class="rtag is-est">Estimate</span>` : `<span class="rtag is-ver">Verified</span>`;

  /* ---------------- scope ---------------- */
  function hash(s) { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967295; }
  function scope(d) {
    const host = $("[data-radar-scope]");
    $("svg", host)?.remove();
    const R = 180, C = 200, PERIOD = 6;
    const sectors = { inv: [-150, -30], comp: [-30, 90], sig: [90, 210] };
    const blips = [];
    const place = (k, list, closeness, label, data) => {
      const [a0, a1] = sectors[k];
      list.forEach((rec, i) => {
        const t = (i + 0.5) / list.length;
        const ang = a0 + 8 + (a1 - a0 - 16) * (list.length === 1 ? 0.5 : t) + (hash(label(rec)) - 0.5) * 6;
        const r = R * (0.1 + 0.85 * (1 - Math.max(0, Math.min(1, closeness(rec)))));
        const rad = (ang * Math.PI) / 180;
        blips.push({ k, x: C + r * Math.sin(rad), y: C - r * Math.cos(rad), ang: (ang + 360) % 360, label: label(rec), rec, data });
      });
    };
    place("inv", d.investors, (r) => r.fit.score / 100, (r) => r.name, "inv");
    place("sig", d.signals, (r) => 1 - Math.min(30, days(r.filed) ?? 30) / 30, (r) => r.company, "sig");
    place("comp", d.competitors, (r) => r.overlap.score / 100, (r) => r.brand, "comp");
    const rings = [0.25, 0.5, 0.75, 1].map((f) => `<circle cx="${C}" cy="${C}" r="${R * f}" class="ring"/>`).join("");
    const spokes = [-150, -30, 90].map((a) => { const rad = (a * Math.PI) / 180; return `<line x1="${C}" y1="${C}" x2="${C + R * Math.sin(rad)}" y2="${C - R * Math.cos(rad)}" class="spoke"/>`; }).join("");
    const lab = (txt, a, k) => { const rad = (a * Math.PI) / 180, r = R + 2; return `<text x="${C + r * 0.78 * Math.sin(rad)}" y="${C - r * 0.78 * Math.cos(rad)}" class="sector-label k-${k}" text-anchor="middle">${txt}</text>`; };
    const svg = `<svg viewBox="0 0 400 400" role="group" aria-label="Radar scope: ${d.investors.length} investor leads, ${d.signals.length} funding filings, ${d.competitors.length} competitors">
      ${rings}${spokes}
      ${lab("INVESTORS", -90, "inv")}${lab("COMPETITORS", 30, "comp")}${lab("RAISES", 150, "sig")}
      <circle cx="${C}" cy="${C}" r="5" class="core"/>
      ${blips.map((b, i) => `<g class="blip k-${b.k}" data-i="${i}" tabindex="0" role="button" aria-label="${esc(b.label)}" style="--d:${((b.ang / 360) * PERIOD).toFixed(2)}s">
        <circle class="hit" cx="${b.x.toFixed(1)}" cy="${b.y.toFixed(1)}" r="13"/>
        <circle class="ping" cx="${b.x.toFixed(1)}" cy="${b.y.toFixed(1)}" r="6"/>
        <circle class="dot" cx="${b.x.toFixed(1)}" cy="${b.y.toFixed(1)}" r="${b.k === "inv" && b.rec.fit.score >= (d.method.high_fit || 80) ? 6.5 : 5}"/></g>`).join("")}
    </svg>`;
    host.insertAdjacentHTML("beforeend", svg);
    host.dataset.layer = layer;
    $$(".blip", host).forEach((g) => {
      const pick = () => { $$(".blip.is-on", host).forEach((x) => x.classList.remove("is-on")); g.classList.add("is-on"); detail(blips[+g.dataset.i]); };
      g.addEventListener("click", pick);
      g.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(); } });
    });
    if (!blips.length) $("[data-radar-detail]").innerHTML = `<p class="mono">Nothing on the scope yet. Add sources or switch to the demo sample.</p>`;
    else { const best = blips.reduce((a, b) => (b.k === "inv" && (!a || b.rec.fit.score > a.rec.fit.score) ? b : a), null) || blips[0]; $$(".blip", host)[blips.indexOf(best)]?.classList.add("is-on"); detail(best); }
  }
  function detail(b) {
    const el = $("[data-radar-detail]"), r = b.rec;
    const link = (u, t = "Source") => safeUrl(u) ? `<a href="${esc(safeUrl(u))}" target="_blank" rel="noopener noreferrer">${t} ↗</a>` : `<span>No source link</span>`;
    if (b.k === "inv") el.innerHTML = `<p class="mono k-inv">Investor lead · ${esc(KIND[r.kind] || r.kind)} ${tagFor(r)}</p><h3>${esc(r.name)}</h3>
      <p><b>${r.fit.score}</b>/100 fit <span class="rtag is-est">Estimate</span> · ${esc((r.stages || []).join(", ") || "stage unknown")} · ${money(r.check_min_usd)}–${money(r.check_max_usd)}</p><p class="mono">${link(r.source_url)} · checked ${when(r.verified_on)}</p>`;
    else if (b.k === "sig") el.innerHTML = `<p class="mono k-sig">Form ${esc(r.form)} · ${r.kind === "crowdfunding" ? "crowdfunding" : "private raise"} ${tagFor(r)}</p><h3>${esc(r.company)}</h3>
      <p>${r.offering_usd != null ? `Offering <b>${money(r.offering_usd)}</b>` : "Offering not stated"}${r.sold_usd != null ? ` · sold ${money(r.sold_usd)}` : ""}${r.state ? ` · ${esc(r.state)}` : ""}</p><p class="mono">${link(r.source_url, "Filing")} · filed ${when(r.filed)}</p>`;
    else el.innerHTML = `<p class="mono k-comp">Competitor ${tagFor(r)}</p><h3>${esc(r.brand)}</h3>
      <p><b>${r.overlap.score}</b>/100 overlap <span class="rtag is-est">Estimate</span> · ${r.skus} products · ${Math.round(r.on_sale_share * 100)}% on sale · ${r.new_30d} new in 30 days</p><p class="mono">${r.domain ? esc(r.domain) : "manual entries"} · captured ${when(r.captured_on)}</p>`;
  }

  /* ---------------- KPIs ---------------- */
  function kpis(d) {
    const HF = d.method.high_fit || 80, hi = d.investors.filter((i) => i.fit.score >= HF);
    const best = d.investors[0];
    const tee = d.market.bands.tee || {};
    const moves = d.changes.filter((c) => c.type === "price").length, fresh = d.changes.filter((c) => c.type === "new").length;
    const demo = mode === "demo";
    const t = (k) => demo ? `<span class="rtag is-demo">Demo</span>` : k === "est" ? `<span class="rtag is-est">Estimate</span>` : `<span class="rtag is-ver">Verified</span>`;
    const tiles = [
      ["Investor leads", d.investors.length, `${hi.length} at ${HF}+ fit`, t("ver")],
      ["Best fit", best ? best.fit.score : "—", best ? esc(best.name) : "No leads yet", t("est")],
      ["Funding filings", d.signals.length, `${d.signals.filter((s) => s.form?.startsWith("C")).length} crowdfunding · ${d.signals.filter((s) => s.form?.startsWith("D")).length} private`, t("ver")],
      ["Competitors", d.competitors.length, `${d.products.length} products tracked`, t("ver")],
      ["Your tee vs market", tee.median != null ? `${tee.ours - tee.median >= 0 ? "+" : "−"}$${Math.abs(tee.ours - tee.median).toFixed(0)}` : "—", tee.median != null ? `vs $${tee.median.toFixed(0)} median · ${tee.ours_percentile}th percentile` : "Needs competitor prices", t("ver")],
      ["Changes", d.changes.length, d.changes.length ? `${moves} price moves · ${fresh} new` : "Needs two scans", t("ver")],
    ];
    $("[data-radar-kpis]").innerHTML = tiles.map(([l, v, s, tg]) => `<div class="kpi"><p class="mono">${l} ${tg}</p><p class="kpi-v">${v}</p><p class="kpi-s">${s}</p></div>`).join("");
  }

  /* ---------------- changes ---------------- */
  function changes(d) {
    const ICON = { new: ["New", "is-new"], price: ["Price", "is-price"], sale_on: ["Sale", "is-sale"], sale_off: ["Sale over", "is-gone"], gone: ["Removed", "is-gone"] };
    $("[data-radar-changes-meta]").textContent = d.changes.length ? `${d.changes.length} since the previous scan` : "";
    const list = [...d.changes].sort((a, b) => (a.type === "price" ? -1 : 0) - (b.type === "price" ? -1 : 0)).slice(0, 8);
    $("[data-radar-changes]").innerHTML = list.length ? list.map((c) => {
      const [lab, cls] = ICON[c.type];
      const what = c.type === "price" ? `${money(c.from)} → <b>${money(c.to)}</b>` : money(c.price);
      return `<li><span class="chg ${cls}">${lab}</span><span class="chg-t"><b>${esc(c.brand)}</b> · ${esc(c.product)}</span><span class="chg-v">${what}</span></li>`;
    }).join("") : `<li class="empty">Changes appear from the second scan onward: the radar compares each scan with the one before.</li>`;
  }

  /* ---------------- investors ---------------- */
  function investors(d) {
    const tg = d.target;
    $("[data-radar-target]").textContent = `Scored against your target: a ${money(tg.raise_usd)} ${tg.stages.join(" / ")} round, focused on ${tg.focus.join(", ")}. Change it in scripts/radar/config.json.`;
    const kinds = ["all", ...new Set(d.investors.map((i) => i.kind))];
    if (!kinds.includes(kind)) kind = "all";
    $("[data-radar-kinds]").innerHTML = d.investors.length ? kinds.map((k) => `<button type="button" class="chip" data-kind="${esc(k)}" aria-pressed="${k === kind}">${k === "all" ? "All" : esc(KIND[k] || k)}</button>`).join("") : "";
    $$("[data-kind]").forEach((b) => b.addEventListener("click", () => { kind = b.dataset.kind; investors(d); }));
    const list = d.investors.filter((i) => kind === "all" || i.kind === kind);
    const W = d.method.investor_fit;
    $("[data-radar-investors]").innerHTML = list.length ? list.map((i) => {
      const parts = Object.entries(i.fit.parts).map(([k, v]) => `<i class="seg-${k}" style="--w:${v}%" title="${k}: ${v} of ${W[k]}"></i>`).join("");
      const st = pipeline[i.name] || STAGES[0];
      const src = safeUrl(i.source_url);
      return `<li class="lead">
        <div class="lead-main">
          <p class="mono">${esc(KIND[i.kind] || i.kind)} ${tagFor(i)}${i.warm_intro ? ` <span class="rtag is-warm">Warm intro</span>` : ""}</p>
          <h3>${esc(i.name)}</h3>
          <p class="lead-facts">${esc((i.stages || []).join(" · ") || "Stage unknown")} · ${i.check_min_usd != null || i.check_max_usd != null ? `${money(i.check_min_usd)}–${money(i.check_max_usd)} cheques` : "cheque size unknown"} · ${esc((i.geo || []).join(", ") || "any geo")}</p>
          <p class="lead-tags">${(i.focus || []).map((f) => `<span class="${i.fit.matched_focus.includes(f) ? "on" : ""}">${esc(f)}</span>`).join("")}</p>
          ${i.fit.flags.length ? `<p class="lead-flags">${i.fit.flags.map(esc).join(" · ")}</p>` : ""}
        </div>
        <div class="lead-fit">
          <p class="lead-score"><b>${i.fit.score}</b><span>/100 fit</span></p>
          <div class="fitbar" aria-label="Fit breakdown: ${Object.entries(i.fit.parts).map(([k, v]) => `${k} ${v} of ${W[k]}`).join(", ")}">${parts}</div>
          <p class="mono fit-legend">stage · cheque · focus · geo · intro</p>
        </div>
        <div class="lead-act">
          <label class="mono">Pipeline<select class="field" data-pl="${esc(i.name)}">${STAGES.map((s) => `<option${s === st ? " selected" : ""}>${s}</option>`).join("")}</select></label>
          <p class="mono">${src ? `<a href="${esc(src)}" target="_blank" rel="noopener noreferrer">Source ↗</a>` : "No source link"} · checked ${when(i.verified_on)}</p>
        </div></li>`;
    }).join("") : `<li class="empty">No investor leads yet. Add organisations you've checked to <code>scripts/radar/inputs/investors.csv</code>; the radar scores them on the next scan. Allowing SEC access adds funding filings automatically.</li>`;
    $$("[data-pl]").forEach((s) => s.addEventListener("change", () => { pipeline[s.dataset.pl] = s.value; savePl(); }));
  }

  /* ---------------- signals ---------------- */
  function signals(d) {
    $("[data-radar-signals]").innerHTML = d.signals.length ? d.signals.map((s) => {
      const src = safeUrl(s.source_url);
      const pct = s.offering_usd && s.sold_usd != null ? Math.min(100, Math.round((s.sold_usd / s.offering_usd) * 100)) : null;
      return `<article class="sig">
        <p class="mono"><span class="sig-form ${s.kind === "crowdfunding" ? "is-c" : ""}">Form ${esc(s.form)}</span> ${s.kind === "crowdfunding" ? "Crowdfunding" : "Private raise"} ${tagFor(s)}</p>
        <h3>${esc(s.company)}</h3>
        <p class="sig-amt">${s.offering_usd != null ? money(s.offering_usd) : "Amount not stated"}<span>${s.offering_usd != null ? " offered" : ""}</span></p>
        ${pct != null ? `<div class="sig-bar"><i style="width:${pct}%"></i></div><p class="mono">${money(s.sold_usd)} sold · ${pct}%</p>` : ""}
        <p class="mono sig-meta">${[s.state, s.industry, s.intermediary].filter(Boolean).map(esc).join(" · ")}${s.state || s.industry ? " · " : ""}filed ${when(s.filed)}</p>
        <p class="mono">${src ? `<a href="${esc(src)}" target="_blank" rel="noopener noreferrer">Filing on EDGAR ↗</a>` : "No filing link"}</p>
      </article>`;
    }).join("") : `<p class="empty">No filings yet. This source reads SEC EDGAR's latest Form D and Form C filings and needs network access to www.sec.gov plus a declared contact (RADAR_CONTACT). Its current status is under <a href="#sources">Sources</a>.</p>`;
  }

  /* ---------------- price bands ---------------- */
  function bands(d) {
    const NAMES = { tee: "Tees", hoodie: "Hoodies", cap: "Caps", robe: "Robes" };
    const rows = Object.entries(d.market.bands).filter(([, b]) => b.count || b.ours != null);
    const brandsList = [...new Set(d.products.map((p) => p.brand))];
    $("[data-radar-bands]").innerHTML = rows.map(([cat, b]) => {
      if (!b.count) return `<div class="band"><p class="band-l">${NAMES[cat]}</p><div class="band-empty mono">No competitor prices yet · yours ${money(b.ours)}</div></div>`;
      const lo = Math.min(b.min, b.ours ?? b.min) * 0.92, hi = Math.max(b.max, b.ours ?? b.max) * 1.06;
      const x = (v) => (((v - lo) / (hi - lo)) * 100).toFixed(2);
      const dots = b.points.map((p) => `<i class="pt" style="left:${x(p.price)}%;top:${(18 + hash(p.brand + p.price) * 64).toFixed(0)}%;--h:${(brandsList.indexOf(p.brand) * 47) % 360}" title="${esc(p.brand)} ${money(p.price)}"></i>`).join("");
      return `<div class="band">
        <p class="band-l">${NAMES[cat]}<span class="mono">${b.count} products</span></p>
        <div class="band-track" role="img" aria-label="${NAMES[cat]}: market ${money(b.min)} to ${money(b.max)}, median ${money(b.median)}; yours ${money(b.ours)}, ${b.ours_percentile}th percentile">
          <span class="iqr" style="left:${x(b.p25)}%;width:${(x(b.p75) - x(b.p25)).toFixed(2)}%"></span>
          <span class="med" style="left:${x(b.median)}%"><em>${money(b.median)} median</em></span>
          ${dots}
          ${b.ours != null ? `<span class="ours" style="left:${x(b.ours)}%"><em>You ${money(b.ours)}</em></span>` : ""}
        </div>
        <p class="band-r mono">${b.ours == null ? "" : b.ours_percentile === 0 ? "Below all" : b.ours_percentile === 100 ? "Above all" : `${b.ours_percentile}th pct`}</p>
      </div>`;
    }).join("") + `<p class="mono text-muted band-note">${esc(d.market.note)} Your prices are draft prices: changing them needs founder approval.</p>`;
  }

  /* ---------------- brand cards ---------------- */
  function brandCards(d) {
    $("[data-radar-brands]").innerHTML = d.competitors.length ? d.competitors.map((c) => `
      <article class="brand-card surface">
        <div class="bc-head"><div><p class="mono">${c.domain ? esc(c.domain) : "manual entries"} ${tagFor(c)}</p><h3>${esc(c.brand)}</h3></div>
          <div class="ovl" style="--v:${c.overlap.score}"><b>${c.overlap.score}</b><span>overlap</span></div></div>
        <dl class="bc-stats"><div><dt>Products</dt><dd>${c.skus}</dd></div><div><dt>On sale</dt><dd>${Math.round(c.on_sale_share * 100)}%</dd></div><div><dt>In stock</dt><dd>${c.in_stock_share == null ? "—" : Math.round(c.in_stock_share * 100) + "%"}</dd></div><div><dt>New · 30d</dt><dd>${c.new_30d}</dd></div></dl>
        <ul class="bc-cats">${Object.entries(c.categories).map(([k, v]) => `<li><span>${esc(k)}</span><b>${money(v.median)}</b>${v.ours != null ? `<em class="${v.median > v.ours ? "up" : "down"}">you ${money(v.ours)}</em>` : `<em>not in Drop 001</em>`}</li>`).join("")}</ul>
      </article>`).join("") : `<p class="empty">No competitors yet. List their store domains in <code>scripts/radar/config.json</code> (public Shopify catalogs are read automatically) or add products you checked to <code>scripts/radar/inputs/competitors.csv</code>.</p>`;
  }

  /* ---------------- run log + method ---------------- */
  function runLog(d) {
    $("[data-radar-run]").innerHTML = d.run.map((r) => `<li class="run is-${esc(r.status)}">
      <div class="run-h"><b>${esc(r.label)}</b><span class="run-s">${esc(STATUS[r.status] || r.status)}</span></div>
      <p>${esc(r.message)}</p>${r.how_to ? `<p class="run-how"><b>To switch on:</b> ${esc(r.how_to)}</p>` : ""}
      <p class="mono text-muted">${r.count} records · ${r.duration_ms} ms · ${new Date(r.started_at).toLocaleString([], { dateStyle: "short", timeStyle: "short" })}</p></li>`).join("");
  }
  function method(d) {
    const W = d.method.investor_fit;
    $("[data-radar-method]").innerHTML = `<p class="mono text-muted mb-2">Investor fit · 100 points <span class="rtag is-est">Estimate</span></p>
      <ul class="meth">${Object.entries({ stage: "Invests at your stage", cheque: "Cheque covers 10–25% of your round", focus: `Focus match (core tags ${(d.method.core_focus || []).join(", ")} count double)`, geo: "Geography", intro: "You have a warm intro" }).map(([k, t]) => `<li><span class="seg-${k}"></span>${t}<b>${W[k]}</b></li>`).join("")}</ul>
      <p class="mono text-muted mt-4 mb-2">Competitor overlap · 100 points <span class="rtag is-est">Estimate</span></p>
      <ul class="meth"><li><span class="seg-comp"></span>Sells the same categories<b>50</b></li><li><span class="seg-comp2"></span>Prices close to yours<b>50</b></li></ul>
      <p class="text-soft mt-4 text-[15px]">${esc(d.method.note)} Leads checked more than ${d.method.stale_days} days ago are flagged to re-verify.</p>`;
  }
  if (reduce) document.documentElement.classList.add("radar-still");
})();
