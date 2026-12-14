// Studio Command Center — no build step, no inline handlers (strict CSP).
const $root = document.getElementById("root");
const S = { me: null, meta: null, view: "overview", cache: {}, timer: null };

// ─── Utilities ─────────────────────────────────────────────────────────────
const e = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const usd = (n, d = 0) => (n == null ? "—" : (Number(n) < 0 ? "−$" : "$") + Math.abs(Number(n)).toLocaleString(undefined, { minimumFractionDigits: d, maximumFractionDigits: d }));
const ago = (iso) => {
  if (!iso) return "—";
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return "just now";
  if (s < 3600) return Math.floor(s / 60) + "m ago";
  if (s < 86400) return Math.floor(s / 3600) + "h ago";
  return new Date(iso).toLocaleDateString();
};
const founder = () => S.me?.role === "founder";

async function api(method, path, body, isForm) {
  const opt = { method, headers: {}, credentials: "same-origin" };
  if (body !== undefined) {
    if (isForm) opt.body = body;
    else { opt.headers["Content-Type"] = "application/json"; opt.body = JSON.stringify(body); }
  }
  const r = await fetch(path, opt);
  const data = await r.json().catch(() => ({}));
  if (r.status === 401 && !path.startsWith("/api/auth")) { S.me = null; renderLogin(); throw new Error("Signed out"); }
  if (!r.ok) throw new Error(data.error || data.detail || `Request failed (${r.status})`);
  return data;
}

function toast(msg, err = false) {
  const t = document.createElement("div");
  t.className = "toast" + (err ? " err" : "");
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), err ? 7000 : 3500);
}

async function run(fn, okMsg) {
  try { const r = await fn(); if (okMsg) toast(okMsg); return r; }
  catch (err) { toast(err.message, true); return null; }
}

const pill = (text, cls = "") => `<span class="pill ${cls}">${e(text)}</span>`;
const scoreBar = (s) => {
  if (s == null) return `<span class="muted small">unscored</span>`;
  const c = s >= 75 ? "var(--ok)" : s >= 60 ? "var(--accent-2)" : s >= 40 ? "var(--warn)" : "var(--bad)";
  return `<div class="score"><b class="mono">${s}</b><div class="track"><span style="width:${s}%;background:${c}"></span></div></div>`;
};
const statusPill = (s) => pill(s.replaceAll("_", " "), { succeeded: "ok", sent: "ok", approved: "ok", paid: "ok", running: "info",
  pending: "warn", pending_approval: "warn", awaiting_approval: "warn", failed: "bad", rejected: "bad", suppressed: "bad", automated: "ok", manual: "warn" }[s] || "");

// ─── Shell ─────────────────────────────────────────────────────────────────
const NAV = [
  ["Operate", [["overview", "Executive Overview"], ["approvals", "Approvals"], ["agents", "Agent Activity"]]],
  ["Sell", [["leads", "Lead Intelligence"], ["pipeline", "Sales Pipeline"], ["outreach", "Outreach"], ["sales", "Inquiries & Proposals"]]],
  ["Produce", [["production", "Animation Production"]]],
  ["Money", [["finance", "Financial Center"], ["catalog", "Packages & Pricing"]]],
  ["Configure", [["settings", "Settings"], ["integrations", "Integrations"]]],
];

function shell(content, pending = 0) {
  const k = S.cache.kpis;
  const meter = k ? `<div class="meter small"><div class="row"><span class="muted">Operating budget</span><span class="spacer"></span>
    <b>${usd(k.operating_spent, 2)}</b><span class="muted">/ ${usd(k.operating_budget)}</span></div>
    <div class="bar"><span style="width:${Math.min(100, (k.operating_spent / Math.max(1, k.operating_budget)) * 100)}%"></span></div></div>` : "";
  $root.innerHTML = `<div class="app"><aside class="side"><div class="brand"><div class="logo"></div><div>${e(S.me.studio_name)}<div class="muted small">Command Center</div></div></div>
    <nav class="nav">${NAV.map(([g, items]) => `<div class="group">${g}</div>` + items.map(([id, label]) =>
      `<a href="#${id}" class="${S.view === id ? "active" : ""}">${label}${id === "approvals" && pending ? `<span class="badge">${pending}</span>` : ""}</a>`).join("")).join("")}</nav>
    <div class="group muted small" style="padding:20px 10px 0">Signed in as ${e(S.me.role)} · <a href="#" data-action="logout">Sign out</a></div></aside>
    <main class="main"><div class="topbar"><div id="title"></div>${meter}</div><div id="view">${content}</div></main></div>`;
}

function setTitle(title, sub = "") {
  const el = document.getElementById("title");
  if (el) el.innerHTML = `<h1>${e(title)}</h1>${sub ? `<div class="muted">${sub}</div>` : ""}`;
}

function renderLogin() {
  clearInterval(S.timer);
  $root.innerHTML = `<div class="login card"><h1>Command Center</h1><p class="muted">Founder or assistant sign-in.</p>
    <form id="login"><label>Password</label><input type="password" name="password" autocomplete="current-password" style="width:100%" required>
    <div class="row" style="margin-top:12px"><button class="btn primary">Sign in</button></div></form></div>`;
  document.getElementById("login").addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const ok = await run(() => api("POST", "/api/auth/login", { password: ev.target.password.value }));
    if (ok) boot();
  });
}

// ─── Views ─────────────────────────────────────────────────────────────────
const VIEWS = {};

