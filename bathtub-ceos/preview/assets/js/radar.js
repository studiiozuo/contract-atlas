/* Bathtub Radar dashboard.
   Reads assets/data/radar.json (last real scan) and assets/data/radar.demo.json (labelled demo).
   Renders exactly what the scan wrote: no client-side "activity", no invented numbers.
   Pipeline stages are kept in localStorage on this device only. */
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const safeUrl = (u) => (typeof u === "string" && /^https:\/\/[^\s"'<>]+$/i.test(u) ? u : null);
  const host = (u) => { try { return new URL(u).host.replace(/^www\./, ""); } catch { return ""; } };
  const money = (n) => n == null ? "—" : n >= 1e9 ? `$${(n / 1e9).toFixed(1)}B` : n >= 1e6 ? `$${(n / 1e6).toFixed(n >= 1e7 || n % 1e6 === 0 ? 0 : 1)}M` : n >= 1e3 ? `$${Math.round(n / 1e3)}K` : `$${Math.round(n)}`;
  const days = (iso) => iso ? Math.max(0, Math.round((Date.now() - new Date(iso.length === 10 ? iso + "T12:00:00" : iso).getTime()) / 864e5)) : null;
  const when = (iso) => { const d = days(iso); return d == null ? "—" : d === 0 ? "today" : d === 1 ? "yesterday" : d < 60 ? `${d} days ago` : new Date(iso + "T12:00:00").toLocaleDateString([], { month: "short", year: "numeric" }); };
  const link = (u, t) => safeUrl(u) ? `<a href="${esc(safeUrl(u))}" target="_blank" rel="noopener noreferrer">${t} ↗</a>` : "";
  const KIND = { "angel-group": "Angel group", vc: "VC", accelerator: "Accelerator", crowdfunding: "Crowdfunding", grant: "Grant", strategic: "Strategic", other: "Other" };
  const STAGES = ["Not started", "Researching", "Shortlisted", "Approved to contact", "Passed"];
  const STATUS = { ok: "Live", empty: "No rows yet", blocked: "Blocked", needs_config: "Needs setup", robots: "Disallowed", error: "Error", demo: "Demo" };
  const CHANNEL = { crowdfunding: "Crowdfunding · Form C", "private raise": "Private raise · Form D", spotted: "Spotted by you" };
  const PL_KEY = "bc.radar.pipeline";
  const pipeline = (() => { try { return JSON.parse(localStorage.getItem(PL_KEY) || "{}"); } catch { return {}; } })();
  const savePl = () => { try { localStorage.setItem(PL_KEY, JSON.stringify(pipeline)); } catch {} };
  const plSelect = (key) => `<label class="mono pl">Pipeline<select class="field" data-pl="${esc(key)}">${STAGES.map((s) => `<option${s === (pipeline[key] || STAGES[0]) ? " selected" : ""}>${s}</option>`).join("")}</select></label>`;
  const bindPl = (root) => $$("[data-pl]", root).forEach((s) => s.addEventListener("change", () => { pipeline[s.dataset.pl] = s.value; savePl(); }));

  let sets = {}, mode = "live", layer = "all", kind = "all", hideSpv = true, fundsAll = false, simSort = "date";
  const valid = (d) => d && d.schema === 2;
  const has = (d) => valid(d) && (d.investors.length + d.funds.length + d.similar.length) > 0;
  const load = (u) => fetch(u, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  Promise.all([load("assets/data/radar.json"), load("assets/data/radar.demo.json")]).then(([live, demo]) => {
    sets = { live: valid(live) ? live : null, demo: valid(demo) ? demo : null };
    mode = has(sets.live) || !sets.demo ? "live" : "demo";
    render();
  });

  $$("[data-radar-mode]").forEach((b) => b.addEventListener("click", () => { mode = b.dataset.radarMode; render(); }));
  $$("[data-radar-layer]").forEach((b) => b.addEventListener("click", () => {
    layer = b.dataset.radarLayer;
    $$("[data-radar-layer]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    $(".radar-scope").dataset.layer = layer;
  }));
  $("[data-hide-spv]")?.addEventListener("change", (e) => { hideSpv = e.target.checked; funds(sets[mode]); scope(sets[mode]); });
  $("[data-funds-more]")?.addEventListener("click", () => { fundsAll = !fundsAll; funds(sets[mode]); });
  $$("[data-sim-sort]").forEach((b) => b.addEventListener("click", () => { simSort = b.dataset.simSort; $$("[data-sim-sort]").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); similar(sets[mode]); }));

  function render() {
    $$("[data-radar-mode]").forEach((b) => { b.setAttribute("aria-pressed", String(b.dataset.radarMode === mode)); b.disabled = !sets[b.dataset.radarMode]; });
    const d = sets[mode];
    const banner = $("[data-radar-banner]");
    if (!d) { $("[data-radar-stamp]").textContent = "No scan file yet. Run npm run radar."; return; }
    $("[data-radar-stamp]").textContent = `${mode === "demo" ? "Demo generated" : "Last scan"} ${new Date(d.generated_at).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}`;
    banner.hidden = false;
    if (mode === "demo") {
      banner.className = "radar-banner is-demo";
      banner.innerHTML = `<b>Demonstration data.</b> Every organisation and filing in this view is fictional (names end in “(demo)”, websites use .example).${has(sets.live) ? ` <button type="button" class="link" data-go-live>Back to the live scan</button>.` : ""}`;
    } else if (!has(d)) {
      banner.className = "radar-banner is-empty";
      banner.innerHTML = `<b>No live records yet.</b> ${d.run.filter((r) => r.status !== "ok").map((r) => `${esc(r.label)}: ${esc(STATUS[r.status] || r.status)}`).join(" · ")}. See <a href="#sources">Sources</a>, or view the <button type="button" class="link" data-go-demo>demo sample</button>.`;
    } else banner.hidden = true;
    $("[data-go-demo]", banner)?.addEventListener("click", () => { mode = "demo"; render(); });
    $("[data-go-live]", banner)?.addEventListener("click", () => { mode = "live"; render(); });
    scope(d); kpis(d); fresh(d); funds(d); investors(d); similar(d); runLog(d); method(d);
  }

  const tagFor = (rec, est) => rec?.demo ? `<span class="rtag is-demo">Demo</span>` : est ? `<span class="rtag is-est">Estimate</span>` : `<span class="rtag is-ver">Filed</span>`;
  const visibleFunds = (d) => d.funds.filter((f) => !(hideSpv && f.spv));

  /* ---------------- scope ---------------- */
  function hash(s) { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967295; }
  function scope(d) {
    if (!d) return;
    const box = $("[data-radar-scope]");
    $("svg", box)?.remove();
    const R = 180, C = 200, PERIOD = 6, MAXB = 24;
    const sectors = { inv: [-150, -30], fund: [90, 210], sim: [-30, 90] };
    const fundDays = d.method.fund_days || 60;
    const blips = [];
    const place = (k, list, closeness) => {
      const [a0, a1] = sectors[k];
      list.slice(0, MAXB).forEach((rec, i, arr) => {
        const t = arr.length === 1 ? 0.5 : i / (arr.length - 1);
        const ang = a0 + 10 + (a1 - a0 - 20) * t + (hash(rec.name) - 0.5) * 5;
        const r = R * (0.12 + 0.82 * (1 - Math.max(0, Math.min(1, closeness(rec)))));
        const rad = (ang * Math.PI) / 180;
        blips.push({ k, x: C + r * Math.sin(rad), y: C - r * Math.cos(rad), ang: (ang + 360) % 360, rec });
      });
    };
    place("inv", d.investors, (r) => r.fit.score / 100);
    place("fund", visibleFunds(d), (r) => 1 - Math.min(fundDays, days(r.filed) ?? fundDays) / fundDays);
    place("sim", [...d.similar].sort((a, b) => b.similarity.score - a.similarity.score), (r) => r.similarity.score / 100);
    const rings = [0.25, 0.5, 0.75, 1].map((f) => `<circle cx="${C}" cy="${C}" r="${R * f}" class="ring"/>`).join("");
    const spokes = [-150, -30, 90].map((a) => { const rad = (a * Math.PI) / 180; return `<line x1="${C}" y1="${C}" x2="${C + R * Math.sin(rad)}" y2="${C - R * Math.cos(rad)}" class="spoke"/>`; }).join("");
    const lab = (txt, a, k) => { const rad = (a * Math.PI) / 180, r = R * 0.8; return `<text x="${C + r * Math.sin(rad)}" y="${C - r * Math.cos(rad)}" class="sector-label k-${k}" text-anchor="middle">${txt}</text>`; };
    box.insertAdjacentHTML("beforeend", `<svg viewBox="0 0 400 400" role="group" aria-label="Radar scope: ${d.investors.length} scored leads, ${visibleFunds(d).length} new venture funds, ${d.similar.length} similar brands">
      ${rings}${spokes}${lab("YOUR LEADS", -90, "inv")}${lab("SIMILAR", 30, "sim")}${lab("NEW FUNDS", 150, "fund")}
      <circle cx="${C}" cy="${C}" r="5" class="core"/>
      ${blips.map((b, i) => `<g class="blip k-${b.k}${b.rec.new ? " is-new" : ""}" data-i="${i}" tabindex="0" role="button" aria-label="${esc(b.rec.name)}" style="--d:${((b.ang / 360) * PERIOD).toFixed(2)}s">
        <circle class="hit" cx="${b.x.toFixed(1)}" cy="${b.y.toFixed(1)}" r="12"/>
        <circle class="ping" cx="${b.x.toFixed(1)}" cy="${b.y.toFixed(1)}" r="6"/>
        <circle class="dot" cx="${b.x.toFixed(1)}" cy="${b.y.toFixed(1)}" r="${b.rec.new ? 6.5 : 5}"/></g>`).join("")}
    </svg>`);
    box.dataset.layer = layer;
    $$(".blip", box).forEach((g) => {
      const pick = () => { $$(".blip.is-on", box).forEach((x) => x.classList.remove("is-on")); g.classList.add("is-on"); detail(blips[+g.dataset.i]); };
      g.addEventListener("click", pick);
      g.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(); } });
    });
    if (!blips.length) { $("[data-radar-detail]").innerHTML = `<p class="mono">Nothing on the scope yet.</p>`; return; }
    const first = blips.find((b) => b.k === "sim") || blips[0];
    $$(".blip", box)[blips.indexOf(first)]?.classList.add("is-on");
    detail(first);
  }
  function detail(b) {
    const el = $("[data-radar-detail]"), r = b.rec;
    if (b.k === "inv") el.innerHTML = `<p class="mono k-inv">Your lead · ${esc(KIND[r.kind] || r.kind)} ${tagFor(r)}</p><h3>${esc(r.name)}</h3>
      <p><b>${r.fit.score}</b>/100 fit <span class="rtag is-est">Estimate</span> · ${esc((r.stages || []).join(", ") || "stage unknown")} · ${money(r.check_min_usd)}–${money(r.check_max_usd)}</p><p class="mono">${link(r.source_url, "Source") || "No source link"} · checked ${when(r.verified_on)}</p>`;
    else if (b.k === "fund") el.innerHTML = `<p class="mono k-fund">New VC fund · Form D ${tagFor(r)}${r.new ? ` <span class="rtag is-new">New</span>` : ""}</p><h3>${esc(r.name)}</h3>
      <p>${r.offering_usd != null ? `Raising <b>${money(r.offering_usd)}</b>` : "Size not stated"}${r.sold_usd ? ` · ${money(r.sold_usd)} closed` : ""}${r.state ? ` · ${esc(r.state)}` : ""}</p><p class="mono">${link(r.source_url, "Filing") || "No filing link"} · filed ${when(r.filed)}</p>`;
    else el.innerHTML = `<p class="mono k-sim">Similar · ${esc(CHANNEL[r.channel] || r.channel)} ${tagFor(r)}${r.new ? ` <span class="rtag is-new">New</span>` : ""}</p><h3>${esc(r.name)}</h3>
      <p><b>${r.similarity.score}</b>/100 similar <span class="rtag is-est">Estimate</span>${r.offering_usd != null ? ` · raising up to ${money(r.offering_usd)}` : ""}</p><p class="mono">${link(r.website, esc(host(r.website)))}${safeUrl(r.website) ? " · " : ""}${r.channel === "spotted" ? "noted" : "filed"} ${when(r.filed)}</p>`;
  }

  /* ---------------- KPIs + new ---------------- */
  function kpis(d) {
    const HF = d.method.high_fit || 80, hi = d.investors.filter((i) => i.fit.score >= HF), best = d.investors[0];
    const vf = d.funds.filter((f) => !f.spv), cap = vf.reduce((s, f) => s + (f.offering_usd || 0), 0);
    const live = d.run.filter((r) => r.status === "ok").length;
    const t = (k) => mode === "demo" ? `<span class="rtag is-demo">Demo</span>` : k === "est" ? `<span class="rtag is-est">Estimate</span>` : `<span class="rtag is-ver">Filed</span>`;
    const tiles = [
      ["New VC funds", vf.length, `${money(cap)} being raised · last ${d.method.fund_days} days`, t("ver")],
      ["Similar brands", d.similar.length, `${d.similar.filter((s) => s.channel === "crowdfunding").length} crowdfunded · ${d.similar.filter((s) => s.channel === "spotted").length} spotted`, t("ver")],
      ["New since last scan", d.new.length, d.new.length ? `${d.new.filter((n) => n.kind === "fund").length} funds · ${d.new.filter((n) => n.kind === "similar").length} brands` : "Counts from the second scan", t("ver")],
      ["Scored leads", d.investors.length, d.investors.length ? `${hi.length} at ${HF}+ fit` : "Add them in investors.csv", t("est")],
      ["Best fit", best ? best.fit.score : "—", best ? esc(best.name) : "No scored leads yet", t("est")],
      ["Live sources", `${live}/${d.run.length}`, d.run.filter((r) => r.status !== "ok").map((r) => esc(STATUS[r.status] || r.status)).join(" · ") || "All live", mode === "demo" ? t() : ""],
    ];
    $("[data-radar-kpis]").innerHTML = tiles.map(([l, v, s, tg]) => `<div class="kpi"><p class="mono">${l} ${tg}</p><p class="kpi-v">${v}</p><p class="kpi-s">${s}</p></div>`).join("");
  }
  function fresh(d) {
    const byId = Object.fromEntries([...d.funds, ...d.similar].map((r) => [r.id, r]));
    let list = d.new.map((n) => byId[n.id]).filter(Boolean), title = "New since last scan";
    if (!list.length) { list = [...d.funds.filter((f) => !f.spv), ...d.similar.filter((s) => s.channel !== "spotted")].sort((a, b) => (b.filed || "").localeCompare(a.filed || "")); title = "Latest filings"; }
    $("[data-radar-changes-title]").textContent = title;
    $("[data-radar-changes-meta]").textContent = d.new.length ? `${d.new.length} new` : list.length ? "nothing new since the last scan" : "";
    $("[data-radar-changes]").innerHTML = list.length ? list.slice(0, 8).map((r) => `<li><span class="chg ${r.kind === "fund" ? "is-fund" : "is-sim"}">${r.kind === "fund" ? "Fund" : "Brand"}</span><span class="chg-t"><b>${esc(r.name)}</b></span><span class="chg-v">${r.offering_usd != null ? money(r.offering_usd) + " · " : ""}${when(r.filed)}</span></li>`).join("")
      : `<li class="empty">Nothing yet. New filings show up here after each scan.</li>`;
  }

  /* ---------------- funds ---------------- */
  function funds(d) {
    if (!d) return;
    const all = visibleFunds(d), list = fundsAll ? all : all.slice(0, 8);
    const spv = d.funds.filter((f) => f.spv).length;
    $("[data-radar-funds-intro]").textContent = `Venture capital funds that filed Form D in the last ${d.method.fund_days} days. A fund raising now is a fund that invests soon. Their focus isn't in the filing, so they're unscored: check each one's site before adding it to your scored list.${spv ? ` ${spv} single-deal SPVs (vehicles for one investment) are ${hideSpv ? "hidden" : "shown"}.` : ""}`;
    const more = $("[data-funds-more]");
    more.hidden = all.length <= 8; more.textContent = fundsAll ? "Show fewer" : `Show all ${all.length}`;
    $("[data-radar-funds]").innerHTML = list.length ? list.map((f) => `<li class="lead fund">
      <div class="lead-main"><p class="mono">${f.spv ? "Single-deal SPV" : "Venture capital fund"} ${tagFor(f)}${f.new ? ` <span class="rtag is-new">New</span>` : ""}</p>
        <h3>${esc(f.name)}</h3>
        <p class="lead-facts">${f.state ? esc(f.state) + " · " : ""}filed ${when(f.filed)} · <span class="rtag is-unscored">Unscored: focus not in filing</span></p></div>
      <div class="lead-fit"><p class="lead-score"><b>${f.offering_usd != null ? money(f.offering_usd) : "—"}</b><span>${f.offering_usd != null ? "target" : "size not stated"}</span></p>
        ${f.offering_usd && f.sold_usd != null ? `<div class="sold-bar" aria-label="${money(f.sold_usd)} of ${money(f.offering_usd)} closed"><i style="width:${Math.min(100, Math.round((f.sold_usd / f.offering_usd) * 100))}%"></i></div><p class="mono fit-legend">${money(f.sold_usd)} closed so far</p>` : ""}</div>
      <div class="lead-act">${plSelect("fund:" + f.name)}<p class="mono">${link(f.source_url, "Form D on EDGAR") || "No filing link"}</p></div></li>`).join("")
      : `<li class="empty">No new venture fund filings in this window.</li>`;
    bindPl($("[data-radar-funds]"));
  }

  /* ---------------- scored leads ---------------- */
  function investors(d) {
    const tg = d.target;
    $("[data-radar-target]").textContent = `Organisations you've checked, scored against your target: a ${money(tg.raise_usd)} ${tg.stages.join(" / ")} round focused on ${tg.focus.join(", ")}.`;
    const kinds = ["all", ...new Set(d.investors.map((i) => i.kind))];
    if (!kinds.includes(kind)) kind = "all";
    $("[data-radar-kinds]").innerHTML = d.investors.length > 1 ? kinds.map((k) => `<button type="button" class="chip" data-kind="${esc(k)}" aria-pressed="${k === kind}">${k === "all" ? "All" : esc(KIND[k] || k)}</button>`).join("") : "";
    $$("[data-kind]").forEach((b) => b.addEventListener("click", () => { kind = b.dataset.kind; investors(d); }));
    const W = d.method.investor_fit;
    const list = d.investors.filter((i) => kind === "all" || i.kind === kind);
    $("[data-radar-investors]").innerHTML = list.length ? list.map((i) => `<li class="lead">
        <div class="lead-main">
          <p class="mono">${esc(KIND[i.kind] || i.kind)} ${tagFor(i)}${i.warm_intro ? ` <span class="rtag is-warm">Warm intro</span>` : ""}</p>
          <h3>${esc(i.name)}</h3>
          <p class="lead-facts">${esc((i.stages || []).join(" · ") || "Stage unknown")} · ${i.check_min_usd != null || i.check_max_usd != null ? `${money(i.check_min_usd)}–${money(i.check_max_usd)} cheques` : "cheque size unknown"} · ${esc((i.geo || []).join(", ") || "any geo")}</p>
          <p class="lead-tags">${(i.focus || []).map((f) => `<span class="${i.fit.matched_focus.includes(f) ? "on" : ""}">${esc(f)}</span>`).join("")}</p>
          ${i.fit.flags.length ? `<p class="lead-flags">${i.fit.flags.map(esc).join(" · ")}</p>` : ""}
        </div>
        <div class="lead-fit">
          <p class="lead-score"><b>${i.fit.score}</b><span>/100 fit</span></p>
          <div class="fitbar" aria-label="Fit breakdown: ${Object.entries(i.fit.parts).map(([k, v]) => `${k} ${v} of ${W[k]}`).join(", ")}">${Object.entries(i.fit.parts).map(([k, v]) => `<i class="seg-${k}" style="--w:${v}%" title="${k}: ${v} of ${W[k]}"></i>`).join("")}</div>
          <p class="mono fit-legend">stage · cheque · focus · geo · intro</p>
        </div>
        <div class="lead-act">${plSelect(i.name)}<p class="mono">${link(i.source_url, "Source") || "No source link"} · checked ${when(i.verified_on)}</p></div></li>`).join("")
      : `<li class="empty">No scored leads yet. When a new fund (above) or any investor looks right, add it with its source to <code>scripts/radar/inputs/investors.csv</code>; the next scan scores it for fit.</li>`;
    bindPl($("[data-radar-investors]"));
  }

  /* ---------------- similar services feed ---------------- */
  function similar(d) {
    if (!d) return;
    const list = [...d.similar].sort(simSort === "score" ? (a, b) => b.similarity.score - a.similarity.score : (a, b) => (b.filed || "").localeCompare(a.filed || ""));
    $("[data-radar-similar]").innerHTML = list.length ? list.map((s) => {
      const facts = [
        s.minimum_usd != null && s.offering_usd != null && s.minimum_usd !== s.offering_usd ? `Raising ${money(s.minimum_usd)}–${money(s.offering_usd)}` : s.offering_usd != null ? `Raising up to ${money(s.offering_usd)}` : null,
        s.portal ? `via ${esc(s.portal)}` : null,
        s.revenue_usd != null ? `Revenue last FY ${money(s.revenue_usd)}` : null,
        s.employees != null ? `${Math.round(s.employees)} staff` : null,
        s.location ? esc(s.location) : s.state ? esc(s.state) : null,
      ].filter(Boolean);
      return `<li class="feed-item${s.new ? " is-new" : ""}">
        <time class="feed-when mono" datetime="${esc(s.filed || "")}">${when(s.filed)}</time>
        <div class="feed-body">
          <p class="mono">${esc(CHANNEL[s.channel] || s.channel)} ${tagFor(s)}${s.new ? ` <span class="rtag is-new">New</span>` : ""}</p>
          <h3>${esc(s.name)}</h3>
          ${s.what ? `<p class="feed-what">${esc(s.what)}</p>` : ""}
          ${facts.length ? `<p class="feed-facts">${facts.join(" · ")}</p>` : ""}
          <p class="lead-tags">${(s.similarity.matched || []).map((m) => `<span class="on">${esc(m)}</span>`).join("")}</p>
          <p class="mono feed-links">${[link(s.website, esc(host(s.website)) || "Website"), s.source !== "manual" ? link(s.source_url, s.channel === "crowdfunding" ? "Filings on EDGAR" : "Filing") : ""].filter(Boolean).join(" · ") || "No links"}</p>
        </div>
        <div class="feed-score"><b>${s.similarity.score}</b><span>similar</span><span class="rtag is-est">Estimate</span></div>
      </li>`;
    }).join("") : `<li class="empty">No similar brands yet. Full-text search of SEC crowdfunding filings fills this in once its source is live; add any you spot to <code>scripts/radar/inputs/similar.csv</code>.</li>`;
  }

  /* ---------------- run log + method ---------------- */
  function runLog(d) {
    $("[data-radar-run]").innerHTML = d.run.map((r) => `<li class="run is-${esc(r.status)}">
      <div class="run-h"><b>${esc(r.label)}</b><span class="run-s">${esc(STATUS[r.status] || r.status)}</span></div>
      <p>${esc(r.message)}</p>${r.how_to ? `<p class="run-how"><b>To switch on:</b> ${esc(r.how_to)}</p>` : ""}
      <p class="mono text-muted">${r.count} records · ${(r.duration_ms / 1000).toFixed(1)} s · ${new Date(r.started_at).toLocaleString([], { dateStyle: "short", timeStyle: "short" })}</p></li>`).join("");
  }
  function method(d) {
    const W = d.method.investor_fit, S = d.method.similar;
    $("[data-radar-method]").innerHTML = `<p class="mono text-muted mb-2">Investor fit (your leads) · 100 points <span class="rtag is-est">Estimate</span></p>
      <ul class="meth">${Object.entries({ stage: "Invests at your stage", cheque: "Cheque covers 10–25% of your round", focus: `Focus match (core tags ${(d.method.core_focus || []).map(esc).join(", ")} count double)`, geo: "Geography", intro: "You have a warm intro" }).map(([k, t]) => `<li><span class="seg-${k}"></span>${t}<b>${W[k]}</b></li>`).join("")}</ul>
      <p class="mono text-muted mt-4 mb-2">Similar brands · up to 100 points <span class="rtag is-est">Estimate</span></p>
      <ul class="meth"><li><span class="seg-sim"></span>Filings mention a core phrase (streetwear, apparel brand…)<b>${S.core}</b></li><li><span class="seg-sim"></span>Each further core phrase<b>+${S.extra_core}</b></li><li><span class="seg-sim2"></span>Each adjacent phrase (founders, AI…)<b>+${S.adjacent}</b></li></ul>
      <p class="text-soft mt-4 text-[16px]">${esc(d.method.note)} New venture funds are deliberately unscored: a Form D doesn't say what a fund invests in.</p>`;
  }
})();