VIEWS.overview = async () => {
  const d = await api("GET", "/api/overview");
  S.cache.kpis = d.kpis;
  const k = d.kpis;
  const tiles = [
    ["Revenue today", usd(k.revenue_today)], ["Monthly revenue", usd(k.revenue_month)], ["Recurring revenue", usd(k.recurring_revenue), "monthly plans, last 35 days"],
    ["Qualified leads", k.qualified_leads, `${k.total_leads} total`], ["Active proposals", k.active_proposals], ["Orders this month", k.orders_month],
    ["In production", k.projects_in_production], ["Completed", k.projects_completed], ["Generation costs", usd(k.generation_costs_month, 2), "this month"],
    ["Est. gross profit", usd(k.gross_profit_month, 2), k.has_estimates ? "includes estimated fees" : "this month"],
  ];
  const missing = Object.entries(d.integrations).filter(([, v]) => !v).map(([n]) => n);
  shell(`${missing.length ? `<div class="notice" style="margin-bottom:14px">Not configured: ${missing.map(e).join(", ")}. Affected agents fall back to manual workflows — see <a href="#integrations">Integrations</a>.</div>` : ""}
    <div class="grid kpis">${tiles.map(([l, v, s]) => `<div class="card kpi"><div class="label">${l}</div><div class="value">${v}</div>${s ? `<div class="sub">${e(s)}</div>` : ""}</div>`).join("")}</div>
    <div class="grid two" style="margin-top:14px"><div class="card"><div class="row"><h3>Live operations feed</h3><span class="spacer"></span><span class="muted small">recorded events only · refreshes every 10s</span></div>
      <div class="feed" id="feed">${feed(d.activity)}</div></div>
      <div class="card"><h3>Founder queue</h3><p style="font-size:28px;margin:6px 0;font-weight:650">${d.pending_approvals}</p>
      <p class="muted">items waiting for your approval</p><a class="btn primary" href="#approvals">Review approvals</a>
      <h3 style="margin-top:22px">Daily workflow</h3><p class="muted small">Discover → score → select → concepts → outreach drafts. Nothing is sent without approval.</p>
      ${founder() ? `<button class="btn" data-action="run-workflow">Run now</button>` : ""}</div></div>`, d.pending_approvals);
  setTitle("Executive Overview", new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" }));
  S.timer = setInterval(async () => {
    if (S.view !== "overview") return;
    const a = await api("GET", "/api/activity").catch(() => null);
    const f = document.getElementById("feed");
    if (a && f) f.innerHTML = feed(a.slice(0, 40));
  }, 10000);
};

function feed(items) {
  if (!items.length) return `<div class="empty">No activity yet. Agent runs and founder actions appear here as they happen.</div>`;
  return items.map((i) => `<div class="item"><span class="dot ${i.type === "agent" ? i.status : "audit"}"></span>
    <div><b>${e(i.type === "agent" ? i.agent : i.actor)}</b> <span class="muted">${e(i.text)}</span>${i.error ? `<div class="small" style="color:#f87171">${e(i.error)}</div>` : ""}</div>
    <span class="muted small">${i.cost_usd ? usd(i.cost_usd, 3) + " · " : ""}${ago(i.at)}</span></div>`).join("");
}

VIEWS.approvals = async (tab = "pending") => {
  const rows = await api("GET", `/api/approvals?status=${tab}`);
  const kinds = S.meta.approval_kinds;
  const body = rows.length ? `<table><tr><th>Requested</th><th>Type</th><th>Item</th><th class="num">Amount</th><th>By</th><th></th></tr>
    ${rows.map((a) => `<tr><td class="small muted">${ago(a.created_at)}</td><td>${pill(kinds[a.kind] || a.kind, "violet")}</td>
      <td><b>${e(a.title)}</b>${approvalDetail(a)}</td><td class="num">${a.amount_usd ? usd(a.amount_usd, 2) : "—"}</td><td class="small">${e(a.requested_by)}</td>
      <td>${tab === "pending" && founder() ? `<div class="row"><button class="btn sm ok" data-action="decide" data-id="${a.id}" data-ok="1">Approve</button>
        <button class="btn sm bad" data-action="decide" data-id="${a.id}" data-ok="0">Reject</button></div>` : statusPill(a.status)}
        ${a.result?.error ? `<div class="small" style="color:#f87171">${e(a.result.error)}</div>` : ""}</td></tr>`).join("")}</table>`
    : `<div class="empty">Nothing ${tab}.</div>`;
  shell(`<div class="tabs">${["pending", "approved", "rejected"].map((t) => `<a href="#approvals/${t}" class="${t === tab ? "active" : ""}">${t}</a>`).join("")}</div>
    <div class="card">${body}</div>`, tab === "pending" ? rows.length : 0);
  setTitle("Founder Approvals", "Paid generation, outreach, subscriptions, refunds, discounts, publishing and overruns all stop here.");
  if (tab === "pending") for (const a of rows.filter((r) => r.kind === "external_outreach")) {
    const o = await api("GET", `/api/outreach`).then((l) => l.find((x) => x.id === a.entity_id)).catch(() => null);
    const el = document.getElementById("ap-" + a.id);
    if (o && el) el.innerHTML = `<div class="small muted">To ${e(o.to_email)} · observation source: <a href="${e(o.observation_source)}" target="_blank" rel="noopener">${e(o.observation_source)}</a></div><pre class="body">${e(o.body)}</pre>`;
  }
};

function approvalDetail(a) {
  const p = a.payload || {};
  if (a.kind === "external_outreach") return `<div id="ap-${a.id}" class="small muted">Loading message…</div>`;
  const bits = [];
  if (p.estimate_usd === null || p.estimated_render_usd === null) bits.push("No cost estimate — set production rates in Settings");
  if (p.budget_usd != null) bits.push(`Project budget ${usd(p.budget_usd, 2)}${p.spent_usd != null ? `, spent ${usd(p.spent_usd, 2)}` : ""}`);
  if (p.render_ids) bits.push(`${p.render_ids.length} render job(s)`);
  if (p.reason) bits.push(`Reason: ${p.reason}`);
  if (p.note) bits.push(p.note);
  return bits.length ? `<div class="small muted">${bits.map(e).join(" · ")}</div>` : "";
}

VIEWS.leads = async () => {
  const q = S.cache.leadFilter || {};
  const params = new URLSearchParams(Object.entries(q).filter(([, v]) => v));
  const rows = await api("GET", "/api/prospects?" + params);
  const inds = S.meta.industries;
  shell(`<div class="card"><form id="lead-filter" class="row">
      <input name="q" placeholder="Search name or website" value="${e(q.q || "")}">
      <select name="industry"><option value="">All industries</option>${Object.entries(inds).map(([k, v]) => `<option value="${k}" ${q.industry === k ? "selected" : ""}>${e(v)}</option>`).join("")}</select>
      <input name="city" placeholder="City / area" value="${e(q.city || "")}" size="14">
      <select name="stage"><option value="">Any stage</option>${S.meta.sales_stages.map((s) => `<option value="${s.id}" ${q.stage === s.id ? "selected" : ""}>${s.label}</option>`).join("")}</select>
      <input name="min_score" type="number" min="0" max="100" placeholder="Min score" value="${e(q.min_score || "")}" style="width:100px">
      <button class="btn">Filter</button><span class="spacer"></span>
      <button class="btn" type="button" data-action="discover-modal">Discover</button>
      <button class="btn" type="button" data-action="import-modal">Import CSV</button>
      <button class="btn primary" type="button" data-action="add-lead-modal">Add business</button></form></div>
    <div class="card" style="margin-top:12px">${rows.length ? `<table><tr><th>Business</th><th>Industry</th><th>Location</th><th>Score</th><th>Contact</th><th>Stage</th><th>Source</th></tr>
      ${rows.map((p) => `<tr class="click" data-action="lead" data-id="${p.id}"><td><b>${e(p.business_name)}</b>${p.website ? `<div class="small"><a href="${e(p.website)}" target="_blank" rel="noopener">${e(p.website.replace(/^https?:\/\//, "").slice(0, 40))}</a></div>` : ""}</td>
        <td class="small">${e(inds[p.industry] || p.industry)}</td><td class="small muted">${e(p.city || p.location_query || p.address || "—")}</td><td>${scoreBar(p.score)}</td>
        <td class="small">${p.email ? e(p.email) : '<span class="muted">no email</span>'}${p.phone ? `<div class="muted">${e(p.phone)}</div>` : ""}</td>
        <td>${pill((S.meta.sales_stages.find((s) => s.id === p.stage) || {}).label || p.stage, p.unsubscribed ? "bad" : "")}</td><td class="small muted">${e(p.source)}</td></tr>`).join("")}</table>`
      : `<div class="empty">No businesses yet. Use <b>Discover</b> (Google Places or Claude web research), <b>Import CSV</b>, or <b>Add business</b>.</div>`}</div>`);
  setTitle("Lead Intelligence", `${rows.length} businesses · scores use only evidence from public sources`);
  document.getElementById("lead-filter").addEventListener("submit", (ev) => {
    ev.preventDefault();
    S.cache.leadFilter = Object.fromEntries(new FormData(ev.target));
    VIEWS.leads();
  });
};

async function leadDrawer(id) {
  const p = await api("GET", `/api/prospects/${id}`);
  const sb = p.score_breakdown;
  const ev = p.evidence || {};
  const labels = { visual_opportunity: "Visual marketing opportunity", business_activity: "Business activity", suitability: "Service suitability",
    marketing_investment: "Marketing investment", contact_availability: "Contact availability" };
  const concept = p.concepts[0];
  drawer(`<button class="btn sm close" data-action="close">Close</button><h1>${e(p.business_name)}</h1>
    <div class="muted">${e(S.meta.industries[p.industry] || p.industry)} · ${e(p.address || p.city || p.location_query || "")}</div>
    <div class="row" style="margin:12px 0">${p.website ? `<a class="btn sm" href="${e(p.website)}" target="_blank" rel="noopener">Website</a>` : ""}
      <button class="btn sm" data-action="score" data-id="${p.id}">${sb ? "Re-score" : "Score"} from website</button>
      <button class="btn sm" data-action="concepts" data-id="${p.id}">Generate concepts</button>
      <button class="btn sm" data-action="draft" data-id="${p.id}">Draft outreach</button>
      <button class="btn sm" data-action="proposal-modal" data-id="${p.id}" data-pkg="${concept?.recommended_package || "growth"}">Proposal</button></div>
    <div class="card"><div class="row"><h3>Opportunity score</h3><span class="spacer"></span>${scoreBar(p.score)}</div>
      ${sb ? Object.entries(sb.criteria).map(([k, c]) => `<div class="crit"><span>${labels[k]}</span><b class="mono">${c.points}/${c.max}</b>
        <span class="small">${c.evidence.map(e).join("; ")}${c.missing.length ? `<span class="muted"> Missing: ${c.missing.map(e).join("; ")}</span>` : ""}</span></div>`).join("")
        : `<p class="muted">Not scored yet.</p>`}
      ${ev.error ? `<p class="small" style="color:#fbbf24">Website: ${e(ev.error)}</p>` : ""}</div>
    <h2>Contact (public sources)</h2><div class="small">${p.email ? `${e(p.email)} <span class="muted">from ${e(p.email_source || p.source)}</span>` : '<span class="muted">No public email found.</span>'}<br>
      ${p.phone ? `${e(p.phone)} <span class="muted">${e(p.phone_source || "")}</span>` : ""}</div>
    <h2>Sources</h2><div class="small">${(p.source_urls || []).map((u) => `<div><a href="${e(u)}" target="_blank" rel="noopener">${e(u)}</a></div>`).join("") || '<span class="muted">—</span>'}
      <div class="muted">Discovered ${ago(p.discovered_at)} via ${e(p.source)}</div></div>
    <h2>Creative concepts</h2>${p.concepts.length ? p.concepts.map((c) => `<div class="card" style="margin-bottom:8px"><div class="row">${pill(c.source)}<span class="muted small">Recommended: ${e(c.recommended_package)} — ${e(c.recommendation_reason)}</span><span class="spacer"></span>
      <button class="btn sm" data-action="demo" data-id="${c.id}">Demo storyboard</button></div>
      ${c.concepts.map((x, i) => `<div style="margin-top:10px"><b>${i === c.selected_index ? "★ " : ""}${e(x.title)}</b> <a href="#" class="small" data-action="select-concept" data-id="${c.id}" data-i="${i}">use this</a>
        <div>${e(x.logline)}</div><div class="small muted">${e(x.why_it_fits)}</div></div>`).join("")}
      ${c.demo ? `<div style="margin-top:10px" class="small"><b>Demo script:</b> ${e(c.demo.script)}<ol>${c.demo.frames.map((f) => `<li>${e(f.description)}</li>`).join("")}</ol></div>` : ""}</div>`).join("")
      : `<p class="muted">None yet.</p>`}
    <h2>Outreach history</h2>${p.outreach.length ? `<table>${p.outreach.map((o) => `<tr><td>${statusPill(o.status)}</td><td>${e(o.subject)}</td><td class="small muted">${ago(o.sent_at || o.created_at)}</td><td class="small">${e(o.response || "")}</td></tr>`).join("")}</table>` : '<p class="muted">None.</p>'}
    <h2>Notes</h2><textarea id="lead-notes">${e(p.notes || "")}</textarea><button class="btn sm" data-action="save-notes" data-id="${p.id}" style="margin-top:6px">Save notes</button>`);
}

VIEWS.pipeline = async () => {
  const rows = await api("GET", "/api/prospects");
  const cols = S.meta.sales_stages;
  shell(`<div class="kanban">${cols.map((c) => {
    const items = rows.filter((r) => r.stage === c.id);
    return `<div class="col" data-stage="${c.id}"><h3><span>${c.label}</span><span>${items.length}</span></h3>
      ${items.map((p) => `<div class="tile" draggable="true" data-id="${p.id}" data-action="lead"><div class="t">${e(p.business_name)}</div>
        <div class="row small muted">${e(S.meta.industries[p.industry] || p.industry)}<span class="spacer"></span>${p.score ?? "–"}</div></div>`).join("")}</div>`;
  }).join("")}</div><p class="muted small">Drag cards to move them. “Outreach Approved” is set from the Approvals queue; “Won” is set automatically by verified payment.</p>`);
  setTitle("Sales Pipeline", "Discovered → Qualified → Concept → Outreach → Contacted → Interested → Proposal → Paid → Won/Lost");
  wireKanban(async (id, stage) => api("PATCH", `/api/prospects/${id}`, { stage }));
};

function wireKanban(onDrop) {
  document.querySelectorAll(".tile[draggable]").forEach((t) => t.addEventListener("dragstart", (ev) => ev.dataTransfer.setData("text/plain", t.dataset.id)));
  document.querySelectorAll(".col").forEach((c) => {
    c.addEventListener("dragover", (ev) => { ev.preventDefault(); c.classList.add("drop"); });
    c.addEventListener("dragleave", () => c.classList.remove("drop"));
    c.addEventListener("drop", async (ev) => {
      ev.preventDefault();
      c.classList.remove("drop");
      const ok = await run(() => onDrop(ev.dataTransfer.getData("text/plain"), c.dataset.stage), "Moved");
      if (ok) route();
    });
  });
}

VIEWS.outreach = async (tab = "pending_approval") => {
  const [rows, supp] = await Promise.all([api("GET", `/api/outreach?status=${tab}`), api("GET", "/api/suppression")]);
  const tabs = [["pending_approval", "Awaiting approval"], ["approved", "Ready to send"], ["sent", "Sent"], ["rejected", "Rejected"], ["suppressed", "Suppressed"]];
  shell(`<div class="tabs">${tabs.map(([t, l]) => `<a href="#outreach/${t}" class="${t === tab ? "active" : ""}">${l}</a>`).join("")}</div>
    ${rows.length ? rows.map((o) => `<div class="card" style="margin-bottom:10px"><div class="row"><b>${e(o.business_name)}</b>${statusPill(o.status)}<span class="muted small">to ${e(o.to_email)} · ${e(o.kind)} · ${e(o.generated_by)}</span><span class="spacer"></span>
      ${o.status === "approved" && founder() ? `<button class="btn sm primary" data-action="send" data-id="${o.id}" data-mode="gmail">Send via Gmail</button>
        <button class="btn sm" data-action="send" data-id="${o.id}" data-mode="manual">I sent it manually</button>` : ""}
      ${["pending_approval", "approved", "rejected"].includes(o.status) ? `<button class="btn sm" data-action="edit-outreach" data-id="${o.id}">Edit</button>` : ""}
      ${o.status === "sent" ? `<select data-action-change="response" data-id="${o.id}"><option value="">Record reply…</option><option value="interested">Interested</option><option value="not_interested">Not interested</option><option value="unsubscribe">Asked to stop</option></select>` : ""}</div>
      <div style="margin-top:6px"><b>${e(o.subject)}</b></div><pre class="body" id="ob-${o.id}">${e(o.body)}</pre>
      <div class="small muted">Observation source: <a href="${e(o.observation_source)}" target="_blank" rel="noopener">${e(o.observation_source)}</a>${o.sent_at ? ` · sent ${ago(o.sent_at)} (${e(o.send_mode)})` : ""}${o.response ? ` · reply: ${e(o.response)}` : ""}</div></div>`).join("")
      : `<div class="empty">No messages here.</div>`}
    <h2>Suppression list</h2><div class="card"><form id="supp" class="row"><input name="value" placeholder="email or domain" required><input name="reason" placeholder="reason"><button class="btn">Add</button></form>
    <table style="margin-top:8px">${supp.map((s) => `<tr><td>${e(s.value)}</td><td class="muted small">${e(s.reason)}</td><td class="small muted">${ago(s.created_at)}</td></tr>`).join("") || '<tr><td class="muted">Empty</td></tr>'}</table></div>`);
  setTitle("Outreach", "Personalised, approved one-to-one emails · physical address and one-click unsubscribe on every message");
  document.getElementById("supp").addEventListener("submit", async (ev) => {
    ev.preventDefault();
    if (await run(() => api("POST", "/api/suppression", Object.fromEntries(new FormData(ev.target))), "Suppressed")) route();
  });
};

VIEWS.sales = async () => {
  const [inq, props] = await Promise.all([api("GET", "/api/inquiries"), api("GET", "/api/proposals")]);
  shell(`<h2>Concept requests from the website</h2>${inq.length ? inq.map((i) => `<div class="card" style="margin-bottom:10px"><div class="row"><b>${e(i.business_name)}</b><span class="muted small">${e(i.name)} · ${e(i.email)} · ${ago(i.created_at)}</span><span class="spacer"></span>
      ${i.prospect_id ? `<button class="btn sm" data-action="lead" data-id="${i.prospect_id}">Open lead</button>` : ""}<button class="btn sm" data-action="reply-draft" data-id="${i.id}">Draft reply</button></div>
      <p>${e(i.message)}</p>${i.reply_draft ? `${i.escalate ? `<div class="notice">Escalate to founder: ${e(i.escalation_reason)}</div>` : ""}<pre class="body">${e(i.reply_draft)}</pre><div class="small muted">Review and send from your email; drafts are never sent automatically.</div>` : ""}</div>`).join("")
      : `<div class="empty">No requests yet. The WordPress “Request a free creative concept” form posts here.</div>`}
    <h2>Proposals</h2><div class="card">${props.length ? `<table><tr><th>Business</th><th>Package</th><th class="num">Total</th><th>Status</th><th>Valid until</th><th></th></tr>
      ${props.map((p) => `<tr><td>${e(p.business_name)}</td><td>${e(p.package_id)}${p.upgrade_ids.length ? ` + ${p.upgrade_ids.map(e).join(", ")}` : ""}</td><td class="num">${usd(p.total_usd, 2)}${p.discount_usd ? `<div class="small muted">−${usd(p.discount_usd, 2)}</div>` : ""}</td>
        <td>${statusPill(p.status)}</td><td class="small">${e(p.valid_until)}</td><td class="row"><a class="btn sm" href="${e(p.public_url)}" target="_blank" rel="noopener">View</a>
        ${p.status === "ready" ? `<button class="btn sm" data-action="proposal-sent" data-id="${p.id}">Mark sent</button>` : ""}</td></tr>`).join("")}</table>` : `<div class="empty">Create proposals from a lead.</div>`}</div>`);
  setTitle("Inquiries & Proposals", "Sales assistant drafts answers from the catalog only; discounts and custom terms escalate to you.");
};

VIEWS.production = async () => {
  const rows = await api("GET", "/api/projects");
  const cols = S.meta.production_stages;
  shell(rows.length ? `<div class="kanban">${cols.map((c) => {
    const items = rows.filter((r) => r.stage === c.id);
    return `<div class="col"><h3><span>${c.label}</span><span>${items.length}</span></h3>${items.map((p) => `<div class="tile" data-action="project" data-id="${p.id}"><div class="t">${e(p.title)}</div>
      <div class="row small muted">${p.duration_seconds}s · ${e(p.formats.join(", "))}<span class="spacer"></span>${p.budget_approved ? "" : pill("budget?", "warn")}</div></div>`).join("")}</div>`;
  }).join("")}</div>` : `<div class="empty">Projects appear here automatically when WooCommerce confirms a paid order.</div>`);
  setTitle("Animation Production", "Payment Verified → Onboarding → Script → Storyboard → Assets → Animation → Editing → QC → Client Review → Delivery");
};

async function projectDrawer(id) {
  const p = await api("GET", `/api/projects/${id}`);
  const doc = (k) => p.documents.find((d) => d.kind === k);
  const brief = doc("brief"), script = doc("script"), sb = doc("storyboard"), cut = doc("cut");
  const spent = p.ledger.filter((l) => l.kind.startsWith("cost_")).reduce((a, l) => a + l.amount_usd, 0);
  drawer(`<button class="btn sm close" data-action="close">Close</button><h1>${e(p.title)}</h1>
    <div class="row">${pill(S.meta.production_stages.find((s) => s.id === p.stage).label, "violet")}<span class="muted small">${e(p.customer_email)} · ${p.duration_seconds}s · ${e(p.formats.join(", "))} · revisions ${p.revisions_used}/${p.revisions_allowed}</span></div>
    <div class="grid three" style="margin-top:12px"><div class="card kpi"><div class="label">Budget</div><div class="value">${usd(p.production_budget_usd, 2)}</div><div class="sub">${p.budget_approved ? "approved" : "awaiting approval"}</div></div>
      <div class="card kpi"><div class="label">Spent</div><div class="value">${usd(spent, 2)}</div></div><div class="card kpi"><div class="label">Price</div><div class="value">${usd(p.price_allocated_usd, 2)}</div></div></div>
    <p class="small">Customer portal: <span class="mono">${e(p.portal_url)}</span> ${p.portal_link_sent ? pill("sent via WooCommerce", "ok") : pill("send to customer", "warn")}</p>
    <h2>Creative brief</h2>${brief ? `<pre class="body">${e(JSON.stringify(brief.content, null, 2))}</pre>` : `<p class="muted">Waiting for the customer to complete onboarding.</p>`}
    <h2>Script</h2>${script ? docBlock(script, scriptText(script.content)) : ""}<div class="row">${p.asset_permission_confirmed ? `<button class="btn sm" data-action="script" data-id="${p.id}">${script ? "Rewrite" : "Write"} script</button>` : ""}</div>
    <h2>Storyboard</h2>${sb ? docBlock(sb, sb.content.scenes.map((s) => `#${s.number} · ${s.duration}s · ${s.render_kind}\n${s.character_actions} — ${s.environment}\nCamera: ${s.camera_angle}, ${s.camera_movement} · Light: ${s.lighting}\nDialogue: ${s.dialogue} · SFX: ${s.sound_effects} · ${s.transition}\nPrompt: ${s.generation_prompt}`).join("\n\n"), false) + (p.includes_storyboard ? `<div class="small">Client: ${sb.client_decided_at ? (sb.client_approved ? "approved" : "changes requested — " + e(sb.client_notes)) : "not yet reviewed"}</div>` : "") : ""}
      ${script?.status === "approved" ? `<button class="btn sm" data-action="storyboard" data-id="${p.id}">${sb ? "Redo" : "Create"} storyboard</button>` : ""}
    <h2>Renders</h2>${p.renders.length ? `<table><tr><th>Scene</th><th>Kind</th><th>Attempt</th><th class="num">Est.</th><th class="num">Actual</th><th>Status</th><th></th></tr>${p.renders.map((r) => `<tr><td>${r.scene_no}</td><td>${e(r.kind)}</td><td>${r.attempt}</td><td class="num">${usd(r.estimated_usd, 2)}</td><td class="num">${r.actual_usd != null ? usd(r.actual_usd, 2) : "—"}</td><td>${statusPill(r.status)}</td>
      <td>${r.status === "approved" && founder() ? `<button class="btn sm" data-action="render-result" data-id="${r.id}">Register result</button>` : ""}${r.status === "failed" ? `<button class="btn sm" data-action="retry" data-id="${r.id}">Retry</button>` : ""}</td></tr>`).join("")}</table>
      <p class="small muted">Run approved jobs with Claude Code's Higgsfield MCP (prompt shown on each job), then register the result URL and actual cost here.</p>` : ""}
      ${["asset_creation", "storyboard_approval"].includes(p.stage) && sb?.status === "approved" ? `<button class="btn sm" data-action="plan-renders" data-id="${p.id}">Estimate & request render approval</button>` : ""}
    <h2>Assets</h2><table>${p.assets.map((a) => `<tr><td>${e(a.kind)}</td><td>${e(a.filename || a.name)}</td><td>${pill(a.permission || "", a.permission ? "ok" : "bad")}</td><td class="small muted">${e(a.license || "")}</td><td>${a.key ? `<a href="#" data-action="file" data-key="${e(a.key)}">open</a>` : ""}</td></tr>`).join("") || '<tr><td class="muted">None</td></tr>'}</table>
      <form id="asset-form" class="row" style="margin-top:8px"><select name="kind">${["music", "voiceover", "sfx", "logo", "image", "brand_guidelines", "product_photo", "other"].map((k) => `<option>${k}</option>`).join("")}</select>
      <select name="permission"><option value="licensed">licensed</option><option value="owned">owned</option><option value="customer_authorized">customer authorised</option></select>
      <input name="license_note" placeholder="Licence source / ID"><input type="file" name="file" required><button class="btn sm">Upload</button></form>
    <h2>Edit & QA</h2><div class="row">${["animation", "editing"].includes(p.stage) ? `<input id="cta" placeholder="End card CTA (defaults to script)"><button class="btn sm" data-action="assemble" data-id="${p.id}">Assemble with FFmpeg</button>` : ""}</div>
      ${cut ? `<div class="card" style="margin-top:8px"><b>Cut v${cut.version}</b> ${cut.qa_passed === true ? pill("QA passed", "ok") : cut.qa_passed === false ? pill("QA failed", "bad") : ""}
        <div class="row small">${Object.entries(cut.content.deliverables).map(([f, k]) => `<a href="#" data-action="file" data-key="${e(k)}">${e(f)}</a>`).join(" · ")}</div>
        ${(cut.qa || []).map((c) => `<div class="small">${c.pass ? "✓" : "✗"} ${e(c.check)} <span class="muted">${e(c.detail)}</span></div>`).join("")}
        ${p.stage === "quality_control" && founder() ? `<form id="qa-form" style="margin-top:8px">${["character_consistency", "no_visual_artifacts", "brand_accuracy", "audio_sync"].map((m) => `<label class="row" style="color:var(--text)"><input type="checkbox" name="${m}"> ${m.replaceAll("_", " ")}</label>`).join("")}<button class="btn sm primary">Run QA</button></form>` : ""}</div>` : ""}
      ${p.stage === "client_review" && founder() ? `<button class="btn sm ok" data-action="deliver" data-id="${p.id}" style="margin-top:8px">Mark delivered</button>` : ""}
    <h2>Retention</h2><div class="small">${p.recommendations.map((r) => `<div>→ <b>${e(r.package)}</b>: ${e(r.reason)}</div>`).join("") || '<span class="muted">No recommendations yet.</span>'}
      <div>Portfolio permission: ${p.portfolio_permission ? pill("granted", "ok") : pill("not granted")}</div>${p.portfolio_permission ? `<button class="btn sm" data-action="publish" data-id="${p.id}">Request publish approval</button>` : ""}</div>
    <h2>Stage history</h2><div class="small muted">${(p.stage_history || []).map((h) => `${ago(h.at)} — ${e(h.stage)} ${h.note ? "(" + e(h.note) + ")" : ""}`).join("<br>")}</div>`);
  const af = document.getElementById("asset-form");
  af?.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    if (await run(() => api("POST", `/api/projects/${p.id}/assets`, new FormData(af), true), "Uploaded")) projectDrawer(p.id);
  });
  document.getElementById("qa-form")?.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const manual = Object.fromEntries([...new FormData(ev.target).keys()].map((k) => [k, true]));
    const r = await run(() => api("POST", `/api/projects/${p.id}/qa`, { manual }));
    if (r) { toast(r.passed ? "QA passed — moved to client review" : "QA failed — sent back to production", !r.passed); projectDrawer(p.id); }
  });
}

const scriptText = (s) => s.lines.map((l) => `[${l.start}–${l.end}s] ${l.voiceover || "(no VO)"}${l.on_screen_text ? `  ⟨${l.on_screen_text}⟩` : ""}\n   ${l.visual}`).join("\n") + `\nCTA: ${s.call_to_action}`;
const docBlock = (d, text, approvable = true) => `<div class="row small">${statusPill(d.status)} v${d.version} · ${e(d.source)}</div>
  ${(d.content.validation || []).length ? `<div class="notice">${d.content.validation.map(e).join("<br>")}</div>` : ""}<pre class="body">${e(text)}</pre>
  ${approvable && d.status !== "approved" && founder() ? `<button class="btn sm ok" data-action="approve-doc" data-id="${d.id}">Approve</button>` : ""}`;

VIEWS.agents = async () => {
  const d = await api("GET", "/api/agents");
  shell(`<div class="grid agents">${d.agents.map((a) => `<div class="card agent"><div class="head"><span class="dot ${a.running ? "running" : a.completed ? "succeeded" : ""}"></span>
      <span class="num">${String(a.num).padStart(2, "0")}</span><b>${e(a.name)}</b><span class="spacer"></span>${statusPill(a.status)}</div>
      <div class="small muted" style="margin-top:6px">${e(a.does)}</div>
      <div class="small" style="margin-top:6px">${a.current ? `<b>Now:</b> ${e(a.current)}` : '<span class="muted">Idle</span>'}</div>
      <div class="stats"><div><b>${a.completed}</b><span>done</span></div><div><b>${a.failed}</b><span>failed</span></div><div><b>${a.pending_approvals}</b><span>pending</span></div><div><b>${usd(a.cost_usd, 2)}</b><span>spend</span></div></div>
      <div class="small muted" style="margin-top:6px">Last success: ${ago(a.last_success)}</div>${a.last_error ? `<div class="small" style="color:#f87171">${e(a.last_error).slice(0, 140)}</div>` : ""}</div>`).join("")}</div>`);
  setTitle("Agent Activity Center", "Live data from recorded agent runs only");
  S.timer = setInterval(() => { if (S.view === "agents" && !document.querySelector(".drawer")) VIEWS.agents(); }, 15000);
};

VIEWS.finance = async () => {
  const f = await api("GET", "/api/finance");
  const o = f.overview, u = f.unit, out = f.outstanding;
  shell(`<div class="grid kpis">${[["Revenue (month)", usd(o.revenue_month, 2)], ["Recurring", usd(o.recurring_revenue, 2)], ["Refunds", usd(o.refunds_month, 2)], ["Processing fees", usd(o.fees_month, 2)],
      ["Costs", usd(o.costs_month, 2)], ["Gross profit", usd(o.gross_profit_month, 2)], ["Cost per lead", u.cost_per_lead == null ? "—" : usd(u.cost_per_lead, 2)], ["Acq. cost / order", u.acquisition_cost_per_order == null ? "—" : usd(u.acquisition_cost_per_order, 2)]]
      .map(([l, v]) => `<div class="card kpi"><div class="label">${l}</div><div class="value">${v}</div></div>`).join("")}</div>
    <h2>Project margins</h2><div class="card">${f.projects.length ? `<table><tr><th>Project</th><th>Stage</th><th class="num">Price</th><th class="num">Cost</th><th class="num">Margin</th><th class="num">Budget / spent</th><th></th></tr>
      ${f.projects.map((p) => `<tr><td>${e(p.title)}</td><td class="small">${e(p.stage)}</td><td class="num">${usd(p.price, 2)}</td><td class="num">${usd(p.cost, 2)}</td><td class="num">${p.margin_pct}%</td><td class="num">${usd(p.budget, 2)} / ${usd(p.spent, 2)}</td><td>${p.flag ? pill("below target", "bad") : pill("ok", "ok")}</td></tr>`).join("")}</table>` : '<div class="empty">No projects yet.</div>'}</div>
    <div class="grid two"><div><h2>Profitability by package</h2><div class="card">${f.packages.length ? `<table><tr><th>Package</th><th class="num">Projects</th><th class="num">Revenue</th><th class="num">Cost</th><th class="num">Margin</th></tr>${f.packages.map((p) => `<tr><td>${e(p.package_id)}</td><td class="num">${p.projects}</td><td class="num">${usd(p.revenue, 2)}</td><td class="num">${usd(p.cost, 2)}</td><td class="num">${p.margin_pct ?? "—"}%</td></tr>`).join("")}</table>` : '<div class="muted">—</div>'}</div></div>
      <div><h2>Outstanding</h2><div class="card small"><div>Proposals awaiting payment: <b>${out.proposals_awaiting_payment}</b> (${usd(out.proposal_value_awaiting_payment, 2)})</div><div>Billable revisions unpaid: <b>${out.billable_revisions}</b></div>
        <div>Monthly renewals due: <b>${out.monthly_renewals_due.length}</b></div>${out.monthly_renewals_due.map((r) => `<div class="muted">${e(r.customer_email)} — last paid ${e((r.last_paid || "").slice(0, 10))}</div>`).join("")}</div>
        <h2>Spend by agent (month)</h2><div class="card small">${Object.entries(u.spend_by_agent).map(([k, v]) => `<div class="row"><span>${e(k)}</span><span class="spacer"></span>${usd(v, 3)}</div>`).join("") || '<span class="muted">—</span>'}</div></div></div>
    <h2>Ledger</h2><div class="card">${founder() ? `<form id="ledger" class="row" style="margin-bottom:10px"><select name="kind"><option value="cost_subscription">Subscription</option><option value="cost_generation">Generation credits</option><option value="cost_voice">Voice</option><option value="cost_leads">Lead data</option><option value="cost_other">Other</option></select>
      <input name="amount_usd" type="number" step="0.01" min="0.01" placeholder="Amount" required><input name="description" placeholder="Description (e.g. Higgsfield Plus — December)" required size="36"><button class="btn sm">Record cost</button></form>` : ""}
      <table><tr><th>Date</th><th>Kind</th><th>Description</th><th class="num">Amount</th><th>Source</th></tr>${f.ledger.map((l) => `<tr><td class="small muted">${e((l.occurred_at || "").slice(0, 10))}</td><td>${pill(l.kind.replace("cost_", ""), l.kind === "revenue" ? "ok" : l.kind === "refund" ? "bad" : "")}</td><td>${e(l.description)}${l.estimated ? ' <span class="muted small">(est.)</span>' : ""}</td><td class="num">${l.kind === "revenue" ? "" : "−"}${usd(l.amount_usd, 2)}</td><td class="small muted">${e(l.source)}</td></tr>`).join("") || '<tr><td class="muted">No entries.</td></tr>'}</table></div>`);
  setTitle("Financial Center", "All figures from recorded payments, fees and costs");
  document.getElementById("ledger")?.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const d = Object.fromEntries(new FormData(ev.target));
    d.amount_usd = Number(d.amount_usd);
    if (await run(() => api("POST", "/api/ledger", d), "Recorded")) route();
  });
};

VIEWS.catalog = async () => {
  const c = await api("GET", "/api/catalog");
  const ro = founder() ? "" : "disabled";
  shell(`<div class="row" style="margin-bottom:10px"><span class="muted">Edits save to the database. Push them to the store with Sync.</span><span class="spacer"></span>${founder() ? `<button class="btn primary" data-action="sync">Sync to WooCommerce</button>` : ""}</div>
    <div class="card"><table><tr><th>Package</th><th>Price</th><th>Length (s)</th><th>Revisions</th><th>Turnaround (d)</th><th>Prod. budget %</th><th>Target margin %</th><th>Active</th><th>Woo</th><th></th></tr>
    ${c.packages.map((p) => `<tr data-row="packages/${p.id}"><td><input name="name" value="${e(p.name)}" ${ro} size="12"><div class="small muted">${e(p.billing)}</div></td><td><input name="price_usd" type="number" value="${p.price_usd}" ${ro} style="width:80px"></td>
      <td><input name="duration_seconds" type="number" value="${p.duration_seconds}" ${ro} style="width:60px"></td><td><input name="revisions" type="number" value="${p.revisions}" ${ro} style="width:50px"></td><td><input name="turnaround_days" type="number" value="${p.turnaround_days}" ${ro} style="width:50px"></td>
      <td><input name="production_budget_pct" type="number" value="${p.production_budget_pct}" ${ro} style="width:60px"></td><td><input name="target_margin_pct" type="number" value="${p.target_margin_pct}" ${ro} style="width:60px"></td>
      <td><input name="active" type="checkbox" ${p.active ? "checked" : ""} ${ro}></td><td class="small">${p.woo_product_id ? (p.woo_synced ? pill("#" + p.woo_product_id, "ok") : pill("changed", "warn")) : pill("not synced")}</td>
      <td>${founder() ? `<button class="btn sm" data-action="save-row">Save</button>` : ""}</td></tr>
      <tr><td colspan="10" class="small muted">Deliverables: <input name="deliverables" form="x" data-for="packages/${p.id}" value="${e(p.deliverables.join("; "))}" ${ro} style="width:80%"></td></tr>`).join("")}</table></div>
    <h2>Add-ons</h2><div class="card"><table><tr><th>Upgrade</th><th>Price</th><th>Unit</th><th>Description</th><th>Active</th><th>Woo</th><th></th></tr>
    ${c.upgrades.map((u) => `<tr data-row="upgrades/${u.id}"><td><input name="name" value="${e(u.name)}" ${ro}></td><td><input name="price_usd" type="number" value="${u.price_usd}" ${ro} style="width:70px"></td><td><input name="unit" value="${e(u.unit)}" ${ro} size="10"></td>
      <td><input name="description" value="${e(u.description)}" ${ro} size="40"></td><td><input name="active" type="checkbox" ${u.active ? "checked" : ""} ${ro}></td><td class="small">${u.woo_product_id ? pill("#" + u.woo_product_id, u.woo_synced ? "ok" : "warn") : pill("not synced")}</td>
      <td>${founder() ? `<button class="btn sm" data-action="save-row">Save</button>` : ""}</td></tr>`).join("")}</table></div>`);
  setTitle("Packages & Pricing", "Prices, deliverables, production budgets and margin targets");
};

VIEWS.settings = async () => {
  const s = await api("GET", "/api/settings");
  const v = s.values, w = s.workflow, r = s.rates, ro = founder() ? "" : "disabled";
  const f = (name, label, val, step = "1") => `<div><label>${label}</label><input name="${name}" type="number" step="${step}" value="${val ?? ""}" ${ro}></div>`;
  shell(`<form id="settings"><div class="card"><h3>Budgets & rules</h3><div class="form-grid">
      ${f("monthly_operating_budget_usd", "Monthly operating budget (USD)", v.monthly_operating_budget_usd, "0.01")}${f("qualify_threshold", "Qualification score threshold", v.qualify_threshold ?? 60)}
      ${f("outreach_daily_cap", "Max emails per day", v.outreach_daily_cap ?? 20)}${f("outreach_cooling_days", "Days before re-contacting", v.outreach_cooling_days ?? 30)}
      ${f("outreach_max_follow_ups", "Max follow-ups", v.outreach_max_follow_ups ?? 1)}${f("payment_fee_pct", "Fee estimate % (if Stripe fee missing)", v.payment_fee_pct ?? 2.9, "0.01")}
      ${f("payment_fee_fixed_usd", "Fee estimate fixed (USD)", v.payment_fee_fixed_usd ?? 0.3, "0.01")}${f("places_cost_per_request_usd", "Places cost per request (USD)", v.places_cost_per_request_usd ?? 0.035, "0.001")}</div></div>
    <div class="card" style="margin-top:12px"><h3>Daily workflow (Studio Director)</h3><label class="row" style="color:var(--text)"><input type="checkbox" name="wf_enabled" ${w.enabled ? "checked" : ""} ${ro}> Run automatically each day (via cron)</label>
      <label>Industries</label><div class="row">${Object.entries(S.meta.industries).map(([k, l]) => `<label class="row" style="color:var(--text);margin:0 10px 0 0"><input type="checkbox" name="wf_ind" value="${k}" ${w.industries.includes(k) ? "checked" : ""} ${ro}> ${e(l)}</label>`).join("")}</div>
      <label>Locations (one per line, e.g. “Austin, TX”)</label><textarea name="wf_locations" ${ro}>${e(w.locations.join("\n"))}</textarea>
      <div class="form-grid">${f("wf_discover_limit", "Discover up to", w.discover_limit)}${f("wf_select_top", "Select top", w.select_top)}</div>
      <label class="row" style="color:var(--text)"><input type="checkbox" name="wf_use_places" ${w.use_places ? "checked" : ""} ${ro}> Google Places</label>
      <label class="row" style="color:var(--text)"><input type="checkbox" name="wf_use_research" ${w.use_research ? "checked" : ""} ${ro}> Claude web research (when Places is not configured)</label>
      <label class="row" style="color:var(--text)"><input type="checkbox" name="wf_draft_outreach" ${w.draft_outreach ? "checked" : ""} ${ro}> Draft outreach for approval</label>
      <p class="small muted">Targets are operating goals, not guaranteed results.</p></div>
    <div class="card" style="margin-top:12px"><h3>Production rates</h3><p class="small muted">From your own plans — the studio refuses to estimate render costs until these are set.</p><div class="form-grid">
      ${Object.entries(r).map(([k, val]) => f("rate_" + k, k.replaceAll("_", " "), val, "0.0001")).join("")}</div></div>
    ${founder() ? `<div class="row" style="margin-top:12px"><button class="btn primary">Save settings</button></div>` : ""}</form>
    <form id="spend" class="card" style="margin-top:12px"><h3>Request a new subscription or credit purchase</h3>
      <p class="small muted">Goes to the approval queue. Nothing is bought automatically — after approval, purchase it with the vendor and record the cost under Finance.</p>
      <div class="form-grid"><div><label>Vendor</label><input name="vendor" required maxlength="120"></div>
      <div><label>Amount (USD)</label><input name="amount_usd" type="number" step="0.01" min="0.01" required></div></div>
      <label>What and why</label><input name="description" required maxlength="1000">
      <label class="row" style="color:var(--text)"><input type="checkbox" name="recurring" checked> Recurring monthly</label>
      <div class="row" style="margin-top:8px"><button class="btn">Request approval</button></div></form>`);
  setTitle("Settings");
  document.getElementById("spend").addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const fd = new FormData(ev.target);
    const body = { vendor: fd.get("vendor"), description: fd.get("description"), amount_usd: Number(fd.get("amount_usd")), recurring: fd.has("recurring") };
    if (await run(() => api("POST", "/api/spend-requests", body), "Queued for approval")) ev.target.reset();
  });
  document.getElementById("settings").addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const fd = new FormData(ev.target);
    const body = { workflow: { enabled: fd.has("wf_enabled"), industries: fd.getAll("wf_ind"), locations: fd.get("wf_locations").split("\n").map((x) => x.trim()).filter(Boolean),
      discover_limit: Number(fd.get("wf_discover_limit")), select_top: Number(fd.get("wf_select_top")), use_places: fd.has("wf_use_places"), use_research: fd.has("wf_use_research"), draft_outreach: fd.has("wf_draft_outreach") }, rates: {} };
    for (const [k, val] of fd.entries()) {
      if (k.startsWith("rate_")) body.rates[k.slice(5)] = val;
      else if (!k.startsWith("wf_")) body[k] = val;
    }
    if (await run(() => api("PUT", "/api/settings", body), "Saved")) route();
  });
};

VIEWS.integrations = async () => {
  const list = await api("GET", "/api/integrations");
  shell(`<div class="card"><table><tr><th>Integration</th><th>Status</th><th>Mode</th><th>Used for</th><th></th></tr>${list.map((i) => `<tr><td><b>${e(i.name)}</b></td>
    <td>${i.connected ? pill("connected", "ok") : pill(i.mode === "manual" ? "manual workflow" : i.mode === "unavailable" ? "unavailable" : "not configured", i.mode === "manual" ? "warn" : "bad")}</td>
    <td class="small">${e(i.mode)}</td><td class="small muted">${e(i.used_for)}</td><td>${["claude", "woocommerce", "gmail", "supabase"].includes(i.key) && i.connected && founder() ? `<button class="btn sm" data-action="test" data-key="${i.key}">Test</button>` : ""}</td></tr>`).join("")}</table></div>
    <p class="small muted">Keys live in server environment variables only (see .env.example). Tests are free, read-only calls.</p>`);
  setTitle("Integrations", "Verified status — nothing here is simulated");
};

// ─── Modals & drawers ──────────────────────────────────────────────────────
function drawer(html) {
  closeOverlays();
  document.body.insertAdjacentHTML("beforeend", `<div class="shade" data-action="close"></div><div class="drawer">${html}</div>`);
}
function modal(html, onSubmit) {
  closeOverlays();
  document.body.insertAdjacentHTML("beforeend", `<div class="shade" data-action="close"></div><div class="modal"><button class="btn sm close" data-action="close">Close</button>${html}</div>`);
  const form = document.querySelector(".modal form");
  form?.addEventListener("submit", async (ev) => { ev.preventDefault(); const ok = await onSubmit(new FormData(form)); if (ok) { closeOverlays(); route(); } });
}
function closeOverlays() { document.querySelectorAll(".shade,.drawer,.modal").forEach((n) => n.remove()); }

const indOptions = () => Object.entries(S.meta.industries).map(([k, v]) => `<option value="${k}">${e(v)}</option>`).join("");

const ACTIONS = {
  close: () => closeOverlays(),
  logout: async () => { await api("POST", "/api/auth/logout"); S.me = null; renderLogin(); },
  lead: (el) => leadDrawer(el.dataset.id),
  project: (el) => projectDrawer(el.dataset.id),
  "run-workflow": async () => { const r = await run(() => api("POST", "/api/workflow/run")); if (r) toast(`Discovered ${r.discovered}, scored ${r.scored}, concepts ${r.concepts}, drafts ${r.drafts}${r.skipped.length ? " — " + r.skipped[0] : ""}`); route(); },
  decide: async (el) => {
    const note = el.dataset.ok === "1" ? "" : prompt("Reason (optional)") || "";
    if (await run(() => api("POST", `/api/approvals/${el.dataset.id}/decide`, { approve: el.dataset.ok === "1", note }), el.dataset.ok === "1" ? "Approved" : "Rejected")) route();
  },
  score: async (el) => { if (await run(() => api("POST", `/api/prospects/${el.dataset.id}/score`), "Scored")) leadDrawer(el.dataset.id); },
  concepts: async (el) => { if (await run(() => api("POST", `/api/prospects/${el.dataset.id}/concepts`), "Concepts created")) leadDrawer(el.dataset.id); },
  demo: async (el) => { if (await run(() => api("POST", `/api/concepts/${el.dataset.id}/demo`), "Demo created; concept art queued for approval")) closeOverlays(); },
  "select-concept": async (el) => { const c = await run(() => api("POST", `/api/concepts/${el.dataset.id}/select`, { index: Number(el.dataset.i) })); if (c) leadDrawer(c.prospect_id); },
  draft: async (el) => { if (await run(() => api("POST", "/api/outreach", { prospect_id: el.dataset.id }), "Draft queued for your approval")) leadDrawer(el.dataset.id); },
  "save-notes": (el) => run(() => api("PATCH", `/api/prospects/${el.dataset.id}`, { notes: document.getElementById("lead-notes").value }), "Saved"),
  send: async (el) => { if (await run(() => api("POST", `/api/outreach/${el.dataset.id}/send`, { mode: el.dataset.mode }), "Recorded as sent")) route(); },
  "edit-outreach": async (el) => {
    const o = (await api("GET", "/api/outreach")).find((x) => x.id === el.dataset.id);
    modal(`<h3>Edit email</h3><p class="small muted">Saving sends it back for approval. The unsubscribe footer is kept.</p><form><label>Subject</label><input name="subject" value="${e(o.subject)}" style="width:100%"><label>Body</label><textarea name="body" style="min-height:280px">${e(o.body)}</textarea><button class="btn primary">Save</button></form>`,
      (fd) => run(() => api("PUT", `/api/outreach/${o.id}`, Object.fromEntries(fd)), "Saved — awaiting approval"));
  },
  "reply-draft": async (el) => { if (await run(() => api("POST", `/api/inquiries/${el.dataset.id}/reply-draft`), "Reply drafted")) route(); },
  "proposal-sent": async (el) => { if (await run(() => api("POST", `/api/proposals/${el.dataset.id}/sent`), "Marked sent")) route(); },
  "proposal-modal": async (el) => {
    const c = await api("GET", "/api/catalog");
    modal(`<h3>New proposal</h3><form><label>Package</label><select name="package_id">${c.packages.filter((p) => p.active).map((p) => `<option value="${p.id}" ${p.id === el.dataset.pkg ? "selected" : ""}>${e(p.name)} — ${usd(p.price_usd)}</option>`).join("")}</select>
      <label>Add-ons</label>${c.upgrades.filter((u) => u.active).map((u) => `<label class="row" style="color:var(--text)"><input type="checkbox" name="upgrade_ids" value="${u.id}"> ${e(u.name)} (${usd(u.price_usd)})</label>`).join("")}
      <label>Discount % (needs your approval)</label><input name="discount_pct" type="number" min="0" max="50" value="0"><label>Notes for the customer</label><textarea name="notes"></textarea><button class="btn primary" style="margin-top:8px">Create proposal</button></form>`,
      (fd) => run(() => api("POST", "/api/proposals", { prospect_id: el.dataset.id, package_id: fd.get("package_id"), upgrade_ids: fd.getAll("upgrade_ids"), discount_pct: Number(fd.get("discount_pct")), notes: fd.get("notes") }), "Proposal created"));
  },
  "discover-modal": () => modal(`<h3>Discover businesses</h3><form><label>Industry</label><select name="industry">${indOptions()}</select><label>Location</label><input name="location" placeholder="Austin, TX" required style="width:100%">
    <label>Source</label><select name="source"><option value="places">Google Places (directory)</option><option value="research">Claude web research</option></select><label>Max results</label><input name="limit" type="number" value="20" min="1" max="100">
    <p class="small muted">Costs are recorded against the operating budget.</p><button class="btn primary">Discover</button></form>`,
    async (fd) => { const r = await run(() => api("POST", "/api/discover", { ...Object.fromEntries(fd), limit: Number(fd.get("limit")) })); if (r) toast(`Added ${r.created ?? 0} new businesses`); return r; }),
  "import-modal": () => modal(`<h3>Import CSV</h3><p class="small muted">Columns: ${S.meta.csv_columns.join(", ")}. Only import data you are allowed to use; duplicates merge by domain.</p><form><input type="file" name="file" accept=".csv" required><button class="btn primary" style="margin-top:10px">Import</button></form>`,
    async (fd) => { const r = await run(() => api("POST", "/api/prospects/import", fd, true)); if (r) toast(`Created ${r.created}, merged ${r.merged}, skipped ${r.skipped}`); return r; }),
  "add-lead-modal": () => modal(`<h3>Add business</h3><form><label>Business name</label><input name="business_name" required style="width:100%"><label>Industry</label><select name="industry">${indOptions()}</select>
    <label>Website</label><input name="website" style="width:100%"><label>Public business email</label><input name="email" type="email" style="width:100%"><label>Phone</label><input name="phone"><label>City</label><input name="city"><label>Where you found it (URL)</label><input name="source_url" style="width:100%"><button class="btn primary" style="margin-top:10px">Add</button></form>`,
    (fd) => run(() => api("POST", "/api/prospects", Object.fromEntries([...fd].filter(([, v]) => v))), "Added")),
  "save-row": async (el) => {
    const tr = el.closest("tr"), key = tr.dataset.row, body = {};
    tr.querySelectorAll("input[name]").forEach((i) => { body[i.name] = i.type === "checkbox" ? i.checked : i.type === "number" ? Number(i.value) : i.value; });
    const del = document.querySelector(`input[data-for="${key}"]`);
    if (del) body.deliverables = del.value.split(";").map((x) => x.trim()).filter(Boolean);
    if (await run(() => api("PATCH", `/api/catalog/${key}`, body), "Saved")) route();
  },
  sync: async () => { const r = await run(() => api("POST", "/api/catalog/sync")); if (r) { toast(`Synced ${r.length} products`); route(); } },
  test: async (el) => { const r = await run(() => api("POST", `/api/integrations/${el.dataset.key}/test`)); if (r) toast(r.ok ? "Connection OK" : "Failed: " + r.error, !r.ok); },
  script: async (el) => { if (await run(() => api("POST", `/api/projects/${el.dataset.id}/script`, { feedback: "" }), "Script written")) projectDrawer(el.dataset.id); },
  storyboard: async (el) => { if (await run(() => api("POST", `/api/projects/${el.dataset.id}/storyboard`), "Storyboard created — sign-off queued")) projectDrawer(el.dataset.id); },
  "approve-doc": async (el) => { const d = await run(() => api("POST", `/api/documents/${el.dataset.id}/approve`), "Approved"); if (d) projectDrawer(d.project_id); },
  "plan-renders": async (el) => { const r = await run(() => api("POST", `/api/projects/${el.dataset.id}/renders`)); if (r) { toast(`${r.jobs} jobs, est. ${usd(r.estimate_usd, 2)} — approval requested`); projectDrawer(el.dataset.id); } },
  retry: async (el) => { if (await run(() => api("POST", `/api/renders/${el.dataset.id}/retry`), "Retry queued for approval")) closeOverlays(); },
  "render-result": (el) => modal(`<h3>Register render result</h3><form><label class="row" style="color:var(--text)"><input type="checkbox" name="succeeded" checked> Render succeeded</label>
    <label>Result URL (https)</label><input name="result_url" style="width:100%"><label>Actual cost (USD, including failed attempts)</label><input name="actual_usd" type="number" step="0.01" min="0" value="0"><label>Notes</label><input name="notes" style="width:100%"><button class="btn primary" style="margin-top:10px">Save</button></form>`,
    (fd) => run(() => api("POST", `/api/renders/${el.dataset.id}/result`, { succeeded: fd.has("succeeded"), result_url: fd.get("result_url") || null, actual_usd: Number(fd.get("actual_usd")), notes: fd.get("notes") }), "Recorded")),
  assemble: async (el) => { toast("Assembling — this can take a minute…"); if (await run(() => api("POST", `/api/projects/${el.dataset.id}/assemble`, { cta: document.getElementById("cta")?.value || null }), "Cut assembled — ready for QA")) projectDrawer(el.dataset.id); },
  deliver: async (el) => { if (await run(() => api("POST", `/api/projects/${el.dataset.id}/deliver`), "Delivered")) projectDrawer(el.dataset.id); },
  publish: (el) => run(() => api("POST", `/api/projects/${el.dataset.id}/publish`), "Publish approval requested"),
  file: async (el) => { const r = await run(() => api("GET", `/api/files?key=${encodeURIComponent(el.dataset.key)}`)); if (r) window.open(r.url, "_blank", "noopener"); },
};

document.addEventListener("click", (ev) => {
  const el = ev.target.closest("[data-action]");
  if (!el || !ACTIONS[el.dataset.action] || el.tagName === "SELECT") return;
  if (el.tagName === "A" || el.tagName === "BUTTON" || el.dataset.action === "close") ev.preventDefault();
  ACTIONS[el.dataset.action](el);
});
document.addEventListener("change", async (ev) => {
  const el = ev.target;
  if (el.dataset.actionChange === "response" && el.value) {
    if (await run(() => api("POST", `/api/outreach/${el.dataset.id}/response`, { outcome: el.value }), "Recorded")) route();
  }
});

// ─── Router ────────────────────────────────────────────────────────────────
async function route() {
  clearInterval(S.timer);
  closeOverlays();
  const [view, arg] = (location.hash.slice(1) || "overview").split("/");
  S.view = VIEWS[view] ? view : "overview";
  if (!S.cache.kpis && S.view !== "overview") S.cache.kpis = (await api("GET", "/api/overview").catch(() => ({}))).kpis;
  try { await VIEWS[S.view](arg); }
  catch (err) { if (S.me) shell(`<div class="empty">${e(err.message)}</div>`); }
}

async function boot() {
  S.me = await api("GET", "/api/auth/me");
  if (!S.me.role) return renderLogin();
  S.meta = await api("GET", "/api/meta");
  if (!S.routed) { window.addEventListener("hashchange", route); S.routed = true; }
  route();
}
boot();
